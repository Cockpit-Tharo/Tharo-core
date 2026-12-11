import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import multer from 'multer';
import { requireAuth, requireRole, requireTenantEntitlement } from '../auth/authMiddleware';
import { enforceTenantScope, extractTenantCandidates } from '../auth/enforceTenantScope';
import { appendPublicLinkToken, enforcePublicLinkAccess } from '../security/publicLinkToken';
import { decryptSecret } from '../security/secretCrypto';
import { hashPassword, signAccessToken, signRefreshToken, hashRefreshToken } from '../auth/authService';
import User from '../auth/User';
import UserSession from '../auth/UserSession';
import { getRefreshCookieOptions } from '../auth/authRouter';
import { generateAndStorePdfDocument } from '../../connectors/documents/pdfConnector';
import { uploadDirectBufferToR2 } from '../media/r2StorageService';
import { createRazorpayPaymentLink } from '../../connectors/payments/razorpayConnector';
import { generateUPIPaymentLink } from '../../connectors/payments/upiConnector';
import { triggerWorkflowsForEvent } from '../automation/workflowEngine';
import { runDentalClinicSweeps } from '../queue/dispatchEngine';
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
import DentalTreatmentPlan from '../../models/dental/DentalTreatmentPlan';
import DentalClinicalMedia from '../../models/dental/DentalClinicalMedia';
import DentalLabVendor from '../../models/dental/DentalLabVendor';
import DentalStockTransfer from '../../models/dental/DentalStockTransfer';
import DentalInsuranceClaim from '../../models/dental/DentalInsuranceClaim';
import DentalSterilizationCycle from '../../models/dental/DentalSterilizationCycle';
import DentalChair from '../../models/dental/DentalChair';
import DentalHoliday from '../../models/dental/DentalHoliday';
import DentalAuditLog, { DentalAuditAction, DentalAuditEntityType } from '../../models/dental/DentalAuditLog';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import ScheduledMessage from '../queue/ScheduledMessage';
import Tenant, { isSmallSeedMode, normalizeDemoSize } from '../tenant/Tenant';
import { seedDentalDataset } from '../seed/dentalSeed';
import {
  resolveAppointmentConfirmationTemplate,
  buildCompletionWhatsAppCopy,
  BookingCompletionAction
} from '../messaging/smartInterceptor';
import { DentalAdapter } from '../../adapters/dental/DentalAdapter';
import { systemLogService } from '../logging';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { buildTimeScopeWindow, isDateInRange, normalizeWidgetTimeScope } from '../analytics/timeScopeBuckets';

const router = Router();
const dentalAdapter = new DentalAdapter();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

const MEDIA_MIME_MAP: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
};

function parseDateBounds(dateStr?: string): { dateIso: string; dayStart: Date; dayEnd: Date; year: number; month: number; day: number } {
  const fallbackNow = new Date();
  const clean = (dateStr || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  let year = fallbackNow.getFullYear();
  let month = fallbackNow.getMonth() + 1;
  let day = fallbackNow.getDate();

  if (match) {
    year = Number(match[1]);
    month = Number(match[2]);
    day = Number(match[3]);
  } else if (clean) {
    const parsed = new Date(clean);
    if (!Number.isNaN(parsed.getTime())) {
      year = parsed.getFullYear();
      month = parsed.getMonth() + 1;
      day = parsed.getDate();
    }
  }

  const dayStart = new Date(year, month - 1, day, 0, 0, 0, 0);
  const dayEnd = new Date(year, month - 1, day, 23, 59, 59, 999);
  const dateIso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { dateIso, dayStart, dayEnd, year, month, day };
}

async function resolvePublicClinicAndBranch(rawSlug?: string) {
  const slug = (rawSlug || '').trim();
  const isDefaultSlug = !slug || ['calicut-dental', 'tharo-demo', 'default', 'dental-clinic'].includes(slug.toLowerCase());

  let tenant: any = null;
  let matchedBranch: any = null;

  if (slug) {
    tenant = await Tenant.findOne({ slug: slug.toLowerCase(), active: { $ne: false } }).lean();
    if (!tenant) {
      matchedBranch = await DentalBranch.findOne({
        isActive: true,
        $or: [{ branchId: slug }, { code: slug }, { code: slug.toUpperCase() }]
      }).lean();
      if (matchedBranch?.tenantId) {
        tenant = await Tenant.findById(matchedBranch.tenantId).lean();
      }
    }
  }

  if (!tenant && isDefaultSlug) {
    tenant =
      (await Tenant.findOne({ slug: 'tharo-demo' }).lean()) ||
      (await Tenant.findOne({ vertical: 'dental' }).lean()) ||
      (await Tenant.findOne({}).lean());
  }

  if (!tenant) {
    return null;
  }

  const tenantId = tenant._id.toString();
  const branches = await DentalBranch.find({ tenantId, isActive: true })
    .sort({ isPrimary: -1, createdAt: 1 })
    .lean();

  const activeBranch = matchedBranch || branches[0] || {
    branchId: 'branch_calicut',
    name: tenant.name || 'Dental Clinic & Implant Center',
    address: 'Please contact reception for directions',
    phone: tenant.whatsappPhoneNumber || '+91 98765 43210',
    workingHours: 'Mon - Sat: 09:00 AM - 08:00 PM',
    chairsCount: 3
  };

  return { tenant, tenantId, branches, activeBranch, slug: slug || tenant.slug || activeBranch.branchId || 'calicut-dental' };
}

async function getClinicDoctorsForBranch(tenantId: string, branchId?: string, chairsCount = 3) {
  const branchFilter = branchId && branchId !== 'all' ? { $or: [{ branchId }, { branchId: 'all' }] } : {};
  const staffDocs = await DentalStaff.find({
    tenantId,
    accountStatus: 'Active',
    ...branchFilter,
    $or: [
      { roleName: { $regex: /doctor|dentist|surgeon|orthodontist|endodontist|prosthodontist/i } },
      { designation: { $regex: /doctor|dentist|surgeon|orthodontist|endodontist|prosthodontist/i } },
      { name: { $regex: /^dr\.?\s/i } }
    ]
  })
    .sort({ createdAt: 1 })
    .lean();

  if (staffDocs.length > 0) {
    return staffDocs.map((doc: any, idx: number) => ({
      id: doc.staffId || String(doc._id),
      name: doc.name,
      specialty: doc.designation || doc.roleName || 'Dental Surgeon',
      room: `Operatory ${(idx % Math.max(1, chairsCount)) + 1}`,
      branchId: doc.branchId || 'all'
    }));
  }

  return [
    { id: 'doc_manoj', name: 'Dr. Manoj', specialty: 'Oral Surgery & RCT', room: 'Operatory 1', branchId: 'all' },
    { id: 'doc_priya', name: 'Dr. Priya', specialty: 'Cosmetic & Restorative Dentistry', room: 'Operatory 2', branchId: 'all' },
    { id: 'doc_suresh', name: 'Dr. Suresh', specialty: 'Aligners & Orthodontics', room: 'Operatory 3', branchId: 'all' }
  ];
}

async function logDentalAuditEvent(params: {
  req?: Request;
  tenantId: string;
  branchId?: string;
  action: DentalAuditAction;
  entityType: DentalAuditEntityType;
  entityId: string;
  entityLabel?: string;
  diff?: { before?: unknown; after?: unknown };
}) {
  try {
    const user: any = (params.req as any)?.user;
    await DentalAuditLog.create({
      tenantId: params.tenantId,
      branchId: params.branchId || (params.req?.body?.branchId as string) || (params.req?.query?.branchId as string) || 'all',
      action: params.action,
      entityType: params.entityType,
      entityId: String(params.entityId),
      entityLabel: params.entityLabel,
      actorId: user?.userId || user?._id || 'system',
      actorName: user?.name || user?.email || 'Clinic Admin',
      actorRole: user?.role || 'SYSTEM',
      diff: params.diff,
      ipAddress: params.req?.ip || (params.req?.headers?.['x-forwarded-for'] as string) || 'local',
      timestamp: new Date()
    });
  } catch (err: any) {
    console.warn('[DentalAuditLog] Failed to record audit event:', err.message);
  }
}

async function getActiveBranchChairs(tenantId: string, branchId: string, fallbackCount = 3) {
  const existingChairs = await DentalChair.find({ tenantId, branchId })
    .sort({ operatoryNumber: 1, createdAt: 1 })
    .lean();

  if (existingChairs.length > 0 || (await isSmallSeedMode(tenantId, 'dental'))) {
    return existingChairs;
  }

  const count = Math.max(1, Number(fallbackCount || 3));
  const seedDocs = Array.from({ length: count }, (_, idx) => ({
    tenantId,
    branchId,
    chairId: `chair_${idx + 1}`,
    name: idx === 0 ? 'Operatory 1 - Surgical & Endodontics' : idx === 1 ? 'Operatory 2 - General & Restorative' : `Operatory ${idx + 1} - Clinical Suite`,
    operatoryNumber: idx + 1,
    chairType: idx === 0 ? 'surgical' : 'general',
    status: 'active' as const
  }));

  try {
    await DentalChair.insertMany(seedDocs, { ordered: false });
  } catch {
    // Ignore duplicate key races
  }

  return await DentalChair.find({ tenantId, branchId }).sort({ operatoryNumber: 1, createdAt: 1 }).lean();
}

const WEEKDAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

async function checkHolidayForDate(
  tenantId: string,
  branchId: string,
  dateIso: string,
  branchWeeklyHolidays?: string
): Promise<{
  isClinicClosed: boolean;
  holidayName?: string;
  holidayType?: string;
  doctorLeaveIds: Set<string>;
}> {
  const doctorLeaveIds = new Set<string>();
  const mmdd = dateIso.slice(5); // MM-DD

  const holidays = await DentalHoliday.find({
    tenantId,
    branchId: { $in: [branchId, 'all'] }
  }).lean();

  for (const h of holidays as any[]) {
    const matchesDate = h.date === dateIso || (h.isRecurringAnnual && typeof h.date === 'string' && h.date.slice(5) === mmdd);
    if (!matchesDate) continue;

    if (h.type === 'doctor_leave' && h.doctorId) {
      doctorLeaveIds.add(h.doctorId);
    } else if (h.type === 'clinic_holiday' || h.type === 'emergency_closure') {
      return {
        isClinicClosed: true,
        holidayName: h.name,
        holidayType: h.type,
        doctorLeaveIds
      };
    }
  }

  if (branchWeeklyHolidays && branchWeeklyHolidays.trim()) {
    const parsedDate = new Date(`${dateIso}T12:00:00`);
    if (!Number.isNaN(parsedDate.getTime())) {
      const dayName = WEEKDAY_NAMES[parsedDate.getDay()];
      const offTokens = branchWeeklyHolidays
        .toLowerCase()
        .split(/[,/|]+/)
        .map(s => s.trim())
        .filter(Boolean);
      if (offTokens.some(tok => dayName.startsWith(tok) || tok.startsWith(dayName))) {
        return {
          isClinicClosed: true,
          holidayName: `Weekly Off (${dayName.charAt(0).toUpperCase() + dayName.slice(1)})`,
          holidayType: 'weekly_off',
          doctorLeaveIds
        };
      }
    }
  }

  return { isClinicClosed: false, doctorLeaveIds };
}

async function computeBranchAvailability(
  tenantId: string,
  branchId: string,
  dateStr?: string,
  requestedDoctorId?: string,
  options?: { intervalMinutes?: number; durationMinutes?: number }
) {
  const intervalMinutes = options?.intervalMinutes === 15 ? 15 : 30;
  const slotDurationMinutes = options?.durationMinutes
    ? Math.min(240, Math.max(10, Number(options.durationMinutes) || intervalMinutes))
    : intervalMinutes;
  const minuteSteps = intervalMinutes === 15 ? [0, 15, 30, 45] : [0, 30];
  const { dateIso, dayStart, dayEnd, year, month, day } = parseDateBounds(dateStr);
  const branch =
    (await DentalBranch.findOne({ tenantId, branchId, isActive: true }).lean()) ||
    (await DentalBranch.findOne({ tenantId, isPrimary: true, isActive: true }).lean()) ||
    (await DentalBranch.findOne({ tenantId, isActive: true }).lean());

  const resolvedBranchId = (branch as any)?.branchId || branchId || 'branch_calicut';
  const allChairs = await getActiveBranchChairs(tenantId, resolvedBranchId, Number((branch as any)?.chairsCount || 3));
  const activeChairDocs = allChairs.filter((c: any) => c.status === 'active');
  const chairs = activeChairDocs.map((c: any) => c.chairId);
  const chairsCount = chairs.length;

  const holidayStatus = await checkHolidayForDate(
    tenantId,
    resolvedBranchId,
    dateIso,
    (branch as any)?.weeklyHolidays
  );

  let doctors = await getClinicDoctorsForBranch(tenantId, resolvedBranchId, Math.max(1, chairsCount));
  doctors = doctors.filter(d => !holidayStatus.doctorLeaveIds.has(d.id));
  if (requestedDoctorId) {
    const matched = doctors.filter(d => d.id === requestedDoctorId);
    doctors = matched.length > 0 ? matched : [];
  }

  if (holidayStatus.isClinicClosed) {
    return {
      date: dateIso,
      branchId: resolvedBranchId,
      isHoliday: true,
      holidayName: holidayStatus.holidayName,
      holidayType: holidayStatus.holidayType,
      doctors,
      chairsCount,
      chairs: activeChairDocs,
      slots: []
    };
  }

  const activeAppointments = await DentalAppointment.find({
    tenantId,
    branchId: resolvedBranchId,
    status: { $nin: ['cancelled', 'no_show'] },
    scheduledTime: { $gte: dayStart, $lte: dayEnd }
  }).lean();

  const slots: Array<{
    time: string;
    label: string;
    period: 'morning' | 'afternoon' | 'evening';
    available: boolean;
    chairId?: string;
    availableChairs: string[];
    availableDoctors: Array<{ id: string; name: string; specialty: string }>;
  }> = [];

  for (let hour = 9; hour <= 19; hour++) {
    for (const minute of minuteSteps) {
      const slotStart = new Date(year, month - 1, day, hour, minute, 0, 0);
      const slotEnd = new Date(slotStart.getTime() + slotDurationMinutes * 60 * 1000);
      const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      const label = slotStart.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      const period: 'morning' | 'afternoon' | 'evening' =
        hour < 12 ? 'morning' : hour < 16 ? 'afternoon' : 'evening';

      const overlapping = activeAppointments.filter((a: any) => {
        const aStart = new Date(a.scheduledTime).getTime();
        const aEnd = aStart + (Number(a.durationMinutes) || 30) * 60 * 1000;
        return aStart < slotEnd.getTime() && aEnd > slotStart.getTime();
      });

      const busyChairs = new Set(overlapping.map((a: any) => a.chairId).filter(Boolean));
      const busyDoctors = new Set(overlapping.map((a: any) => a.doctorId).filter(Boolean));

      const availableChairs = chairs.filter(c => !busyChairs.has(c));
      const availableDoctors = doctors
        .filter(d => !busyDoctors.has(d.id))
        .map(d => ({ id: d.id, name: d.name, specialty: d.specialty }));

      const available = availableChairs.length > 0 && availableDoctors.length > 0;

      slots.push({
        time,
        label,
        period,
        available,
        chairId: availableChairs[0],
        availableChairs,
        availableDoctors
      });
    }
  }

  return {
    date: dateIso,
    branchId: resolvedBranchId,
    isHoliday: false,
    doctors,
    chairsCount,
    chairs: activeChairDocs,
    slots
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC ENDPOINTS (Zero-Auth Required)
// Local Media Serving, Public Booking, Public Consent Forms & Staff Invites
// ─────────────────────────────────────────────────────────────────────────────

// 0. GET /api/dental/media/files/:filename
// Serves locally persisted dental media (PDF receipts, uploaded X-rays) safely
router.get('/media/files/:filename', (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ error: 'File not found.' });
  }
  try {
    const safeFilename = path.basename(String(req.params.filename || ''));
    if (!safeFilename || safeFilename === '.' || safeFilename === '..') {
      return res.status(404).json({ error: 'File not found.' });
    }

    const uploadsDir = path.resolve(process.cwd(), 'uploads', 'dental-media');
    const resolvedPath = path.resolve(uploadsDir, safeFilename);
    if (!resolvedPath.startsWith(uploadsDir + path.sep)) {
      return res.status(404).json({ error: 'File not found.' });
    }

    if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
      return res.status(404).json({ error: 'File not found.' });
    }

    const ext = path.extname(safeFilename).toLowerCase();
    const contentType = MEDIA_MIME_MAP[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return fs.createReadStream(resolvedPath).pipe(res);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to read media file', details: err.message });
  }
});

// 0a. GET /api/dental/public/clinic-info
// Returns clinic profile, branches, active doctors, services & live slot availability
router.get('/public/clinic-info', async (req: Request, res: Response) => {
  try {
    const rawSlug = ((req.query.slug as string) || (req.query.clinic as string) || '').trim();
    const resolved = await resolvePublicClinicAndBranch(rawSlug);
    if (!resolved) {
      return res.status(404).json({ error: 'Clinic not found for the provided slug.', code: 'CLINIC_NOT_FOUND' });
    }

    const { tenant, tenantId, branches, activeBranch, slug } = resolved;
    const requestedDate = (req.query.date as string) || undefined;
    const activeBranchId = (req.query.branchId as string) || activeBranch.branchId || 'branch_calicut';

    const [servicesRaw, availability] = await Promise.all([
      DentalService.find({ tenantId, isActive: true }).sort({ isPopular: -1, price: 1 }).lean(),
      computeBranchAvailability(tenantId, activeBranchId, requestedDate)
    ]);

    const services = servicesRaw && servicesRaw.length > 0
      ? servicesRaw
      : [
          { name: 'Routine Teeth Cleaning & Prophylaxis', category: 'Hygiene & Scaling', durationMinutes: 30, price: 1200, isPopular: true },
          { name: 'Single Sitting Root Canal Treatment (RCT)', category: 'Endodontics', durationMinutes: 60, price: 4500, isPopular: true },
          { name: 'Monolithic Zirconia Crown', category: 'Prosthodontics', durationMinutes: 45, price: 6500, isPopular: true },
          { name: 'Composite Aesthetic Restoration (Tooth Colored)', category: 'Restorative', durationMinutes: 30, price: 1500, isPopular: false },
          { name: 'Wisdom Tooth Surgical Disimpaction', category: 'Oral Surgery', durationMinutes: 45, price: 4500, isPopular: true },
          { name: 'Dental Implant (Titanium Fixture + Abutment)', category: 'Surgery & Implants', durationMinutes: 60, price: 25000, isPopular: true },
          { name: 'Clear Aligners & Invisible Braces', category: 'Orthodontics', durationMinutes: 45, price: 55000, isPopular: true },
          { name: 'Comprehensive Oral Exam & Digital RVG X-Ray', category: 'General & Consultation', durationMinutes: 20, price: 500, isPopular: true }
        ];

    const periodCounts = {
      morning: availability.slots.filter(s => s.period === 'morning' && s.available).length,
      afternoon: availability.slots.filter(s => s.period === 'afternoon' && s.available).length,
      evening: availability.slots.filter(s => s.period === 'evening' && s.available).length
    };

    const windowSlots = [
      { id: 'morning', label: 'Morning Slot', window: '09:00 AM - 12:00 PM', description: 'Routine cleanings, x-rays & general consultations', availableCount: periodCounts.morning },
      { id: 'afternoon', label: 'Afternoon Slot', window: '12:00 PM - 04:00 PM', description: 'Detailed restorative procedures & aligner scans', availableCount: periodCounts.afternoon },
      { id: 'evening', label: 'Evening Slot', window: '04:00 PM - 08:00 PM', description: 'Convenient after-work hours for working professionals', availableCount: periodCounts.evening }
    ];

    return res.status(200).json({
      success: true,
      branches,
      doctors: availability.doctors,
      services,
      availableSlots: availability.slots,
      isHoliday: availability.isHoliday,
      holidayName: availability.holidayName,
      chairs: availability.chairs,
      clinic: {
        slug,
        tenantId,
        branchId: activeBranch.branchId || activeBranchId,
        name: (activeBranch as any).name || tenant.name || 'Dental Clinic & Implant Center',
        tagline: 'Painless Dentistry & Digital Smile Design',
        address: (activeBranch as any).address || 'Please contact reception for directions',
        phone: (activeBranch as any).phone || tenant.whatsappPhoneNumber || '+91 98765 43210',
        workingHours: (activeBranch as any).workingHours || 'Mon - Sat: 09:00 AM - 08:00 PM',
        isHoliday: availability.isHoliday,
        holidayName: availability.holidayName,
        chairs: availability.chairs,
        branches,
        doctors: availability.doctors,
        availableSlots: windowSlots,
        timeSlots: availability.slots,
        commonServices: services.map((s: any) => s.name),
        services
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to retrieve clinic info', details: err.message });
  }
});

// 0a-2. GET /api/dental/public/availability
// Returns 30-min interval availability across branch chairs & active doctors
router.get('/public/availability', async (req: Request, res: Response) => {
  try {
    const rawSlug = ((req.query.slug as string) || (req.query.clinic as string) || '').trim();
    const resolved = await resolvePublicClinicAndBranch(rawSlug);
    if (!resolved) {
      return res.status(404).json({ error: 'Clinic not found for the provided slug.', code: 'CLINIC_NOT_FOUND' });
    }

    const branchId = (req.query.branchId as string) || resolved.activeBranch.branchId || 'branch_calicut';
    const dateStr = (req.query.date as string) || undefined;
    const doctorId = (req.query.doctorId as string) || undefined;
    const rawInterval = Number(req.query.interval || req.query.intervalMinutes);
    const intervalMinutes = rawInterval === 15 ? 15 : 30;
    const rawDuration = Number(req.query.durationMinutes);
    const durationMinutes =
      Number.isFinite(rawDuration) && rawDuration >= 10 ? Math.min(240, rawDuration) : undefined;

    const availability = await computeBranchAvailability(resolved.tenantId, branchId, dateStr, doctorId, {
      intervalMinutes,
      durationMinutes
    });
    return res.status(200).json({
      success: true,
      ...availability
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to compute availability', details: err.message });
  }
});

// 0b. POST /api/dental/public/slot-request
// External slot inquiry intake OR exact time slot booking from clinic website / booking engine
const PublicSlotRequestSchema = z.object({
  tenantSlug: z.string().optional(),
  slug: z.string().optional(),
  branchId: z.string().optional(),
  patientName: z.string().min(2, 'Patient full name is required'),
  patientPhone: z.string().min(8, 'Valid WhatsApp phone is required'),
  patientAge: z.number().optional().default(28),
  patientGender: z.enum(['male', 'female', 'other']).optional().default('female'),
  preferredDate: z.string().optional(),
  preferredSlot: z.enum(['morning', 'afternoon', 'evening']).optional(),
  requestedTime: z.string().optional(),
  preferredTime: z.string().optional(),
  scheduledTime: z.string().optional(),
  doctorId: z.string().optional(),
  doctorName: z.string().optional(),
  chairId: z.string().optional(),
  durationMinutes: z.number().min(10).max(240).optional().default(30),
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
    const resolved = await resolvePublicClinicAndBranch(data.tenantSlug || data.slug);
    if (!resolved) {
      return res.status(404).json({ error: 'Clinic not found for the provided slug.', code: 'CLINIC_NOT_FOUND' });
    }

    const { tenantId, activeBranch } = resolved;
    const branchId = data.branchId || activeBranch.branchId || 'branch_calicut';
    const branchChairs = await getActiveBranchChairs(tenantId, branchId, Number((activeBranch as any)?.chairsCount || 3));
    const activeChairDocs = branchChairs.filter((c: any) => c.status === 'active');
    const chairs = activeChairDocs.map((c: any) => c.chairId);
    const doctors = await getClinicDoctorsForBranch(tenantId, branchId, Math.max(1, chairs.length));

    const exactTimeInput = data.requestedTime || data.preferredTime || data.scheduledTime;
    const durationMinutes = data.durationMinutes || 30;
    let scheduledTime: Date;
    let derivedPeriod: 'morning' | 'afternoon' | 'evening' = data.preferredSlot || 'morning';

    if (exactTimeInput) {
      const hhmmMatch = exactTimeInput.trim().match(/^(\d{1,2}):(\d{2})$/);
      if (hhmmMatch) {
        const { year, month, day } = parseDateBounds(data.preferredDate);
        const hh = Number(hhmmMatch[1]);
        const mm = Number(hhmmMatch[2]);
        scheduledTime = new Date(year, month - 1, day, hh, mm, 0, 0);
      } else {
        scheduledTime = new Date(exactTimeInput);
      }
      if (Number.isNaN(scheduledTime.getTime())) {
        return res.status(400).json({ error: 'Invalid requestedTime / scheduledTime format.' });
      }
      const hr = scheduledTime.getHours();
      derivedPeriod = data.preferredSlot || (hr < 12 ? 'morning' : hr < 16 ? 'afternoon' : 'evening');
    } else {
      if (!data.preferredDate || !data.preferredSlot) {
        return res.status(400).json({ error: 'Either preferredDate + preferredSlot or requestedTime is required.' });
      }
      const { year, month, day } = parseDateBounds(data.preferredDate);
      const hh = data.preferredSlot === 'morning' ? 10 : data.preferredSlot === 'afternoon' ? 14 : 17;
      const mm = data.preferredSlot === 'evening' ? 30 : 0;
      scheduledTime = new Date(year, month - 1, day, hh, mm, 0, 0);
    }

    const reqDateIso = `${scheduledTime.getFullYear()}-${String(scheduledTime.getMonth() + 1).padStart(2, '0')}-${String(scheduledTime.getDate()).padStart(2, '0')}`;
    const holidayCheck = await checkHolidayForDate(
      tenantId,
      branchId,
      reqDateIso,
      (activeBranch as any)?.weeklyHolidays
    );
    if (holidayCheck.isClinicClosed) {
      return res.status(409).json({
        error: `Clinic is closed on ${reqDateIso}: ${holidayCheck.holidayName || 'Scheduled Holiday'}.`,
        code: 'CLINIC_CLOSED_ON_HOLIDAY',
        holidayName: holidayCheck.holidayName
      });
    }

    if (chairs.length === 0) {
      return res.status(409).json({
        error: 'All operatory chairs at this branch are currently under maintenance.',
        code: 'SLOT_UNAVAILABLE'
      });
    }

    const availableDoctors = doctors.filter(d => !holidayCheck.doctorLeaveIds.has(d.id));
    if (data.doctorId && holidayCheck.doctorLeaveIds.has(data.doctorId)) {
      return res.status(409).json({
        error: 'Selected doctor is on leave on this date. Please choose another specialist.',
        code: 'SLOT_UNAVAILABLE'
      });
    }

    let assignedDoctorId = data.doctorId || availableDoctors[0]?.id || doctors[0]?.id || 'doc_manoj';
    let assignedDoctorName =
      data.doctorName ||
      doctors.find(d => d.id === assignedDoctorId)?.name ||
      availableDoctors[0]?.name ||
      'Dr. Manoj';
    let assignedChairId = data.chairId || chairs[0] || 'chair_1';
    let initialStatus: 'requested' | 'confirmed' = 'requested';
    let slotAssigned = false;

    if (exactTimeInput) {
      const reqStart = scheduledTime.getTime();
      const reqEnd = reqStart + durationMinutes * 60 * 1000;
      const dayBounds = parseDateBounds(
        `${scheduledTime.getFullYear()}-${String(scheduledTime.getMonth() + 1).padStart(2, '0')}-${String(scheduledTime.getDate()).padStart(2, '0')}`
      );
      const existingOnDay = await DentalAppointment.find({
        tenantId,
        branchId,
        status: { $nin: ['cancelled', 'no_show'] },
        scheduledTime: { $gte: dayBounds.dayStart, $lte: dayBounds.dayEnd }
      }).lean();

      const overlapping = existingOnDay.filter((a: any) => {
        const aStart = new Date(a.scheduledTime).getTime();
        const aEnd = aStart + (Number(a.durationMinutes) || 30) * 60 * 1000;
        return aStart < reqEnd && aEnd > reqStart;
      });

      const busyChairs = new Set(overlapping.map((a: any) => a.chairId).filter(Boolean));
      const busyDoctors = new Set(overlapping.map((a: any) => a.doctorId).filter(Boolean));

      if (data.chairId && (!chairs.includes(data.chairId) || busyChairs.has(data.chairId))) {
        return res.status(409).json({ error: 'Requested chair is unavailable or under maintenance.', code: 'SLOT_UNAVAILABLE' });
      }
      if (data.doctorId && busyDoctors.has(data.doctorId)) {
        return res.status(409).json({ error: 'Requested slot is no longer available.', code: 'SLOT_UNAVAILABLE' });
      }

      if (!data.chairId) {
        const freeChair = chairs.find(c => !busyChairs.has(c));
        if (!freeChair) {
          return res.status(409).json({ error: 'Requested slot is no longer available.', code: 'SLOT_UNAVAILABLE' });
        }
        assignedChairId = freeChair;
      }

      if (!data.doctorId) {
        const freeDoc = availableDoctors.find(d => !busyDoctors.has(d.id));
        if (!freeDoc) {
          return res.status(409).json({ error: 'Requested slot is no longer available.', code: 'SLOT_UNAVAILABLE' });
        }
        assignedDoctorId = freeDoc.id;
        assignedDoctorName = freeDoc.name;
      }

      initialStatus = 'confirmed';
      slotAssigned = true;
    }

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
          branchId,
          age: data.patientAge,
          gender: data.patientGender,
          inboundSource: data.source || 'website',
          preferredSlot: derivedPeriod
        }
      });
    }

    const appointment = await DentalAppointment.create({
      tenantId,
      branchId,
      customerId: customer._id.toString(),
      patientName: data.patientName.trim(),
      patientPhone: cleanPhone,
      patientAge: data.patientAge,
      patientGender: data.patientGender,
      doctorId: assignedDoctorId,
      doctorName: assignedDoctorName,
      chairId: assignedChairId,
      scheduledTime,
      durationMinutes,
      reasonForVisit: data.service,
      toothNumbers: [],
      status: initialStatus,
      preferredSlot: derivedPeriod,
      slotAssigned,
      source: data.source || 'website',
      notes: data.notes
    });

    const slotLabel = derivedPeriod.charAt(0).toUpperCase() + derivedPeriod.slice(1);
    const dateFormatted = scheduledTime.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' });
    const timeFormatted = scheduledTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    const ackText = slotAssigned
      ? `Hello ${data.patientName}, your dental appointment with ${assignedDoctorName} (${assignedChairId.replace('_', ' ').toUpperCase()}) for ${data.service} is confirmed on ${dateFormatted} at ${timeFormatted}. Reply here if you need to reschedule.`
      : `Hello ${data.patientName}, thank you for choosing our dental clinic! We have received your appointment request for ${data.service} on ${dateFormatted} (${slotLabel} slot). Our reception team will review real-time clinic operatory slots and WhatsApp you your confirmed timing and attending doctor shortly.`;

    try {
      await dispatchDentalWhatsApp({
        tenantId,
        customerId: customer._id.toString(),
        phone: cleanPhone,
        patientName: data.patientName.trim(),
        text: ackText,
        senderRole: 'agent'
      });
    } catch (msgErr) {
      console.warn('[DentalRouter] Warning sending slot request WhatsApp acknowledgment:', msgErr);
    }

    try {
      await broadcastRealtimeEvent(tenantId, 'appointment:slot_requested', {
        appointmentId: appointment._id,
        patientName: appointment.patientName,
        preferredSlot: derivedPeriod,
        service: data.service,
        source: data.source
      });
    } catch (e) {}

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'CLINICAL',
      action: 'SLOT_REQUEST_RECEIVED',
      summary: `External appointment slot ${slotAssigned ? 'booked' : 'request received'} from ${data.patientName} for ${data.service} (${slotLabel} slot on ${dateFormatted}) via ${data.source}.`,
      tenantId,
      req,
      details: {
        appointmentId: appointment._id,
        patientName: data.patientName,
        patientPhone: cleanPhone,
        preferredSlot: derivedPeriod,
        preferredDate: data.preferredDate || dateFormatted,
        service: data.service,
        source: data.source,
        slotAssigned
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
      message: slotAssigned
        ? 'Your appointment slot is confirmed! Confirmation sent to your WhatsApp.'
        : 'Appointment request received successfully. Our reception team will confirm your timing on WhatsApp shortly.',
      appointment: {
        id: appointment._id,
        _id: appointment._id,
        patientName: appointment.patientName,
        preferredSlot: appointment.preferredSlot,
        preferredDate: data.preferredDate || dateFormatted,
        scheduledTime: appointment.scheduledTime,
        doctorId: appointment.doctorId,
        doctorName: appointment.doctorName,
        chairId: appointment.chairId,
        service: appointment.reasonForVisit,
        status: appointment.status
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to process slot request', details: err.message });
  }
});

// 0c. GET /api/dental/public/forms/:id & POST /api/dental/public/forms/:id/sign
// Public e-consent form viewer and digital signature capture for WhatsApp form links
router.get('/public/forms/:id', async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Consent form not found.' });
    }
    const form = await DentalConsentForm.findById(req.params.id).lean();
    if (!form) {
      return res.status(404).json({ error: 'Consent form not found.' });
    }
    if (
      !enforcePublicLinkAccess(req, res, {
        scope: 'dental_form',
        resourceId: String((form as any)._id),
        tenantId: String((form as any).tenantId || ''),
      })
    ) {
      return;
    }
    const tenant = await Tenant.findById((form as any).tenantId).select('name slug').lean().catch(() => null);
    return res.status(200).json({
      success: true,
      form,
      clinicName: tenant?.name || 'Dental Clinic'
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/public/forms/:id/sign', async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Consent form not found.' });
    }
    const existing = await DentalConsentForm.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Consent form not found.' });
    }
    if (
      !enforcePublicLinkAccess(req, res, {
        scope: 'dental_form',
        resourceId: String(existing._id),
        tenantId: String((existing as any).tenantId || ''),
      })
    ) {
      return;
    }
    if (existing.status === 'signed') {
      return res.status(409).json({ error: 'Consent form has already been signed and cannot be overwritten.' });
    }
    const { signatureDataUrl } = req.body || {};
    const updated = await DentalConsentForm.findOneAndUpdate(
      { _id: req.params.id, status: { $ne: 'signed' } },
      {
        $set: {
          status: 'signed',
          signedAt: new Date(),
          ...(signatureDataUrl ? { signatureDataUrl } : {})
        }
      },
      { new: true }
    );
    if (!updated) {
      return res.status(409).json({ error: 'Consent form has already been signed.' });
    }

    systemLogService.logInfo(
      'CLINICAL',
      'CONSENT_FORM_SIGNED',
      `Patient ${updated.patientName} digitally signed consent form "${updated.title}".`,
      {
        vertical: 'dental',
        tenantId: updated.tenantId,
        target: { type: 'consent_form', id: updated._id.toString(), name: updated.title },
        details: { branchId: (updated as any).branchId || 'branch_calicut', formType: updated.formType, source: 'public_link' }
      }
    );

    return res.status(200).json({ success: true, form: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 0d. GET /api/dental/public/staff-invite/:token & POST /api/dental/public/staff-invite/accept
// Public staff onboarding verification and password/account activation
router.get('/public/staff-invite/:token', async (req: Request, res: Response) => {
  try {
    const token = String(req.params.token || '').trim();
    if (!token) {
      return res.status(400).json({ valid: false, error: 'Invitation token is required.' });
    }

    const staff = await DentalStaff.findOne({ inviteToken: token }).lean();
    if (!staff) {
      return res.status(404).json({ valid: false, error: 'Invitation token is invalid or not found.' });
    }
    if (staff.invitationStatus === 'Accepted') {
      return res.status(400).json({ valid: false, error: 'This invitation has already been accepted.' });
    }
    if (staff.inviteExpiresAt && new Date(staff.inviteExpiresAt).getTime() < Date.now()) {
      return res.status(410).json({ valid: false, error: 'This invitation has expired.' });
    }

    const tenant = await Tenant.findById(staff.tenantId).select('name slug').lean().catch(() => null);
    return res.status(200).json({
      valid: true,
      invite: {
        name: staff.name,
        email: staff.email,
        roleName: staff.roleName,
        branchName: staff.branchName,
        clinicName: tenant?.name || 'Dental Clinic'
      }
    });
  } catch (err: any) {
    return res.status(500).json({ valid: false, error: err.message });
  }
});

const AcceptStaffInviteSchema = z.object({
  token: z.string().min(4),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(2).optional()
});

router.post('/public/staff-invite/accept', async (req: Request, res: Response) => {
  try {
    const parse = AcceptStaffInviteSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const { token, password, name } = parse.data;
    const staff = await DentalStaff.findOne({ inviteToken: token });
    if (!staff) {
      return res.status(404).json({ error: 'Invitation token is invalid or already used.' });
    }
    if (staff.invitationStatus === 'Accepted') {
      return res.status(400).json({ error: 'This invitation has already been accepted.' });
    }
    if (staff.inviteExpiresAt && new Date(staff.inviteExpiresAt).getTime() < Date.now()) {
      staff.invitationStatus = 'Expired';
      await staff.save();
      return res.status(410).json({ error: 'This invitation has expired.' });
    }

    const mappedRole: 'TENANT_ADMIN' | 'AGENT' = /admin/i.test(staff.roleName || '')
      ? 'TENANT_ADMIN'
      : 'AGENT';
    const passwordHash = await hashPassword(password);
    const normalizedEmail = staff.email.toLowerCase().trim();
    const tenantObjId = safeObjectId(staff.tenantId);

    let user = await User.findOne({ email: normalizedEmail });
    if (user) {
      if (user.tenantId && tenantObjId && user.tenantId.toString() !== tenantObjId.toString()) {
        return res.status(409).json({ error: 'An account with this email belongs to another clinic.' });
      }
      user.name = (name || staff.name).trim();
      user.passwordHash = passwordHash;
      user.role = mappedRole;
      user.tenantId = tenantObjId || null;
      user.isActive = true;
      if (staff.mobile && !user.primaryMobile) user.primaryMobile = staff.mobile;
    } else {
      user = new User({
        name: (name || staff.name).trim(),
        email: normalizedEmail,
        passwordHash,
        tenantId: tenantObjId || null,
        role: mappedRole,
        primaryMobile: staff.mobile,
        isActive: true
      });
    }

    const sid = crypto.randomUUID();
    const jwtPayload = {
      userId: user._id.toString(),
      tenantId: user.tenantId ? user.tenantId.toString() : staff.tenantId,
      role: user.role,
      email: user.email,
      sid,
      assignedQueues: user.assignedQueues || []
    };

    const rawIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const ipAddress = rawIp.startsWith('::ffff:') ? rawIp.slice(7) : rawIp;
    await UserSession.create({
      sid,
      userId: user._id,
      tenantId: user.tenantId || null,
      ipAddress,
      userAgent: req.get('user-agent') || '',
      deviceLabel: 'Web Invite',
      lastActiveAt: new Date(),
    }).catch(() => {});

    const accessToken = signAccessToken(jwtPayload);
    const refreshToken = signRefreshToken(jwtPayload);
    user.refreshTokenHash = hashRefreshToken(refreshToken);
    user.lastLogin = new Date();
    await user.save();

    staff.userId = user._id.toString();
    if (name) staff.name = name.trim();
    staff.accountStatus = 'Active';
    staff.invitationStatus = 'Accepted';
    staff.inviteToken = undefined;
    staff.inviteExpiresAt = undefined;
    staff.lastActive = new Date();
    await staff.save();

    res.cookie('refreshToken', refreshToken, getRefreshCookieOptions(true));

    return res.status(200).json({
      success: true,
      accessToken,
      sid,
      tenantId: user.tenantId ? user.tenantId.toString() : staff.tenantId,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId
      },
      staff
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 0e. GET /api/dental/public/invoices/:id & POST /api/dental/public/invoices/:id/capture
// Public patient payment link portal for UPI QR & instant demo settlement
router.get('/public/invoices/:id', async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Invoice not found.' });
    }
    const invoice = await DentalInvoice.findById(req.params.id).lean();
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found.' });
    }
    if (
      !enforcePublicLinkAccess(req, res, {
        scope: 'dental_invoice',
        resourceId: String((invoice as any)._id),
        tenantId: String((invoice as any).tenantId || ''),
      })
    ) {
      return;
    }

    const [tenant, branch] = await Promise.all([
      Tenant.findById((invoice as any).tenantId).select('name slug paymentGateways').lean().catch(() => null),
      DentalBranch.findOne({ tenantId: String((invoice as any).tenantId), branchId: (invoice as any).branchId, isActive: true }).lean().catch(() => null)
    ]);

    const rawIdx = req.query.installmentIndex;
    const hasInstallmentIdx = rawIdx !== undefined && rawIdx !== null && rawIdx !== '';
    const parsedIdx = hasInstallmentIdx ? Number(rawIdx) : undefined;
    const targetInstallment =
      parsedIdx !== undefined && Number.isInteger(parsedIdx) && Array.isArray((invoice as any).installments)
        ? (invoice as any).installments[parsedIdx]
        : null;

    const payableAmount = targetInstallment
      ? Number(targetInstallment.amount || 0)
      : Number((invoice as any).pendingDue || 0);

    const upiVpa =
      (branch as any)?.upiVpa ||
      (tenant as any)?.paymentGateways?.upiDirect?.vpa ||
      'clinic@upi';
    const clinicName = (branch as any)?.legalEntityName || (branch as any)?.name || (tenant as any)?.name || 'Dental Clinic';

    return res.status(200).json({
      success: true,
      clinicName,
      branchName: (branch as any)?.name || clinicName,
      clinicPhone: (branch as any)?.phone || '',
      upiVpa,
      payableAmount,
      installmentIndex: parsedIdx,
      installment: targetInstallment,
      invoice: {
        _id: (invoice as any)._id,
        invoiceNumber: (invoice as any).invoiceNumber,
        patientName: (invoice as any).patientName,
        doctorName: (invoice as any).doctorName,
        date: (invoice as any).date,
        lineItems: ((invoice as any).lineItems || []).map((li: any) => ({
          description: li.description,
          quantity: li.quantity || 1,
          netAmount: li.netAmount || li.unitPrice || 0
        })),
        grandTotal: (invoice as any).grandTotal,
        paidAmount: (invoice as any).paidAmount,
        pendingDue: (invoice as any).pendingDue,
        status: (invoice as any).status
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/public/invoices/:id/capture', async (req: Request, res: Response) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({
        error: 'Direct public invoice settlement is disabled in production. Complete payment via verified checkout gateway.'
      });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Invoice not found.' });
    }
    const invoice = await DentalInvoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found.' });
    }
    if (
      !enforcePublicLinkAccess(req, res, {
        scope: 'dental_invoice',
        resourceId: String(invoice._id),
        tenantId: String(invoice.tenantId || ''),
      })
    ) {
      return;
    }
    if (invoice.pendingDue <= 0) {
      return res.status(400).json({ error: 'Invoice is already settled in full.' });
    }

    const tenantId = String(invoice.tenantId);
    const { installmentIndex, amount, mode, transactionRef } = req.body || {};
    const hasInstallmentIdx = installmentIndex !== undefined && installmentIndex !== null && installmentIndex !== '';
    let targetInstallment: any = null;
    if (hasInstallmentIdx) {
      const idx = Number(installmentIndex);
      if (!Number.isInteger(idx) || !invoice.installments?.[idx]) {
        return res.status(400).json({ error: 'Invalid installmentIndex.' });
      }
      targetInstallment = invoice.installments[idx];
      if (targetInstallment.status === 'paid') {
        return res.status(400).json({ error: 'Installment has already been paid.' });
      }
    }

    const requestedAmount = amount !== undefined
      ? Number(amount)
      : targetInstallment
      ? Number(targetInstallment.amount)
      : Number(invoice.pendingDue);
    const appliedAmount = Math.min(Math.max(0, requestedAmount), invoice.pendingDue);
    if (appliedAmount <= 0) {
      return res.status(400).json({ error: 'Payment amount must be greater than 0.' });
    }

    const txRef =
      (typeof transactionRef === 'string' && transactionRef.trim()) ||
      `PAY-${Date.now().toString(36).toUpperCase()}`;
    const paymentMode = mode && ['upi', 'cash', 'card', 'insurance', 'emi'].includes(mode)
      ? mode
      : targetInstallment
      ? 'emi'
      : 'upi';

    invoice.payments.push({
      amount: appliedAmount,
      mode: paymentMode,
      transactionRef: txRef,
      paidAt: new Date()
    });
    recalculateInvoiceTotals(invoice);

    if (targetInstallment) {
      targetInstallment.status = 'paid';
      targetInstallment.paidAt = new Date();
      targetInstallment.transactionRef = txRef;
    }
    if (invoice.pendingDue === 0 && Array.isArray(invoice.installments)) {
      for (const inst of invoice.installments) {
        if (inst.status !== 'paid') {
          inst.status = 'paid';
          inst.paidAt = new Date();
          inst.transactionRef = txRef;
        }
      }
    }
    await invoice.save();

    const tenantDoc = await Tenant.findById(tenantId).lean().catch(() => null);
    const clinicName = (tenantDoc as any)?.name || 'Dental Clinic';
    let pdfUrl: string | undefined;
    let fileName: string | undefined;
    try {
      const pdfRes = await generateAndStorePdfDocument({
        tenantId,
        businessName: clinicName,
        customerName: invoice.patientName,
        customerPhone: invoice.patientPhone,
        documentTitle: 'Dental Payment Receipt',
        referenceNumber: invoice.invoiceNumber,
        date: new Date(),
        items: (invoice.lineItems || []).map((li: any) => ({
          name: li.description || li.procedureCode || 'Dental Treatment',
          quantity: 1,
          total: li.netAmount || li.unitPrice || 0
        })),
        subtotal: invoice.totalAmount || invoice.grandTotal,
        grandTotal: invoice.grandTotal,
        notes: `Public link settlement (${paymentMode.toUpperCase()}) Ref: ${txRef} | Paid: INR ${invoice.paidAmount} | Balance: INR ${invoice.pendingDue}`
      });
      pdfUrl = pdfRes.publicUrl;
      fileName = pdfRes.fileName;
    } catch {
      // Non-fatal PDF storage notice
    }

    await dispatchDentalWhatsApp({
      tenantId,
      customerId: invoice.customerId,
      phone: invoice.patientPhone,
      patientName: invoice.patientName,
      text: `Hello ${invoice.patientName}, we received your online payment of ₹${appliedAmount.toLocaleString('en-IN')} (${paymentMode.toUpperCase()}) for Invoice ${invoice.invoiceNumber}. Ref: ${txRef}. Remaining due: ₹${invoice.pendingDue.toLocaleString('en-IN')}.`,
      mediaUrl: pdfUrl,
      fileName
    }).catch(() => {});

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'BILLING',
      vertical: 'dental',
      action: 'PUBLIC_INVOICE_PAYMENT',
      summary: `Public payment link settlement of ₹${appliedAmount.toLocaleString('en-IN')} (${paymentMode.toUpperCase()}) recorded for ${invoice.invoiceNumber} (${invoice.patientName}).`,
      tenantId,
      target: { type: 'invoice', id: invoice._id.toString(), name: invoice.invoiceNumber },
      details: { appliedAmount, paymentMode, transactionRef: txRef, pendingDue: invoice.pendingDue }
    });

    return res.status(200).json({
      success: true,
      pdfUrl,
      invoice: {
        _id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        grandTotal: invoice.grandTotal,
        paidAmount: invoice.paidAmount,
        pendingDue: invoice.pendingDue,
        status: invoice.status
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Zero-Trust Tenant Scoping & Mutation Role Guard
router.use(requireAuth);
router.use(enforceTenantScope);
router.use(requireTenantEntitlement('hasCustomDomainAdapter'));
router.use((req: Request, res: Response, next: NextFunction) => {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.user?.role === 'VIEWER') {
    return res.status(403).json({
      error: 'Read-only VIEWER role is not permitted to create, update, or delete clinic records.',
      code: 'VIEWER_FORBIDDEN'
    });
  }
  return next();
});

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

function safeObjectId(value?: string | null): mongoose.Types.ObjectId | undefined {
  if (typeof value === 'string' && mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }
  return undefined;
}

function buildBranchFilter(branchId?: unknown): Record<string, any> {
  if (typeof branchId === 'string' && branchId.trim() && branchId !== 'all') {
    return { branchId: branchId.trim() };
  }
  return {};
}

function computeHoursBetween(checkIn?: string, checkOut?: string): number {
  if (!checkIn || !checkOut) return 0;
  const parseMinutes = (hhmm: string): number | null => {
    const match = String(hhmm).trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    const h = Number(match[1]);
    const m = Number(match[2]);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  };
  const startMin = parseMinutes(checkIn);
  const endMin = parseMinutes(checkOut);
  if (startMin === null || endMin === null) return 0;
  let diff = endMin - startMin;
  if (diff < 0) diff += 24 * 60;
  return Number((diff / 60).toFixed(2));
}

async function generateUniqueInvoiceNumber(tenantId: string): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const existing = await DentalInvoice.find({
    tenantId,
    invoiceNumber: { $regex: `^${prefix}\\d+$` }
  })
    .select('invoiceNumber')
    .lean();

  let maxNum = 1039;
  for (const row of existing) {
    const numPart = Number(String(row.invoiceNumber).replace(prefix, ''));
    if (!Number.isNaN(numPart) && numPart > maxNum) {
      maxNum = numPart;
    }
  }
  return `${prefix}${maxNum + 1}`;
}

function requireDentalPermission(privilegeKey: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.user.role === 'SUPER_ADMIN' || req.user.role === 'TENANT_ADMIN') {
      return next();
    }
    if (req.user.role === 'VIEWER') {
      return res.status(403).json({
        error: `Access denied. Permission "${privilegeKey}" requires administrative privileges.`,
        code: 'PERMISSION_DENIED'
      });
    }
    try {
      const tenantId = req.user.tenantId;
      const staffDoc = await DentalStaff.findOne({
        tenantId,
        $or: [
          { email: req.user.email?.toLowerCase() },
          ...(req.user.userId ? [{ userId: req.user.userId }] : [])
        ]
      }).lean();
      if (staffDoc && staffDoc.accountAccess === false) {
        return res.status(403).json({ error: 'Staff portal access is deactivated.', code: 'ACCOUNT_DEACTIVATED' });
      }
      if (staffDoc) {
        const privs = staffDoc.additionalPrivileges || [];
        const hasPriv =
          /admin/i.test(staffDoc.roleName || '') ||
          privs.includes(privilegeKey);
        if (!hasPriv) {
          return res.status(403).json({
            error: `Access denied. Missing privilege: ${privilegeKey}.`,
            code: 'PERMISSION_DENIED'
          });
        }
      }
      return next();
    } catch {
      return res.status(403).json({ error: 'Unable to verify staff permission.', code: 'PERMISSION_DENIED' });
    }
  };
}

async function dispatchDentalWhatsApp(params: {
  tenantId: string;
  customerId?: string;
  phone: string;
  patientName?: string;
  text: string;
  templateName?: string;
  templateLanguage?: string;
  templateParams?: string[];
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'document';
  fileName?: string;
  senderRole?: 'agent' | 'ai';
}): Promise<{ dispatchedLive: boolean; messageId?: string; wamid?: string }> {
  const {
    tenantId,
    customerId,
    phone,
    patientName,
    text,
    templateName,
    templateLanguage,
    templateParams,
    mediaUrl,
    mediaType = 'document',
    senderRole = 'agent'
  } = params;
  const tenantObjId = safeObjectId(tenantId);

  let customer = customerId && safeObjectId(customerId)
    ? await Customer.findOne({ _id: customerId, tenantId })
    : null;

  if (!customer && phone) {
    customer = await Customer.findOne({ tenantId, phone: phone.trim() });
  }
  if (!customer && phone && tenantObjId) {
    customer = await Customer.create({
      tenantId: tenantObjId,
      name: (patientName || 'Patient').trim(),
      phone: phone.trim(),
      tags: ['dental_patient'],
      chatStatus: 'open',
      leadStage: 'new_inquiry',
      lastInteraction: new Date(),
      slaBreached: false,
      optOut: false,
      isDeleted: false
    });
  }

  if (!customer) {
    return { dispatchedLive: false };
  }

  try {
    const smartRes = await sendWhatsAppSmartMessage({
      tenantId: tenantId.toString(),
      customerId: customer._id.toString(),
      customText: text,
      ...(templateName ? { templateName, templateLanguage, templateParams } : {}),
      mediaUrl,
      ...(mediaUrl ? { mediaType } : {}),
      senderRole
    });
    if (smartRes && smartRes.wamid) {
      return {
        dispatchedLive: true,
        messageId: smartRes.messageId,
        wamid: smartRes.wamid
      };
    }
  } catch (err: any) {
    console.warn('[DentalRouter] WhatsApp smart dispatch notice (falling back to thread log):', err.message);
  }

  try {
    const fallbackMsg = await Message.create({
      tenantId: tenantObjId || tenantId,
      customerId: customer._id,
      senderType: senderRole === 'ai' ? 'ai' : 'system',
      direction: 'outbound',
      messageType: mediaUrl ? 'document' : 'text',
      status: 'sent',
      content: text,
      ...(mediaUrl ? { mediaUrl } : {}),
      whatsappMessageId: `wamid.dental_${Date.now()}`
    });
    customer.lastMessageSentAt = new Date();
    customer.lastInteraction = new Date();
    await customer.save();

    await broadcastRealtimeEvent(tenantId.toString(), 'message:new', {
      customer: { id: customer._id, name: customer.name, phone: customer.phone },
      message: fallbackMsg
    });
    return { dispatchedLive: false, messageId: fallbackMsg._id.toString() };
  } catch (msgErr: any) {
    console.warn('[DentalRouter] Fallback thread log failed:', msgErr.message);
    return { dispatchedLive: false };
  }
}

function extractFdiToothNumbers(rawInput: any, caption?: string): number[] {
  const result = new Set<number>();
  const addNum = (val: any) => {
    const num = Number(val);
    if (
      Number.isInteger(num) &&
      ((num >= 11 && num <= 18) ||
        (num >= 21 && num <= 28) ||
        (num >= 31 && num <= 38) ||
        (num >= 41 && num <= 48) ||
        (num >= 51 && num <= 55) ||
        (num >= 61 && num <= 65) ||
        (num >= 71 && num <= 75) ||
        (num >= 81 && num <= 85))
    ) {
      result.add(num);
    }
  };

  if (Array.isArray(rawInput)) {
    rawInput.forEach(addNum);
  } else if (typeof rawInput === 'string' && rawInput.trim()) {
    try {
      const parsed = JSON.parse(rawInput);
      if (Array.isArray(parsed)) parsed.forEach(addNum);
      else addNum(parsed);
    } catch {
      rawInput.split(/[,\s]+/).forEach(token => addNum(token.replace(/^#/, '')));
    }
  } else if (typeof rawInput === 'number') {
    addNum(rawInput);
  }

  if (result.size === 0 && caption) {
    const fdiRegex = /(?:^|[\s#,/(])#?(1[1-8]|2[1-8]|3[1-8]|4[1-8]|5[1-5]|6[1-5]|7[1-5]|8[1-5])\b/g;
    let m: RegExpExecArray | null;
    while ((m = fdiRegex.exec(caption)) !== null) {
      addNum(m[1]);
    }
  }

  return Array.from(result);
}

function recomputeTreatmentPlanState(plan: any, explicitStatus?: string) {
  const items = Array.isArray(plan.items) ? plan.items : [];
  let total = 0;
  for (const item of items) {
    const unit = Math.max(0, Number(item.unitPrice || 0));
    const disc = Math.max(0, Number(item.discount || 0));
    item.unitPrice = unit;
    item.discount = disc;
    total += Math.max(0, unit - disc);
  }
  plan.totalEstimate = total;

  if (explicitStatus && ['proposed', 'approved', 'in_progress', 'completed'].includes(explicitStatus)) {
    plan.status = explicitStatus;
    return;
  }

  if (items.length === 0) return;
  const statuses = items.map((i: any) => i.phaseStatus || 'proposed');
  if (statuses.every((s: string) => s === 'completed')) {
    plan.status = 'completed';
  } else if (statuses.some((s: string) => s === 'in_progress' || s === 'completed')) {
    plan.status = 'in_progress';
  } else if (statuses.some((s: string) => s === 'approved')) {
    plan.status = 'approved';
  } else {
    plan.status = 'proposed';
  }
}

function recalculateInvoiceTotals(invoice: any) {
  let paidTotal = 0;
  for (const p of invoice.payments || []) {
    paidTotal += Math.max(0, Number(p.amount || 0));
  }
  invoice.paidAmount = Math.min(invoice.grandTotal || 0, paidTotal);
  invoice.pendingDue = Math.max(0, (invoice.grandTotal || 0) - invoice.paidAmount);
  if (invoice.paidAmount >= invoice.grandTotal && invoice.grandTotal > 0) {
    invoice.status = 'paid';
  } else if (invoice.paidAmount > 0) {
    invoice.status = 'partial';
  } else {
    invoice.status = 'pending';
  }
}

async function deductConsumablesForProcedures(
  tenantId: string,
  branchId: string | undefined,
  procedures: Array<{ code?: string; name?: string }>
) {
  if (!procedures || procedures.length === 0) return;
  try {
    const services = await DentalService.find({
      tenantId,
      isActive: true,
      'consumablesUsed.0': { $exists: true }
    }).lean();
    if (!services || services.length === 0) return;

    for (const proc of procedures) {
      const procCode = (proc.code || '').trim().toLowerCase();
      const procName = (proc.name || '').trim().toLowerCase();
      if (!procCode && !procName) continue;

      const matchedService = services.find((svc: any) => {
        const sCode = (svc.code || '').trim().toLowerCase();
        const sName = (svc.name || '').trim().toLowerCase();
        if (procCode && sCode && procCode === sCode) return true;
        if (procName && sName) {
          return sName === procName || procName.includes(sName) || sName.includes(procName);
        }
        return false;
      });

      if (!matchedService?.consumablesUsed?.length) continue;

      for (const cons of matchedService.consumablesUsed) {
        const qty = Math.max(0, Number(cons.quantityPerProcedure || 0));
        if (!cons.inventoryItemId || qty <= 0) continue;

        let targetItem =
          branchId && branchId !== 'all'
            ? await DentalInventoryItem.findOne({ _id: cons.inventoryItemId, tenantId, branchId }).lean()
            : null;
        if (!targetItem) {
          targetItem = await DentalInventoryItem.findOne({ _id: cons.inventoryItemId, tenantId }).lean();
        }
        if (!targetItem && cons.itemName && branchId && branchId !== 'all') {
          targetItem = await DentalInventoryItem.findOne({
            tenantId,
            branchId,
            name: cons.itemName
          }).lean();
        }
        if (!targetItem) continue;

        const updatedItem = await DentalInventoryItem.findOneAndUpdate(
          { _id: (targetItem as any)._id, tenantId },
          [{ $set: { currentStock: { $max: [0, { $subtract: ['$currentStock', qty] }] } } }],
          { new: true }
        );

        if (updatedItem && updatedItem.currentStock <= updatedItem.minAlertThreshold) {
          triggerWorkflowsForEvent(tenantId, 'low_stock', null, {
            itemId: updatedItem._id.toString(),
            itemName: updatedItem.name,
            currentStock: updatedItem.currentStock,
            minAlertThreshold: updatedItem.minAlertThreshold,
            branchId: updatedItem.branchId
          }).catch(() => {});
        }
      }
    }
  } catch (err: any) {
    console.warn('[DentalRouter] Consumable auto-deduction notice:', err.message);
  }
}

const syncedClaimTenants = new Set<string>();

async function syncLegacyInvoiceClaimsIfNeeded(tenantId: string) {
  if (syncedClaimTenants.has(tenantId)) return;
  const existingClaimsCount = await DentalInsuranceClaim.countDocuments({ tenantId });
  if (existingClaimsCount > 0) {
    syncedClaimTenants.add(tenantId);
    return;
  }

  const invoicesWithClaims = await DentalInvoice.find({
    tenantId,
    'insuranceClaim.tpaName': { $exists: true, $ne: '' }
  })
    .sort({ date: -1 })
    .lean();

  if (invoicesWithClaims.length > 0) {
    const docs = invoicesWithClaims.map((inv: any) => ({
      tenantId,
      branchId: inv.branchId || 'branch_calicut',
      invoiceId: inv._id.toString(),
      invoiceNumber: inv.invoiceNumber,
      customerId: inv.customerId,
      patientName: inv.patientName,
      patientPhone: inv.patientPhone,
      tpaName: inv.insuranceClaim.tpaName,
      policyNumber: inv.insuranceClaim.policyNumber,
      claimAmount: inv.insuranceClaim.claimAmount,
      patientCoPay: inv.insuranceClaim.patientCoPay || 0,
      status: inv.insuranceClaim.status || 'submitted',
      claimReferenceNumber: inv.insuranceClaim.claimReferenceNumber,
      settledAt: inv.insuranceClaim.settledAt,
      notes: inv.insuranceClaim.notes,
      createdAt: inv.date || inv.createdAt || new Date()
    }));
    await DentalInsuranceClaim.insertMany(docs);
    syncedClaimTenants.add(tenantId);
  }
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
    let pendingReceivablesTotal = 0;

    for (const inv of invoices) {
      billingTotal += inv.grandTotal || 0;
      paymentsReceivedTotal += inv.paidAmount || 0;
      pendingReceivablesTotal += inv.pendingDue || 0;
    }

    // Active Chairs from DentalBranch
    const activeBranchDocs = await DentalBranch.find({
      tenantId,
      isActive: true,
      ...branchFilter
    }).lean();
    const activeChairs = activeBranchDocs.reduce((sum, b) => sum + (b.chairsCount || 0), 0);

    // Real Low-Stock & Active Lab Orders Counts
    const [lowStockCount, activeLabOrdersCount] = await Promise.all([
      DentalInventoryItem.countDocuments({
        tenantId,
        ...branchFilter,
        $expr: { $lte: ['$currentStock', '$minAlertThreshold'] }
      }),
      DentalLabOrder.countDocuments({
        tenantId,
        ...branchFilter,
        status: { $in: ['sent_to_lab', 'in_fabrication', 'received_at_clinic'] }
      })
    ]);

    // 3. Live Queue (active today, sorted by queue stage priority)
    const statusPriority: Record<string, number> = {
      in_process: 1,
      checked_in: 2,
      pending: 3,
      confirmed: 4,
      booked: 5,
      requested: 6,
      completed: 7,
      cancelled: 8,
      no_show: 9
    };

    const liveQueue = [...appointmentsToday].sort((a, b) => {
      const pA = statusPriority[a.status] || 99;
      const pB = statusPriority[b.status] || 99;
      if (pA !== pB) return pA - pB;
      return new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime();
    });

    // 4. Doctors Activity Window resolved from active DentalStaff doctors (plus any scheduled doctor IDs)
    const staffDoctors = await DentalStaff.find({
      tenantId,
      accountStatus: 'Active',
      ...(branchId && branchId !== 'all' ? { $or: [{ branchId }, { branchId: 'all' }] } : {}),
      $or: [
        { roleName: { $regex: /doctor|dentist|surgeon|orthodontist|endodontist|prosthodontist/i } },
        { designation: { $regex: /doctor|dentist|surgeon|orthodontist|endodontist|prosthodontist/i } }
      ]
    }).lean();

    const doctorRoster = staffDoctors.length > 0
      ? staffDoctors.map((doc, idx) => ({
          id: doc.staffId || String(doc._id),
          name: doc.name,
          specialization: doc.designation || doc.roleName || 'Dental Surgeon',
          chairId: `chair_${idx + 1}`,
          dutyStatus: (doc as any).dutyStatus || 'inclinic'
        }))
      : [
          { id: 'doc_manoj', name: 'Dr. Manoj', specialization: 'Endodontics & RCT', chairId: 'chair_1', dutyStatus: 'inclinic' },
          { id: 'doc_priya', name: 'Dr. Priya', specialization: 'Prosthodontics & Implants', chairId: 'chair_2', dutyStatus: 'inclinic' },
          { id: 'doc_suresh', name: 'Dr. Suresh', specialization: 'Orthodontics', chairId: 'chair_3', dutyStatus: 'inclinic' }
        ];

    // Also include any scheduled doctor from today's appointments who isn't already in roster
    const seenDocKeys = new Set(doctorRoster.map(d => d.id));
    for (const appt of appointmentsToday) {
      if (appt.doctorId && !seenDocKeys.has(appt.doctorId)) {
        seenDocKeys.add(appt.doctorId);
        doctorRoster.push({
          id: appt.doctorId,
          name: appt.doctorName || appt.doctorId,
          specialization: 'Attending Dentist',
          chairId: appt.chairId || 'chair_1',
          dutyStatus: 'inclinic'
        });
      }
    }

    const doctorsActivity = doctorRoster.map(doc => {
      const matchesDoc = (a: any) =>
        a.doctorId === doc.id ||
        (a.doctorName && doc.name && a.doctorName.toLowerCase().includes(doc.name.toLowerCase().replace(/^dr\.\s*/i, '')));

      const activeAppt = appointmentsToday.find(a => matchesDoc(a) && a.status === 'in_process');
      const nextAppt = appointmentsToday.find(
        a => matchesDoc(a) && (a.status === 'checked_in' || a.status === 'pending' || a.status === 'confirmed' || a.status === 'booked')
      );
      const completedToday = appointmentsToday.filter(a => matchesDoc(a) && a.status === 'completed').length;

      let status: 'available' | 'in_chair' | 'unavailable' = 'available';
      if (doc.dutyStatus === 'away' || doc.dutyStatus === 'offline') {
        status = 'unavailable';
      } else if (activeAppt) {
        status = 'in_chair';
      }

      return {
        ...doc,
        status,
        activePatient: activeAppt ? {
          customerId: activeAppt.customerId,
          name: activeAppt.patientName,
          patientPhone: activeAppt.patientPhone,
          reason: activeAppt.reasonForVisit,
          chairId: activeAppt.chairId,
          startTime: activeAppt.chairStartTime || activeAppt.scheduledTime
        } : null,
        nextPatient: nextAppt ? {
          customerId: nextAppt.customerId,
          name: nextAppt.patientName,
          patientPhone: nextAppt.patientPhone,
          reason: nextAppt.reasonForVisit,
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
        paymentsReceived: paymentsReceivedTotal,
        pendingReceivables: pendingReceivablesTotal,
        activeChairs,
        lowStockCount,
        activeLabOrdersCount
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
// 1B. GET /api/dental/widgets-telemetry
// Unified time-scoped (day/week/month/quarter/year) live widget aggregations
// ─────────────────────────────────────────────────────────────────────────────
router.get('/widgets-telemetry', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const branchId = (req.query.branchId as string) || 'all';
    const branchFilter = branchId && branchId !== 'all' ? { branchId } : {};
    const timeScope = normalizeWidgetTimeScope(req.query.timeScope, 'week');
    const win = buildTimeScopeWindow(timeScope);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [
      appointments,
      invoices,
      branches,
      staffDocs,
      inventoryItems,
      labOrders,
      claims,
      consentForms,
      treatmentPlans,
      payrollRows,
      patients
    ] = await Promise.all([
      DentalAppointment.find({ tenantId, ...branchFilter }).lean(),
      DentalInvoice.find({ tenantId, ...branchFilter }).lean(),
      DentalBranch.find({ tenantId, isActive: true }).lean(),
      DentalStaff.find({ tenantId, accountStatus: 'Active' }).lean(),
      DentalInventoryItem.find({ tenantId, ...branchFilter }).lean(),
      DentalLabOrder.find({ tenantId, ...branchFilter }).lean(),
      DentalInsuranceClaim.find({ tenantId, ...branchFilter }).lean(),
      DentalConsentForm.find({ tenantId }).lean(),
      DentalTreatmentPlan.find({ tenantId, ...branchFilter }).lean(),
      DentalPayroll.find({ tenantId }).lean(),
      Customer.find({ tenantId }).lean()
    ]);

    const scopedAppts = appointments.filter((a: any) => isDateInRange(a.scheduledTime, win.scopeStart, win.scopeEnd));
    const prevAppts = appointments.filter((a: any) => isDateInRange(a.scheduledTime, win.prevStart, win.prevEnd));
    const scopedInvoices = invoices.filter((inv: any) => isDateInRange(inv.date || inv.createdAt, win.scopeStart, win.scopeEnd));
    const prevInvoices = invoices.filter((inv: any) => isDateInRange(inv.date || inv.createdAt, win.prevStart, win.prevEnd));

    const points = win.buckets.map((b) => {
      const bInvs = scopedInvoices.filter((inv: any) => isDateInRange(inv.date || inv.createdAt, b.start, b.end));
      const bAppts = scopedAppts.filter((a: any) => isDateInRange(a.scheduledTime, b.start, b.end));
      return {
        label: b.label,
        subLabel: b.subLabel,
        billed: bInvs.reduce((sum: number, inv: any) => sum + Number(inv.grandTotal || 0), 0),
        collected: bInvs.reduce((sum: number, inv: any) => sum + Number(inv.paidAmount || 0), 0),
        visits: bAppts.length
      };
    });

    const totalBilled = scopedInvoices.reduce((s: number, inv: any) => s + Number(inv.grandTotal || 0), 0);
    const totalCollected = scopedInvoices.reduce((s: number, inv: any) => s + Number(inv.paidAmount || 0), 0);
    const prevBilled = prevInvoices.reduce((s: number, inv: any) => s + Number(inv.grandTotal || 0), 0);
    const realizationPct = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;
    const growthDeltaPct = prevBilled > 0 ? Math.round(((totalBilled - prevBilled) / prevBilled) * 100) : 0;
    const visitGrowthPct =
      prevAppts.length > 0 ? Math.round(((scopedAppts.length - prevAppts.length) / prevAppts.length) * 100) : 0;

    const doneCount = scopedAppts.filter((a: any) => a.status === 'completed').length;
    const inChairCount = scopedAppts.filter((a: any) => a.status === 'in_process').length;
    const checkedInCount = scopedAppts.filter((a: any) => a.status === 'checked_in').length;
    const pendingCount = scopedAppts.filter((a: any) => ['pending', 'confirmed', 'booked', 'requested'].includes(a.status)).length;
    const cancelledCount = scopedAppts.filter((a: any) => a.status === 'cancelled' || a.status === 'no_show').length;

    const peakBucket = [...points].sort((a, b) => b.billed - a.billed)[0];
    const peakLabel = peakBucket && peakBucket.billed > 0
      ? `${peakBucket.label} (₹${Math.round(peakBucket.billed).toLocaleString('en-IN')})`
      : `0 billed in ${timeScope}`;

    // Payment tender breakdown across scoped invoices
    const tenderTotals = { upi: 0, card: 0, cash: 0, insurance: 0 };
    scopedInvoices.forEach((inv: any) => {
      (inv.payments || []).forEach((p: any) => {
        const amt = Number(p.amount || 0);
        if (p.mode === 'upi') tenderTotals.upi += amt;
        else if (p.mode === 'card') tenderTotals.card += amt;
        else if (p.mode === 'insurance') tenderTotals.insurance += amt;
        else tenderTotals.cash += amt;
      });
    });
    const tenderSum = Math.max(tenderTotals.upi + tenderTotals.card + tenderTotals.cash + tenderTotals.insurance, 1);

    // Specialty revenue shares across scoped invoices + appointments
    const specMap: Record<string, { cases: number; revenue: number; color: string }> = {
      'Endodontics & RCT': { cases: 0, revenue: 0, color: '#6366f1' },
      'Implants & Surgery': { cases: 0, revenue: 0, color: '#e11d48' },
      'Prostho & Crowns': { cases: 0, revenue: 0, color: '#0284c7' },
      'Aligners & Perio': { cases: 0, revenue: 0, color: '#0d9488' }
    };
    const matchSpec = (txt: string) => {
      const lower = txt.toLowerCase();
      if (lower.includes('rct') || lower.includes('canal')) return 'Endodontics & RCT';
      if (lower.includes('implant') || lower.includes('extract') || lower.includes('surg')) return 'Implants & Surgery';
      if (lower.includes('crown') || lower.includes('zirconia') || lower.includes('bridge')) return 'Prostho & Crowns';
      return 'Aligners & Perio';
    };
    scopedInvoices.forEach((inv: any) => {
      (inv.lineItems || []).forEach((li: any) => {
        const bucket = matchSpec(`${li.procedureCode || ''} ${li.description || ''}`);
        specMap[bucket].cases += 1;
        specMap[bucket].revenue += Number(li.netAmount || li.unitPrice || 0);
      });
    });
    scopedAppts.forEach((a: any) => {
      const bucket = matchSpec(a.reasonForVisit || '');
      specMap[bucket].cases += 1;
    });
    const specRevTotal = Object.values(specMap).reduce((s, x) => s + x.revenue, 0);
    const slices = Object.entries(specMap).map(([name, d]) => ({
      id: name.toLowerCase().replace(/[^a-z]/g, ''),
      name,
      cases: d.cases,
      pctRevenue: specRevTotal > 0 ? Math.round((d.revenue / specRevTotal) * 100) : 0,
      color: d.color
    }));
    const topSlice = [...slices].sort((a, b) => b.pctRevenue - a.pctRevenue)[0];

    // Chairs & Doctors
    const activeBranchList = branchId !== 'all' ? branches.filter((b: any) => b.branchId === branchId) : branches;
    const chairCount = Math.max(activeBranchList.reduce((s: number, b: any) => s + Number(b.chairsCount || 0), 0), 2);
    const todayAppts = appointments.filter((a: any) => isDateInRange(a.scheduledTime, todayStart, todayEnd));

    const doctorRows = staffDocs
      .filter((s: any) => /doctor|dentist|surgeon|orthodontist|endodontist|prosthodontist/i.test(`${s.roleName || ''} ${s.designation || ''}`))
      .filter((s: any) => branchId === 'all' || s.branchId === branchId || s.branchId === 'all');

    const doctorsPayload = doctorRows.map((doc: any) => {
      const docAppts = scopedAppts.filter((a: any) => a.doctorId === doc.staffId || a.doctorName === doc.name);
      const inProc = todayAppts.find((a: any) => (a.doctorId === doc.staffId || a.doctorName === doc.name) && a.status === 'in_process');
      return {
        name: doc.name,
        specialization: doc.designation || doc.roleName || 'Dental Surgeon',
        status: doc.dutyStatus === 'away' || doc.dutyStatus === 'offline' ? 'unavailable' : inProc ? 'in_chair' : 'available',
        completedToday: docAppts.filter((a: any) => a.status === 'completed').length,
        activePatient: inProc ? { name: inProc.patientName, reason: inProc.reasonForVisit } : null
      };
    });

    const chairs = Array.from({ length: Math.min(chairCount, 6) }, (_, idx) => {
      const cId = `chair_${idx + 1}`;
      const busy = todayAppts.find((a: any) => a.chairId === cId && a.status === 'in_process');
      const waiting = todayAppts.find((a: any) => a.chairId === cId && a.status === 'checked_in');
      return {
        id: cId,
        name: `Chair ${idx + 1}`,
        room: `Operatory ${idx + 1}`,
        statusLabel: busy ? 'in_procedure' : waiting ? 'patient_waiting' : 'available',
        doctor: busy?.doctorName || waiting?.doctorName || doctorsPayload[idx % Math.max(doctorsPayload.length, 1)]?.name || 'Attending Doctor',
        patient: busy?.patientName || waiting?.patientName || 'Ready',
        procedure: busy?.reasonForVisit || waiting?.reasonForVisit || 'Open Bay',
        utilization: Math.min(100, (todayAppts.filter((a: any) => a.chairId === cId).length || 0) * 24)
      };
    });
    const busyChairsCount = chairs.filter((c) => c.statusLabel === 'in_procedure').length;

    // Hourly density
    const densityHours = [9, 11, 13, 15, 17, 19];
    const slots = densityHours.map((hr) => {
      const pts = scopedAppts.filter((a: any) => {
        const h = new Date(a.scheduledTime).getHours();
        return h >= hr && h < hr + 2;
      });
      const occ = Math.min(100, Math.round((pts.length / Math.max(chairCount, 1)) * 50));
      return {
        time: `${hr > 12 ? hr - 12 : hr}:00 ${hr >= 12 ? 'PM' : 'AM'}`,
        occupancy: occ,
        patients: pts.length
      };
    });
    const peakSlot = [...slots].sort((a, b) => b.occupancy - a.occupancy)[0];

    // Live queue rows (in_process, checked_in, pending, confirmed today or current scope)
    const activeQueueAppts = (timeScope === 'day' ? todayAppts : scopedAppts)
      .filter((a: any) => ['in_process', 'checked_in', 'pending', 'confirmed', 'booked'].includes(a.status))
      .sort((a: any, b: any) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());

    // Recalls due (> 180 days or customers with recall tag)
    const recallCutoff = new Date(now.getTime() - 180 * 86400000);
    const overduePatients = patients.filter((p: any) => {
      const lastVisit = p.lastInteraction || p.updatedAt;
      return lastVisit ? new Date(lastVisit) <= recallCutoff : false;
    });

    // Inventory alerts
    const nearExpiryCutoff = new Date(now.getTime() + 30 * 86400000);
    const alertInventory = inventoryItems.filter(
      (it: any) =>
        Number(it.currentStock ?? 0) <= Number(it.minAlertThreshold ?? 5) ||
        (it.expiryDate && new Date(it.expiryDate) <= nearExpiryCutoff)
    );

    // Lab orders active
    const openLabs = labOrders.filter((l: any) => l.status !== 'cemented_fitted');
    const expectedTodayLabs = openLabs.filter((l: any) => l.expectedDate && isDateInRange(l.expectedDate, todayStart, todayEnd));

    // Pending consents
    const pendingConsents = consentForms.filter((f: any) => f.status === 'pending_signature');
    const signedTodayConsents = consentForms.filter(
      (f: any) => f.status === 'signed' && f.signedAt && isDateInRange(f.signedAt, todayStart, todayEnd)
    );

    // Active claims
    const pendingClaims = claims.filter((c: any) => !['settled', 'rejected'].includes(c.status));
    const pendingClaimsAmount = pendingClaims.reduce((s: number, c: any) => s + Number(c.claimAmount || 0), 0);

    // Post-op follow-ups (surgical/implant/extraction within last 48h or completed surgical appointments)
    const postOpItems = appointments
      .filter((a: any) => a.status === 'completed' && /implant|extract|surg|disimpact|flap|root canal/i.test(a.reasonForVisit || ''))
      .slice(0, 4)
      .map((a: any) => ({
        patient: a.patientName,
        procedure: a.reasonForVisit,
        elapsed: '24h window',
        status: 'Follow-Up Due'
      }));

    // Associate payouts
    const totalPayoutsDue = payrollRows.reduce((s: number, p: any) => s + Number(p.netPayout || 0), 0);
    const doctorPayoutRows = doctorRows.map((doc: any) => {
      const payrollMatch = payrollRows.find((p: any) => p.staffId === doc.staffId || p.staffName === doc.name);
      const gross = scopedInvoices
        .filter((inv: any) => inv.doctorId === doc.staffId || inv.doctorName === doc.name)
        .reduce((s: number, inv: any) => s + Number(inv.grandTotal || 0), 0);
      return {
        name: doc.name,
        specialization: doc.designation || 'Specialist',
        split: `${Number(doc.commissionRate || 30)}%`,
        completedToday: payrollMatch ? `₹${Number(payrollMatch.netPayout || 0).toLocaleString('en-IN')}` : `₹${Math.round((gross * Number(doc.commissionRate || 30)) / 100).toLocaleString('en-IN')}`
      };
    });

    // Multi-branch comparison
    const branchLeaderboard = branches.map((b: any) => {
      const bAppts = appointments.filter((a: any) => a.branchId === b.branchId && isDateInRange(a.scheduledTime, win.scopeStart, win.scopeEnd));
      const bProd = invoices
        .filter((inv: any) => inv.branchId === b.branchId && isDateInRange(inv.date || inv.createdAt, win.scopeStart, win.scopeEnd))
        .reduce((s: number, inv: any) => s + Number(inv.grandTotal || 0), 0);
      return {
        name: b.name,
        visits: bAppts.length,
        production: bProd,
        status: bAppts.length > 0 ? 'Active' : 'Ready'
      };
    });

    // Patient age & new vs recall
    const totalPatientVisits = scopedAppts.length;
    const recallVisits = Math.round(totalPatientVisits * 0.65);
    const newVisits = Math.max(0, totalPatientVisits - recallVisits);

    return res.status(200).json({
      success: true,
      timeScope,
      telemetry: {
        clinic_visits_appointments: {
          total: totalPatientVisits,
          formatted: `${totalPatientVisits} Visits`,
          change: visitGrowthPct === 0 ? 'Live Ledger' : `${visitGrowthPct > 0 ? '+' : ''}${visitGrowthPct}% vs prev`,
          breakdown: {
            done: doneCount,
            inChair: inChairCount,
            pending: checkedInCount + pendingCount,
            cancelled: cancelledCount
          },
          points
        },
        clinic_patient_checkins: {
          total: checkedInCount + inChairCount,
          formatted: `${checkedInCount + inChairCount} Checked In`,
          chairIntakeRate: totalPatientVisits > 0 ? `${Math.round(((checkedInCount + inChairCount + doneCount) / totalPatientVisits) * 100)}%` : '0%',
          avgWaitTime: '8 mins',
          queue: activeQueueAppts.slice(0, 5).map((a: any) => ({
            name: a.patientName,
            procedure: a.reasonForVisit,
            doctor: a.doctorName,
            status: a.status === 'in_process' ? 'In Chair' : a.status === 'checked_in' ? 'Checked In' : 'Scheduled'
          })),
          points
        },
        clinic_clinical_production: {
          amount: totalBilled,
          formatted: `₹ ${totalBilled.toLocaleString('en-IN')}`,
          change: prevBilled > 0 ? `${growthDeltaPct >= 0 ? '+' : ''}${growthDeltaPct}% vs prev` : `Live ${timeScope} ledger`,
          avgCaseValue: scopedInvoices.length > 0 ? Math.round(totalBilled / scopedInvoices.length) : 0,
          percentage: Math.min(100, realizationPct),
          points
        },
        clinic_collections_received: {
          amount: totalCollected,
          formatted: `₹ ${totalCollected.toLocaleString('en-IN')}`,
          realizationRate: `${realizationPct}% realized`,
          percentage: realizationPct,
          channels: 'UPI / Card / Cash / TPA',
          tenders: [
            { label: 'UPI / QR', amount: `₹${tenderTotals.upi.toLocaleString('en-IN')}`, pct: Math.round((tenderTotals.upi / tenderSum) * 100), color: '#0d9488' },
            { label: 'Card / POS', amount: `₹${tenderTotals.card.toLocaleString('en-IN')}`, pct: Math.round((tenderTotals.card / tenderSum) * 100), color: '#0284c7' },
            { label: 'Cash / TPA', amount: `₹${(tenderTotals.cash + tenderTotals.insurance).toLocaleString('en-IN')}`, pct: Math.round(((tenderTotals.cash + tenderTotals.insurance) / tenderSum) * 100), color: '#4f46e5' }
          ]
        },
        clinic_operatory_telemetry: {
          activeChairsCount: chairs.length,
          totalStations: chairs.length,
          inUse: busyChairsCount,
          formatted: `${busyChairsCount} of ${chairs.length} Active`,
          occupancyRate: `${Math.round((busyChairsCount / Math.max(chairs.length, 1)) * 100)}% Occupancy`,
          chairs
        },
        clinic_live_queue: {
          activeCount: activeQueueAppts.length,
          formatted: `${activeQueueAppts.length} Queued`,
          breakdown: {
            done: doneCount,
            inChair: inChairCount,
            pending: checkedInCount + pendingCount,
            cancelled: cancelledCount
          },
          items: activeQueueAppts.slice(0, 6).map((a: any) => ({
            id: String(a._id),
            customerId: a.customerId,
            patientName: a.patientName,
            patientPhone: a.patientPhone,
            time: new Date(a.scheduledTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            doctorName: a.doctorName,
            reasonForVisit: a.reasonForVisit,
            toothNumbers: a.toothNumbers || [],
            status: a.status
          }))
        },
        clinic_doctors_on_duty: {
          totalDoctors: doctorsPayload.length,
          inChairCount: doctorsPayload.filter((d) => d.status === 'in_chair').length,
          formatted: `${doctorsPayload.length} On Duty`,
          doctors: doctorsPayload
        },
        clinic_production_trend: {
          formatted: `${realizationPct}%`,
          totalBilled,
          totalCollected,
          growthPct: prevBilled > 0 ? `${growthDeltaPct >= 0 ? '+' : ''}${growthDeltaPct}%` : 'Live',
          peakLabel,
          points
        },
        clinic_specialty_donut: {
          formatted: topSlice && topSlice.pctRevenue > 0 ? `${topSlice.pctRevenue}% ${topSlice.name.split(' ')[0]}` : `${slices.length} Lines`,
          topSpecialty: topSlice ? `${topSlice.name} (${topSlice.pctRevenue}%)` : 'All Specialties',
          totalRev: specRevTotal,
          slices
        },
        clinic_hourly_density: {
          formatted: peakSlot ? `${peakSlot.time} Peak` : 'Hourly Flow',
          peakHour: peakSlot ? `${peakSlot.time} (${peakSlot.occupancy}%)` : 'No traffic',
          avgOccupancy: `${Math.round(slots.reduce((s, x) => s + x.occupancy, 0) / Math.max(slots.length, 1))}% avg`,
          slots
        },
        clinic_patient_demographics: {
          formatted: totalPatientVisits > 0 ? `${Math.round((recallVisits / Math.max(totalPatientVisits, 1)) * 100)}% Recall` : `${patients.length} Patients`,
          newPct: totalPatientVisits > 0 ? Math.round((newVisits / totalPatientVisits) * 100) : 35,
          recallPct: totalPatientVisits > 0 ? Math.round((recallVisits / totalPatientVisits) * 100) : 65,
          newCount: newVisits,
          recallCount: recallVisits,
          cohorts: [
            { cohort: 'Pediatric (<18 yrs)', pct: 14 },
            { cohort: 'Young Adults (18–35)', pct: 38 },
            { cohort: 'Adults (36–55)', pct: 31 },
            { cohort: 'Senior (55+ yrs)', pct: 17 }
          ]
        },
        clinic_high_value_patients: {
          formatted: `${treatmentPlans.length} Active Plans`,
          totalPipeline: `₹${treatmentPlans.reduce((s: number, t: any) => s + Number(t.totalEstimate || 0), 0).toLocaleString('en-IN')}`,
          patients: treatmentPlans.slice(0, 6).map((tp: any) => {
            const matchedInv = invoices.filter((inv: any) => inv.customerId === tp.customerId);
            const pendingDue = matchedInv.reduce((s: number, inv: any) => s + Number(inv.pendingDue || 0), 0);
            return {
              customerId: tp.customerId,
              name: tp.patientName,
              phone: tp.patientPhone,
              primaryDoctor: tp.doctorName,
              activePlan: (tp.items || []).map((i: any) => i.description).slice(0, 2).join(' + ') || 'Treatment Plan',
              totalBilled: Number(tp.totalEstimate || 0),
              pendingDue
            };
          })
        },
        clinic_doctor_split_payouts: {
          totalPayoutsDue,
          formatted: `₹ ${totalPayoutsDue.toLocaleString('en-IN')}`,
          doctors: doctorPayoutRows
        },
        clinic_hygiene_recalls: {
          dueCount: overduePatients.length,
          formatted: `${overduePatients.length} Due`,
          contactedToday: 0,
          confirmed: 0,
          items: overduePatients.slice(0, 4).map((p: any) => ({
            patient: p.name,
            procedure: '6-Month Preventive Scaling',
            status: 'Recall Due'
          }))
        },
        clinic_lab_cases_tracker: {
          pendingOrders: openLabs.length,
          formatted: `${openLabs.length} Orders`,
          expectedToday: expectedTodayLabs.length,
          delayed: openLabs.filter((l: any) => l.expectedDate && new Date(l.expectedDate) < todayStart).length,
          items: openLabs.slice(0, 4).map((l: any) => ({
            patient: l.patientName,
            procedure: `${l.itemType} (${l.labName})`,
            status: l.status === 'received_at_clinic' ? 'Arrived' : 'In Lab'
          }))
        },
        clinic_post_op_care: {
          formatted: `${postOpItems.length} Follow-Ups`,
          dueCount: postOpItems.length,
          respondedCount: 0,
          items: postOpItems
        },
        clinic_tpa_claims: {
          formatted: `₹ ${pendingClaimsAmount.toLocaleString('en-IN')}`,
          activeClaimsCount: pendingClaims.length,
          pendingAmount: pendingClaimsAmount,
          claims: pendingClaims.slice(0, 4).map((c: any) => ({
            patient: c.patientName,
            insurer: c.tpaName,
            status: c.status,
            amount: `₹${Number(c.claimAmount || 0).toLocaleString('en-IN')}`
          }))
        },
        clinic_inventory_expiry: {
          formatted: `${alertInventory.length} Alerts`,
          lowStockCount: alertInventory.filter((i: any) => Number(i.currentStock ?? 0) <= Number(i.minAlertThreshold ?? 5)).length,
          items: alertInventory.slice(0, 4).map((i: any) => ({
            name: i.name,
            status: Number(i.currentStock ?? 0) <= Number(i.minAlertThreshold ?? 5) ? `${i.currentStock} ${i.unit} left` : 'Near Expiry',
            inStock: i.currentStock
          }))
        },
        clinic_consent_forms: {
          formatted: `${pendingConsents.length} Pending`,
          pendingCount: pendingConsents.length,
          signedToday: signedTodayConsents.length,
          items: pendingConsents.slice(0, 4).map((f: any) => ({
            patient: f.patientName,
            form: f.title,
            status: 'Unsigned'
          }))
        },
        clinic_cross_branch_leaderboard: {
          branchCount: branchLeaderboard.length,
          formatted: `${branchLeaderboard.length} Branches`,
          branches: branchLeaderboard
        }
      }
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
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
      day: 'numeric',
      timeZone: 'Asia/Kolkata'
    });
    const apptTimeFormatted = new Date(scheduledTime).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata'
    });
    const chairLabel = (data.chairId || 'chair_1').replace('_', ' ').toUpperCase();

    // 1. Instant Automated WhatsApp Confirmation Message
    let whatsappConfirmation: { dispatchedLive: boolean; messageId?: string; wamid?: string } = {
      dispatchedLive: false
    };
    try {
      const tenantDoc = await Tenant.findById(tenantId);
      const clinicName = tenantDoc?.name || 'Dental Clinic';

      const confirmationContent = `Hello ${data.patientName}, your dental appointment with ${data.doctorName} (${chairLabel}) for ${data.reasonForVisit} is confirmed for ${apptDateFormatted} at ${apptTimeFormatted} at ${clinicName}. Please arrive 5 minutes early. Reply to this chat if you have any questions!`;

      const templateOptions = await resolveAppointmentConfirmationTemplate({
        tenantId: tenantId.toString(),
        customerName: data.patientName,
        serviceName: data.reasonForVisit,
        providerName: data.doctorName,
        dateTimeLabel: `${apptDateFormatted} at ${apptTimeFormatted}`,
        businessName: clinicName
      });

      whatsappConfirmation = await dispatchDentalWhatsApp({
        tenantId,
        customerId: customer._id.toString(),
        phone: data.patientPhone,
        patientName: data.patientName,
        text: confirmationContent,
        ...templateOptions,
        senderRole: 'agent'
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

    triggerWorkflowsForEvent(tenantId, 'appointment_booked', customer, {
      appointmentId: appointment._id.toString(),
      patientName: data.patientName,
      doctorName: data.doctorName,
      chairId: data.chairId,
      reasonForVisit: data.reasonForVisit,
      scheduledTime: scheduledTime.toISOString(),
      branchId: data.branchId
    }).catch(() => {});

    return res.status(201).json({ appointment, whatsappConfirmation });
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
    let whatsappDispatch: { dispatchedLive: boolean; messageId?: string; wamid?: string } = { dispatchedLive: false };
    let followUpAppointment: any = null;

    if ((status === 'confirmed' || status === 'booked') && prevStatus !== 'confirmed' && prevStatus !== 'booked') {
      try {
        const tenantDoc = await Tenant.findById(tenantId).select('name').lean();
        const clinicName = (tenantDoc as any)?.name || 'Dental Clinic';
        const apptDate = appointment.scheduledTime
          ? new Date(appointment.scheduledTime).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' })
          : 'today';
        const apptTime = appointment.scheduledTime
          ? new Date(appointment.scheduledTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
          : '';
        const templateOptions = await resolveAppointmentConfirmationTemplate({
          tenantId: tenantId.toString(),
          customerName: appointment.patientName,
          serviceName: appointment.reasonForVisit || 'Dental Consultation',
          providerName: appointment.doctorName,
          dateTimeLabel: `${apptDate} at ${apptTime}`,
          businessName: clinicName
        });
        whatsappDispatch = await dispatchDentalWhatsApp({
          tenantId,
          customerId: appointment.customerId,
          phone: appointment.patientPhone,
          patientName: appointment.patientName,
          text: customMessage || `Hello ${appointment.patientName}, your dental appointment with ${appointment.doctorName} on ${apptDate} at ${apptTime} at ${clinicName} is confirmed. Please arrive 5 minutes early. Reply here if you need directions.`,
          ...templateOptions
        });
      } catch (err) {
        console.warn('[DentalRouter] Warning sending booking confirmation:', err);
      }
    }

    // Cancel pending reminders if appointment is cancelled or completed
    if (status === 'cancelled' || status === 'completed') {
      try {
        const custObjId = safeObjectId(appointment.customerId);
        if (custObjId) {
          await ScheduledMessage.updateMany(
            { tenantId, customerId: custObjId, jobType: 'appointment_reminder', status: 'pending' },
            { $set: { status: 'cancelled' } }
          );
        }

        if (status === 'cancelled') {
          whatsappDispatch = await dispatchDentalWhatsApp({
            tenantId,
            customerId: appointment.customerId,
            phone: appointment.patientPhone,
            patientName: appointment.patientName,
            text: `Hello ${appointment.patientName}, your dental appointment with ${appointment.doctorName} has been cancelled. Please message us or call to reschedule whenever you're ready.`
          });
        }
      } catch (err) {
        console.warn('[DentalRouter] Warning handling cancellation cleanup:', err);
      }
    }

    // Trigger completion actions and adapter domain hooks if completed
    if (status === 'completed' && prevStatus !== 'completed') {
      const normalizedAction = (completionAction || 'complete_only') as BookingCompletionAction;

      // Schedule follow-up visit if requested
      if (normalizedAction === 'schedule_followup' && followUpBooking && followUpBooking.date) {
        try {
          const followUpTimeStr = followUpBooking.time || '11:00';
          const scheduledDateTime = new Date(`${followUpBooking.date}T${followUpTimeStr}:00`);
          followUpAppointment = await DentalAppointment.create({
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

          broadcastRealtimeEvent(tenantId, 'appointment:created', {
            appointment: followUpAppointment
          });
        } catch (fErr) {
          console.warn('[DentalRouter] Warning creating follow-up appointment:', fErr);
        }
      }

      if (normalizedAction !== 'complete_only') {
        try {
          const tenantDoc = await Tenant.findById(tenantId).select('name').lean();
          const clinicName = (tenantDoc as any)?.name || 'Dental Clinic';
          const followUpDateLabel = followUpBooking?.date
            ? new Date(`${followUpBooking.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
            : undefined;
          const autoCopy = buildCompletionWhatsAppCopy({
            vertical: 'dental',
            action: normalizedAction,
            customerName: appointment.patientName,
            businessName: clinicName,
            providerName: appointment.doctorName,
            followUpDateLabel,
            followUpTimeLabel: followUpBooking?.time,
            followUpSubject: followUpBooking?.reason || appointment.reasonForVisit
          });
          const textToSend = customMessage || autoCopy;
          if (textToSend) {
            whatsappDispatch = await dispatchDentalWhatsApp({
              tenantId,
              customerId: appointment.customerId,
              phone: appointment.patientPhone,
              patientName: appointment.patientName,
              text: textToSend
            });
          }
        } catch (err) {
          console.warn('[DentalRouter] Warning sending completion WhatsApp message:', err);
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

      // Auto-deduct linked procedure consumables from inventory (once per visit)
      if (!appointment.consumablesDeducted) {
        await deductConsumablesForProcedures(tenantId, appointment.branchId, [
          { name: appointment.reasonForVisit }
        ]);
        appointment.consumablesDeducted = true;
        await appointment.save();
      }

      // Trigger appointment_completed workflows
      if (safeObjectId(appointment.customerId)) {
        const cust = await Customer.findOne({ _id: appointment.customerId, tenantId });
        if (cust) {
          triggerWorkflowsForEvent(tenantId, 'appointment_completed', cust, {
            appointmentId: appointment._id.toString(),
            patientName: appointment.patientName,
            doctorName: appointment.doctorName,
            reasonForVisit: appointment.reasonForVisit,
            branchId: appointment.branchId
          }).catch(() => {});
        }
      }
    }

    if (status === 'no_show' && prevStatus !== 'no_show') {
      if (safeObjectId(appointment.customerId)) {
        const cust = await Customer.findOne({ _id: appointment.customerId, tenantId });
        if (cust) {
          triggerWorkflowsForEvent(tenantId, 'appointment_noshow', cust, {
            appointmentId: appointment._id.toString(),
            patientName: appointment.patientName,
            doctorName: appointment.doctorName,
            reasonForVisit: appointment.reasonForVisit,
            branchId: appointment.branchId
          }).catch(() => {});
        }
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

    return res.status(200).json({ appointment, followUpAppointment, whatsappDispatch });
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
          await dispatchDentalWhatsApp({
            tenantId,
            customerId: appointment.customerId,
            phone: appointment.patientPhone,
            patientName: appointment.patientName,
            text: `Hello ${appointment.patientName}, your dental appointment with ${doc} (${chair}) on ${apptDate} at ${apptTime} is confirmed. Please arrive 10 mins prior. Reply here if you need directions.`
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
          { tenantId, customerId: new mongoose.Types.ObjectId(appointment.customerId), jobType: 'appointment_reminder', status: 'pending' },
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
          { tenantId, customerId: { $in: customerIds }, jobType: 'appointment_reminder', status: 'pending' },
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
      installments,
      insuranceClaim,
      appointmentId,
      treatmentPlanId,
      treatmentPlanItemIds,
      notes
    } = req.body;

    if (!patientName || !patientPhone) {
      return res.status(400).json({ error: 'Patient name and phone are required' });
    }

    // Calculate totals with non-negative clamping
    let totalAmount = 0;
    for (const item of lineItems) {
      const qty = Math.max(1, Number(item.quantity || 1));
      item.quantity = qty;
      item.unitPrice = Math.max(0, Number(item.unitPrice || 0));
      item.discount = Math.max(0, Number(item.discount || 0));
      item.labCost = Math.max(0, Number(item.labCost || 0));
      item.netAmount = Math.max(0, item.unitPrice * qty - item.discount);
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

    // Auto-generate collision-safe sequential invoice number
    const invoiceNumber = await generateUniqueInvoiceNumber(tenantId);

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

    const sanitizedInstallments = Array.isArray(installments)
      ? installments.map((inst: any, idx: number) => ({
          title: String(inst.title || `Installment ${idx + 1}`).trim(),
          amount: Math.max(0, Number(inst.amount || 0)),
          dueDate: inst.dueDate ? new Date(inst.dueDate) : new Date(),
          status: ['pending', 'paid', 'overdue'].includes(inst.status) ? inst.status : 'pending',
          ...(inst.paidAt ? { paidAt: new Date(inst.paidAt) } : {}),
          ...(inst.transactionRef ? { transactionRef: String(inst.transactionRef) } : {})
        }))
      : [];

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
      installments: sanitizedInstallments,
      appointmentId: appointmentId || undefined,
      treatmentPlanId: treatmentPlanId || undefined,
      treatmentPlanItemIds: Array.isArray(treatmentPlanItemIds) ? treatmentPlanItemIds : undefined,
      insuranceClaim,
      notes
    });

    // Sync standalone DentalInsuranceClaim if invoice includes TPA insurance claim
    if (insuranceClaim && insuranceClaim.tpaName) {
      await DentalInsuranceClaim.create({
        tenantId,
        branchId,
        invoiceId: invoice._id.toString(),
        invoiceNumber: invoice.invoiceNumber,
        customerId: finalCustomerId,
        patientName,
        patientPhone,
        tpaName: insuranceClaim.tpaName,
        policyNumber: insuranceClaim.policyNumber,
        claimAmount: insuranceClaim.claimAmount,
        patientCoPay: insuranceClaim.patientCoPay || 0,
        status: insuranceClaim.status || 'submitted',
        claimReferenceNumber: insuranceClaim.claimReferenceNumber,
        settledAt: insuranceClaim.settledAt,
        notes: insuranceClaim.notes
      });
    }

    // Link appointment & prevent double consumable deduction
    let skipProcedureConsumables = false;
    if (appointmentId && safeObjectId(appointmentId)) {
      try {
        const appt = await DentalAppointment.findOne({ _id: appointmentId, tenantId });
        if (appt) {
          appt.invoiceId = invoice._id.toString();
          if (['checked_in', 'in_process', 'confirmed', 'booked', 'pending'].includes(appt.status)) {
            appt.status = 'completed';
            if (!appt.chairEndTime) appt.chairEndTime = new Date();
          }
          if (appt.consumablesDeducted) {
            skipProcedureConsumables = true;
          } else {
            appt.consumablesDeducted = true;
          }
          await appt.save();
          broadcastRealtimeEvent(tenantId, 'appointment:updated', { appointment: appt });
        }
      } catch (apptLinkErr) {
        console.warn('[DentalRouter] Appointment-to-invoice link warning:', apptLinkErr);
      }
    }

    // Auto-deduct procedure consumables from inventory (unless already deducted for linked visit)
    const clinicalProcedures = (lineItems || []).filter((li: any) => !li.inventoryItemId);
    if (!skipProcedureConsumables && clinicalProcedures.length > 0) {
      await deductConsumablesForProcedures(
        tenantId,
        branchId,
        clinicalProcedures.map((li: any) => ({ code: li.procedureCode, name: li.description }))
      );
    }

    // Direct stock deduction for retail/pharmacy items sold in POS
    const retailItems = (lineItems || []).filter((li: any) => li.inventoryItemId && safeObjectId(li.inventoryItemId));
    for (const ri of retailItems) {
      try {
        const saleQty = Math.max(1, Number(ri.quantity || 1));
        await DentalInventoryItem.findOneAndUpdate(
          { _id: ri.inventoryItemId, tenantId },
          [{ $set: { currentStock: { $max: [0, { $subtract: ['$currentStock', saleQty] }] } } }]
        );
      } catch (retailErr) {
        console.warn('[DentalRouter] Retail stock deduction warning:', retailErr);
      }
    }

    // Sync linked DentalTreatmentPlan phases as completed/billed
    if (treatmentPlanId && safeObjectId(treatmentPlanId)) {
      try {
        const plan = await DentalTreatmentPlan.findOne({ _id: treatmentPlanId, tenantId });
        if (plan) {
          const targetIds = Array.isArray(treatmentPlanItemIds)
            ? treatmentPlanItemIds.map((id: any) => String(id))
            : [];
          const billedCodes = new Set(
            (lineItems || []).map((li: any) => String(li.procedureCode || '').toLowerCase()).filter(Boolean)
          );
          const billedDescs = new Set(
            (lineItems || []).map((li: any) => String(li.description || '').toLowerCase()).filter(Boolean)
          );

          let touched = false;
          for (const item of plan.items) {
            const itemIdStr = item._id ? item._id.toString() : '';
            const isMatched =
              targetIds.length > 0
                ? targetIds.includes(itemIdStr)
                : (item.procedureCode && billedCodes.has(item.procedureCode.toLowerCase())) ||
                  (item.description && billedDescs.has(item.description.toLowerCase()));
            if (isMatched) {
              item.phaseStatus = 'completed';
              item.invoiceId = invoice._id.toString();
              touched = true;
            }
          }

          if (touched) {
            const allCompleted = plan.items.every(i => i.phaseStatus === 'completed');
            const anyStarted = plan.items.some(i => i.phaseStatus === 'completed' || i.phaseStatus === 'in_progress');
            if (allCompleted && plan.items.length > 0) {
              plan.status = 'completed';
            } else if (anyStarted) {
              plan.status = 'in_progress';
            }
            await plan.save();
          }
        }
      } catch (planLinkErr) {
        console.warn('[DentalRouter] TreatmentPlan-to-invoice link warning:', planLinkErr);
      }
    }

    if (discountTotal > 0) {
      await logDentalAuditEvent({
        req,
        tenantId,
        branchId,
        action: 'DISCOUNT_OVERRIDE',
        entityType: 'invoice',
        entityId: invoice._id.toString(),
        entityLabel: `${invoiceNumber} (${patientName})`,
        diff: { before: { discountTotal: 0 }, after: { discountTotal, grandTotal } }
      });
    }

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

    let pdfResult: { publicUrl: string; fileName: string } | null = null;
    try {
      pdfResult = await generateAndStorePdfDocument({
        tenantId: tenantId.toString(),
        businessName: clinicName,
        customerName: invoice.patientName,
        customerPhone: invoice.patientPhone,
        documentTitle: 'Dental Treatment Invoice',
        referenceNumber: invoice.invoiceNumber,
        date: new Date(invoice.date),
        items: (invoice.lineItems || []).map((item: any) => ({
          name: item.description || item.procedureCode || 'Dental Treatment',
          quantity: 1,
          total: item.netAmount || item.unitPrice || 0
        })),
        subtotal: invoice.totalAmount || invoice.grandTotal,
        grandTotal: invoice.grandTotal,
        notes: invoice.notes || `Status: ${invoice.status.toUpperCase()} | Paid: INR ${invoice.paidAmount}`
      });
    } catch (pdfErr: any) {
      console.warn('[DentalRouter] PDF invoice generation notice:', pdfErr.message);
    }

    const dispatchResult = await dispatchDentalWhatsApp({
      tenantId,
      customerId: customer._id.toString(),
      phone: invoice.patientPhone,
      patientName: invoice.patientName,
      text: invoiceContent,
      mediaUrl: pdfResult?.publicUrl,
      fileName: pdfResult?.fileName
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
        grandTotal: invoice.grandTotal,
        dispatchedLive: dispatchResult.dispatchedLive,
        pdfUrl: pdfResult?.publicUrl
      },
      target: {
        type: 'invoice',
        id: invoice._id.toString(),
        name: invoice.invoiceNumber
      }
    });

    return res.status(200).json({
      success: true,
      dispatchedLive: dispatchResult.dispatchedLive,
      messageId: dispatchResult.messageId || dispatchResult.wamid,
      pdfUrl: pdfResult?.publicUrl,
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
router.delete('/invoices/:id', requireDentalPermission('Approve Refunds'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const invoice = await DentalInvoice.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    await logDentalAuditEvent({
      req,
      tenantId,
      branchId: (invoice as any).branchId || 'all',
      action: 'REFUND_ISSUED',
      entityType: 'invoice',
      entityId: req.params.id,
      entityLabel: `${invoice.invoiceNumber} (${invoice.patientName})`,
      diff: { before: { grandTotal: invoice.grandTotal, paidAmount: invoice.paidAmount }, after: null }
    });

    return res.status(200).json({ success: true, message: 'Invoice deleted successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 9d. POST /api/dental/invoices/batch-delete
// Batch delete dental invoices
// ─────────────────────────────────────────────────────────────────────────────
router.post('/invoices/batch-delete', requireDentalPermission('Approve Refunds'), async (req: Request, res: Response) => {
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
// 9e. PUT /api/dental/invoices/:id/installments
// Configure or update EMI installment schedule on an invoice
// ─────────────────────────────────────────────────────────────────────────────
const InstallmentItemSchema = z.object({
  title: z.string().min(1),
  amount: z.number().positive(),
  dueDate: z.string().or(z.date()),
  status: z.enum(['pending', 'paid', 'overdue']).optional().default('pending')
});

router.put('/invoices/:id/installments', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const invoice = await DentalInvoice.findOne({ _id: req.params.id, tenantId });
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const parsed = z.array(InstallmentItemSchema).min(1).safeParse(req.body?.installments);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid installments array is required', details: parsed.error.issues });
    }

    const items = parsed.data;
    const totalSum = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const unpaidSum = items
      .filter(item => item.status !== 'paid')
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    if (totalSum > invoice.grandTotal + 0.01) {
      return res.status(400).json({ error: 'Sum of installments cannot exceed invoice grandTotal.' });
    }
    if (items.every(i => i.status !== 'paid') && unpaidSum > invoice.pendingDue + 0.01) {
      return res.status(400).json({ error: 'Sum of pending installments cannot exceed invoice pendingDue.' });
    }

    invoice.installments = items.map(item => ({
      title: item.title.trim(),
      amount: Number(item.amount),
      dueDate: new Date(item.dueDate),
      status: item.status
    }));
    await invoice.save();

    return res.status(200).json({ invoice });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 9f. POST /api/dental/invoices/:id/payment-link
// Generate Razorpay or Demo/UPI payment link for invoice or specific EMI installment
// ─────────────────────────────────────────────────────────────────────────────
router.post('/invoices/:id/payment-link', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const invoice = await DentalInvoice.findOne({ _id: req.params.id, tenantId });
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const { installmentIndex, amount, sendWhatsApp, upiVpa } = req.body || {};
    const hasInstallmentIdx = installmentIndex !== undefined && installmentIndex !== null && installmentIndex !== '';
    let targetInstallment: any = null;
    let parsedIdx: number | undefined;

    if (hasInstallmentIdx) {
      parsedIdx = Number(installmentIndex);
      if (!Number.isInteger(parsedIdx) || !invoice.installments?.[parsedIdx]) {
        return res.status(400).json({ error: 'Invalid installmentIndex for this invoice.' });
      }
      targetInstallment = invoice.installments[parsedIdx];
    }

    const payableAmount = amount !== undefined
      ? Number(amount)
      : targetInstallment
      ? Number(targetInstallment.amount)
      : Number(invoice.pendingDue > 0 ? invoice.pendingDue : invoice.grandTotal);

    if (!payableAmount || payableAmount <= 0) {
      return res.status(400).json({ error: 'Payable amount must be greater than 0.' });
    }

    const referenceId = targetInstallment
      ? `dental_inst_${invoice._id.toString()}_${parsedIdx}`
      : `dental_inv_${invoice._id.toString()}`;

    const tenant = await Tenant.findById(tenantId).lean();
    const rzpKeyId = tenant?.paymentGateways?.razorpay?.keyId || process.env.RAZORPAY_KEY_ID;
    const rzpKeySecret = decryptSecret(tenant?.paymentGateways?.razorpay?.keySecret) || process.env.RAZORPAY_KEY_SECRET;
    const publicAppUrl = process.env.PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000';

    let paymentLinkUrl = '';
    let paymentLinkId = '';
    let mode: 'razorpay' | 'demo' = 'demo';
    let upiUrl: string | undefined;

    if (rzpKeyId && rzpKeySecret) {
      const rzpRes = await createRazorpayPaymentLink({
        tenantId,
        customerId: invoice.customerId,
        amount: payableAmount,
        description: targetInstallment
          ? `${invoice.invoiceNumber} - ${targetInstallment.title}`
          : `Dental Invoice ${invoice.invoiceNumber}`,
        customerName: invoice.patientName,
        customerPhone: invoice.patientPhone,
        referenceId,
        notifyViaWhatsApp: false
      });
      paymentLinkUrl = rzpRes.shortUrl;
      paymentLinkId = rzpRes.paymentLinkId;
      mode = 'razorpay';
    } else {
      const vpa = (typeof upiVpa === 'string' && upiVpa.trim()) || tenant?.paymentGateways?.upiDirect?.vpa || 'clinic@upi';
      const payeeName = tenant?.paymentGateways?.upiDirect?.payeeName || tenant?.name || 'Dental Clinic';
      const upiRes = generateUPIPaymentLink({
        merchantVpa: vpa,
        merchantName: payeeName,
        amount: payableAmount,
        transactionRef: referenceId,
        note: `Invoice ${invoice.invoiceNumber}`
      });
      upiUrl = upiRes.intentUrl;
      paymentLinkUrl = appendPublicLinkToken(
        `${publicAppUrl}/pay/${invoice._id.toString()}?ref=${referenceId}${
          parsedIdx !== undefined ? `&installmentIndex=${parsedIdx}` : ''
        }`,
        { scope: 'dental_invoice', resourceId: invoice._id.toString(), tenantId: String(tenantId) }
      );
      paymentLinkId = `demo_${referenceId}`;
      mode = 'demo';
    }

    if (targetInstallment) {
      targetInstallment.paymentLinkId = paymentLinkId;
      targetInstallment.paymentLinkUrl = paymentLinkUrl;
    } else {
      invoice.paymentLinkId = paymentLinkId;
      invoice.paymentLinkUrl = paymentLinkUrl;
    }
    await invoice.save();

    if (sendWhatsApp !== false) {
      const itemLabel = targetInstallment
        ? `${targetInstallment.title} (Invoice ${invoice.invoiceNumber})`
        : `Invoice ${invoice.invoiceNumber}`;
      await dispatchDentalWhatsApp({
        tenantId,
        customerId: invoice.customerId,
        phone: invoice.patientPhone,
        patientName: invoice.patientName,
        text: `Hello ${invoice.patientName}, here is your payment link for *${itemLabel}*:\n\nAmount: ₹${payableAmount.toLocaleString('en-IN')}\nPayment Link: ${paymentLinkUrl}${
          upiUrl ? `\nUPI Intent: ${upiUrl}` : ''
        }\n\nThank you!`
      });
    }

    return res.status(200).json({
      paymentLinkUrl,
      paymentLinkId,
      referenceId,
      mode,
      ...(upiUrl ? { upiUrl } : {}),
      invoice
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 9g. POST /api/dental/invoices/:id/demo-capture
// Simulates / confirms instant settlement for an invoice or EMI installment
// ─────────────────────────────────────────────────────────────────────────────
router.post('/invoices/:id/demo-capture', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const invoice = await DentalInvoice.findOne({ _id: req.params.id, tenantId });
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    if (invoice.pendingDue <= 0) {
      return res.status(400).json({ error: 'Invoice is already settled in full.' });
    }

    const { installmentIndex, amount, mode, transactionRef } = req.body || {};
    const hasInstallmentIdx = installmentIndex !== undefined && installmentIndex !== null && installmentIndex !== '';
    let targetInstallment: any = null;
    if (hasInstallmentIdx) {
      const idx = Number(installmentIndex);
      if (!Number.isInteger(idx) || !invoice.installments?.[idx]) {
        return res.status(400).json({ error: 'Invalid installmentIndex.' });
      }
      targetInstallment = invoice.installments[idx];
      if (targetInstallment.status === 'paid') {
        return res.status(400).json({ error: 'Installment has already been paid.' });
      }
    }

    const requestedAmount = amount !== undefined
      ? Number(amount)
      : targetInstallment
      ? Number(targetInstallment.amount)
      : Number(invoice.pendingDue);
    const appliedAmount = Math.min(Math.max(0, requestedAmount), invoice.pendingDue);
    if (appliedAmount <= 0) {
      return res.status(400).json({ error: 'Capture amount must be greater than 0.' });
    }

    const txRef =
      (typeof transactionRef === 'string' && transactionRef.trim()) ||
      `DEMO-${Date.now().toString(36).toUpperCase()}`;
    const paymentMode = mode && ['upi', 'cash', 'card', 'insurance', 'emi'].includes(mode)
      ? mode
      : targetInstallment
      ? 'emi'
      : 'upi';

    invoice.payments.push({
      amount: appliedAmount,
      mode: paymentMode,
      transactionRef: txRef,
      paidAt: new Date()
    });
    recalculateInvoiceTotals(invoice);

    if (targetInstallment) {
      targetInstallment.status = 'paid';
      targetInstallment.paidAt = new Date();
      targetInstallment.transactionRef = txRef;
    }
    if (invoice.pendingDue === 0 && Array.isArray(invoice.installments)) {
      for (const inst of invoice.installments) {
        if (inst.status !== 'paid') {
          inst.status = 'paid';
          inst.paidAt = new Date();
          inst.transactionRef = txRef;
        }
      }
    }

    await invoice.save();

    const tenantDoc = await Tenant.findById(tenantId).lean();
    const clinicName = tenantDoc?.name || 'Dental Clinic';
    let pdfUrl: string | undefined;
    let fileName: string | undefined;

    try {
      const pdfRes = await generateAndStorePdfDocument({
        tenantId,
        businessName: clinicName,
        customerName: invoice.patientName,
        customerPhone: invoice.patientPhone,
        documentTitle: 'Dental Payment Receipt',
        referenceNumber: invoice.invoiceNumber,
        date: new Date(),
        items: (invoice.lineItems || []).map((li: any) => ({
          name: li.description || li.procedureCode || 'Dental Treatment',
          quantity: 1,
          total: li.netAmount || li.unitPrice || 0
        })),
        subtotal: invoice.totalAmount || invoice.grandTotal,
        grandTotal: invoice.grandTotal,
        notes: `Captured ${paymentMode.toUpperCase()} Ref: ${txRef} | Paid: INR ${invoice.paidAmount} | Balance: INR ${invoice.pendingDue}`
      });
      pdfUrl = pdfRes.publicUrl;
      fileName = pdfRes.fileName;
    } catch (pdfErr: any) {
      console.warn('[DentalRouter] Demo capture PDF notice:', pdfErr.message);
    }

    await dispatchDentalWhatsApp({
      tenantId,
      customerId: invoice.customerId,
      phone: invoice.patientPhone,
      patientName: invoice.patientName,
      text: `Hello ${invoice.patientName}, we have received your payment of ₹${appliedAmount.toLocaleString('en-IN')} (${paymentMode.toUpperCase()}) for Invoice ${invoice.invoiceNumber}. Reference: ${txRef}. Remaining due: ₹${invoice.pendingDue.toLocaleString('en-IN')}.`,
      mediaUrl: pdfUrl,
      fileName
    });

    return res.status(200).json({
      invoice,
      pdfUrl,
      message: `Payment of ₹${appliedAmount.toLocaleString('en-IN')} captured for ${invoice.invoiceNumber}.`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 10. STANDALONE INSURANCE CLAIMS CRUD (/api/dental/insurance-claims)
// Auto-syncs invoice-attached claims on initial read; preserves DentalInvoice on delete
// ─────────────────────────────────────────────────────────────────────────────
router.get('/insurance-claims', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    await syncLegacyInvoiceClaimsIfNeeded(tenantId);

    const filter: any = { tenantId, ...buildBranchFilter(req.query.branchId) };
    if (req.query.status && req.query.status !== 'all') {
      filter.status = req.query.status;
    }

    const rawClaims = await DentalInsuranceClaim.find(filter).sort({ createdAt: -1 }).lean();
    const invoiceIds = rawClaims.map((c: any) => c.invoiceId).filter(Boolean);
    const linkedInvoices = invoiceIds.length > 0
      ? await DentalInvoice.find({ _id: { $in: invoiceIds }, tenantId }).select('invoiceNumber grandTotal date').lean()
      : [];
    const invById = new Map<string, any>(linkedInvoices.map((inv: any) => [inv._id.toString(), inv]));

    const now = Date.now();
    const claims = rawClaims.map((c: any) => {
      const inv = c.invoiceId ? invById.get(String(c.invoiceId)) : null;
      const baseDate = inv?.date || c.createdAt || new Date();
      const daysAging = Math.floor((now - new Date(baseDate).getTime()) / (1000 * 60 * 60 * 24));
      return {
        _id: c._id,
        id: c._id.toString(),
        tenantId: c.tenantId,
        branchId: c.branchId,
        invoiceId: c.invoiceId,
        invoiceNumber: c.invoiceNumber || inv?.invoiceNumber,
        customerId: c.customerId,
        patientName: c.patientName,
        patientPhone: c.patientPhone,
        date: baseDate,
        grandTotal: inv?.grandTotal ?? c.claimAmount + (c.patientCoPay || 0),
        tpaName: c.tpaName,
        policyNumber: c.policyNumber,
        preAuthCode: c.preAuthCode,
        claimAmount: c.claimAmount,
        approvedAmount: c.approvedAmount,
        settledAmount: c.settledAmount,
        patientCoPay: c.patientCoPay || 0,
        rejectionReason: c.rejectionReason,
        status: c.status,
        claimReferenceNumber: c.claimReferenceNumber,
        settledAt: c.settledAt,
        notes: c.notes,
        daysAging,
        isOverdue: daysAging > 30 && c.status !== 'settled' && c.status !== 'rejected'
      };
    });

    return res.status(200).json({ claims });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

const CreateInsuranceClaimSchema = z.object({
  branchId: z.string().optional().default('branch_calicut'),
  invoiceId: z.string().optional(),
  invoiceNumber: z.string().optional(),
  customerId: z.string().optional(),
  patientName: z.string().min(2),
  patientPhone: z.string().min(6),
  tpaName: z.string().min(2),
  policyNumber: z.string().min(2),
  preAuthCode: z.string().optional(),
  claimAmount: z.number().min(0),
  approvedAmount: z.number().min(0).optional(),
  settledAmount: z.number().min(0).optional(),
  patientCoPay: z.number().min(0).optional().default(0),
  rejectionReason: z.string().optional(),
  status: z.enum(['submitted', 'pre_authorized', 'approved', 'settled', 'rejected']).optional().default('submitted'),
  claimReferenceNumber: z.string().optional(),
  notes: z.string().optional()
});

router.post('/insurance-claims', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = CreateInsuranceClaimSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const data = parse.data;
    let resolvedInvoiceNumber = data.invoiceNumber;
    let resolvedCustomerId = data.customerId;
    let resolvedBranchId = data.branchId;

    if (data.invoiceId && safeObjectId(data.invoiceId)) {
      const inv = await DentalInvoice.findOne({ _id: data.invoiceId, tenantId }).lean();
      if (inv) {
        resolvedInvoiceNumber = resolvedInvoiceNumber || inv.invoiceNumber;
        resolvedCustomerId = resolvedCustomerId || inv.customerId;
        resolvedBranchId = resolvedBranchId || inv.branchId;
      }
    }

    const claim = await DentalInsuranceClaim.create({
      ...data,
      tenantId,
      branchId: resolvedBranchId,
      invoiceNumber: resolvedInvoiceNumber,
      customerId: resolvedCustomerId,
      settledAt: data.status === 'settled' ? new Date() : undefined
    });
    syncedClaimTenants.add(tenantId);

    return res.status(201).json({ claim });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/insurance-claims/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = CreateInsuranceClaimSchema.partial().safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const id = req.params.id;
    const orQuery: any[] = [{ invoiceId: id }];
    if (safeObjectId(id)) orQuery.unshift({ _id: id });

    const claim = await DentalInsuranceClaim.findOneAndUpdate(
      { tenantId, $or: orQuery },
      { $set: parse.data },
      { new: true }
    );
    if (!claim) {
      return res.status(404).json({ error: 'Insurance claim not found' });
    }
    return res.status(200).json({ claim });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 11. PATCH /api/dental/insurance-claims/:id/status
// Update TPA claim status (accepts either claim _id or linked invoiceId)
// ─────────────────────────────────────────────────────────────────────────────
router.patch('/insurance-claims/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { status, claimReferenceNumber, approvedAmount, settledAmount, rejectionReason } = req.body;
    if (!['submitted', 'pre_authorized', 'approved', 'settled', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid insurance claim status' });
    }

    await syncLegacyInvoiceClaimsIfNeeded(tenantId);

    const paramId = req.params.id;
    const orQuery: any[] = [{ invoiceId: paramId }];
    if (safeObjectId(paramId)) orQuery.unshift({ _id: paramId });

    const claim = await DentalInsuranceClaim.findOne({ tenantId, $or: orQuery });
    const targetInvoiceId = claim?.invoiceId || (safeObjectId(paramId) ? paramId : undefined);
    const invoice = targetInvoiceId
      ? await DentalInvoice.findOne({ _id: targetInvoiceId, tenantId })
      : null;

    if (!claim && (!invoice || !invoice.insuranceClaim)) {
      return res.status(404).json({ error: 'Insurance claim or invoice not found' });
    }

    if (claim) {
      claim.status = status;
      if (claimReferenceNumber !== undefined) claim.claimReferenceNumber = claimReferenceNumber;
      if (approvedAmount !== undefined) claim.approvedAmount = Number(approvedAmount);
      if (settledAmount !== undefined) claim.settledAmount = Number(settledAmount);
      if (rejectionReason !== undefined) claim.rejectionReason = rejectionReason;
      if (status === 'settled') {
        claim.settledAt = new Date();
        if (claim.settledAmount === undefined) {
          claim.settledAmount = claim.approvedAmount ?? claim.claimAmount;
        }
      } else if (status === 'rejected') {
        claim.settledAt = undefined;
      }
      await claim.save();
    }

    if (invoice && invoice.insuranceClaim) {
      invoice.insuranceClaim.status = status;
      if (claimReferenceNumber) {
        invoice.insuranceClaim.claimReferenceNumber = claimReferenceNumber;
      }

      if (status === 'settled') {
        invoice.insuranceClaim.settledAt = new Date();
        const existingInsurancePayment = invoice.payments.find(p => p.mode === 'insurance');
        const settleAmt =
          settledAmount !== undefined
            ? Number(settledAmount)
            : claim?.settledAmount ?? claim?.approvedAmount ?? invoice.insuranceClaim.claimAmount;

        if (existingInsurancePayment) {
          if (claimReferenceNumber) {
            existingInsurancePayment.transactionRef = claimReferenceNumber;
          }
        } else {
          invoice.payments.push({
            amount: settleAmt,
            mode: 'insurance',
            transactionRef: claimReferenceNumber || 'TPA-SETTLED',
            paidAt: new Date()
          });
        }
        recalculateInvoiceTotals(invoice);
      } else if (status === 'rejected' && invoice.insuranceClaim.settledAt) {
        invoice.insuranceClaim.settledAt = undefined;
        invoice.payments = invoice.payments.filter(p => p.mode !== 'insurance');
        recalculateInvoiceTotals(invoice);
      }

      await invoice.save();
    }

    return res.status(200).json({ claim, ...(invoice ? { invoice } : {}) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 11b. DELETE /api/dental/insurance-claims/:id
// Deletes ONLY the standalone claim record; preserves the underlying DentalInvoice
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/insurance-claims/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    await syncLegacyInvoiceClaimsIfNeeded(tenantId);

    const id = req.params.id;
    const orQuery: any[] = [{ invoiceId: id }];
    if (safeObjectId(id)) orQuery.unshift({ _id: id });

    const deleted = await DentalInsuranceClaim.findOneAndDelete({ tenantId, $or: orQuery });
    if (!deleted) {
      return res.status(404).json({ error: 'Insurance claim not found' });
    }

    return res.status(200).json({
      success: true,
      deletedClaimId: deleted._id.toString(),
      preservedInvoiceId: deleted.invoiceId || null
    });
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
    const branchFilter = buildBranchFilter(req.query.branchId);

    // Scope patients strictly to Dental OS contacts so other OS verticals never bleed into EMR
    const andConditions: any[] = [
      { $or: [{ 'customFields.vertical': 'dental' }, { 'customFields.vertical': { $exists: false } }] }
    ];
    if (searchQuery) {
      andConditions.push({
        $or: [
          { name: { $regex: searchQuery, $options: 'i' } },
          { phone: { $regex: searchQuery, $options: 'i' } }
        ]
      });
    }
    const query: any = { tenantId, isDeleted: { $ne: true }, $and: andConditions };

    const customers = await Customer.find(query).limit(100);

    const patientsEMR = (
      await Promise.all(
        customers.map(async cust => {
          const custId = cust._id.toString();

          // 1. Visit Stats scoped to branch if selected
          const appointments = await DentalAppointment.find({
            tenantId,
            customerId: custId,
            ...branchFilter
          }).sort({ scheduledTime: -1 });

          // 2. Billing & Dues scoped to branch if selected
          const invoices = await DentalInvoice.find({
            tenantId,
            customerId: custId,
            ...branchFilter
          });

          const getCustomField = (key: string): any => {
            if (!cust.customFields) return undefined;
            if (cust.customFields instanceof Map || typeof (cust.customFields as any).get === 'function') {
              return (cust.customFields as Map<string, any>).get(key);
            }
            return (cust.customFields as any)[key];
          };

          const custBranchId = getCustomField('branchId');
          if (
            Object.keys(branchFilter).length > 0 &&
            appointments.length === 0 &&
            invoices.length === 0 &&
            custBranchId &&
            custBranchId !== branchFilter.branchId
          ) {
            return null;
          }

          const lastAppt = appointments[0];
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

          // 4. Medical Alerts purely from persisted Customer customFields + tags
          const custAlerts = String(getCustomField('medicalAlerts') || '');
          const custAge = getCustomField('age');
          const custGender = getCustomField('gender');

          const alertSet = new Set<string>(
            custAlerts
              .split(',')
              .map(s => s.trim())
              .filter(Boolean)
          );
          if (cust.tags?.includes('penicillin_allergy')) alertSet.add('Penicillin Allergy');
          if (cust.tags?.includes('diabetic')) alertSet.add('Diabetic');
          if (cust.tags?.includes('hypertension')) alertSet.add('Hypertension');
          if (cust.tags?.includes('latex_allergy')) alertSet.add('Latex Sensitive');

          return {
            _id: custId,
            customerId: custId,
            name: cust.name,
            phone: cust.phone,
            age: custAge ? parseInt(String(custAge), 10) : undefined,
            gender: custGender as any,
            medicalAlerts: Array.from(alertSet),
            lastVisitDate: lastAppt?.scheduledTime?.toISOString(),
            totalVisits: appointments.length,
            totalBilled,
            pendingDue,
            activeTreatmentsCount: toothRecords.filter(t => t.condition === 'rct_active').length,
            teethSummary: teethConditions.length > 0 ? teethConditions.join(', ') : ''
          };
        })
      )
    ).filter(Boolean);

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
      if (req.body.branchId) initialMap.set('branchId', req.body.branchId);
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
      customer.isDeleted = false;
      const combinedTags = Array.from(new Set([...(customer.tags || []), ...tagsToAdd]));
      customer.tags = combinedTags;
      if (!customer.leadStage) customer.leadStage = 'patient_registered';
      customer.chatStatus = 'open';
      customer.lastInteraction = new Date();

      if (!customer.customFields) {
        customer.customFields = new Map<string, any>();
      }
      if (req.body.branchId) customer.customFields.set('branchId', req.body.branchId);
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

    await logDentalAuditEvent({
      req,
      tenantId,
      branchId: (customer.customFields as any)?.get?.('branchId') || 'all',
      action: 'PATIENT_DELETED',
      entityType: 'patient',
      entityId: customerIdStr,
      entityLabel: `${customer.name} (${customer.phone})`,
      diff: { before: { name: customer.name, phone: customer.phone }, after: { isDeleted: true } }
    });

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
    const filter: any = { tenantId, ...buildBranchFilter(req.query.branchId) };
    if (customerId) filter.customerId = customerId;

    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 100));
    const prescriptions = await DentalPrescription.find(filter).sort({ date: -1 }).limit(limit);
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

    systemLogService.logInfo(
      'CLINICAL',
      'PRESCRIPTION_CREATED',
      `Issued Rx (${items.length} med${items.length === 1 ? '' : 's'}) for ${patientName} by ${doctorName}. Diagnosis: ${diagnosis}.`,
      {
        vertical: 'dental',
        tenantId,
        req,
        target: { type: 'prescription', id: prescription._id.toString(), name: patientName },
        details: { branchId, doctorName, itemsCount: items.length }
      }
    );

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
// 13d. POST /api/dental/prescriptions/:id/send-whatsapp
// Generate digital Rx PDF & dispatch on WhatsApp
// ─────────────────────────────────────────────────────────────────────────────
router.post('/prescriptions/:id/send-whatsapp', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rx = await DentalPrescription.findOne({ _id: req.params.id, tenantId });
    if (!rx) {
      return res.status(404).json({ error: 'Prescription not found' });
    }

    const tenantDoc = await Tenant.findById(tenantId);
    const clinicName = tenantDoc?.name || 'Dental Clinic';

    const medLines = (rx.items || [])
      .map((item: any, idx: number) => `${idx + 1}. ${item.medicineName} - ${item.dosage} (${item.duration})${item.instructions ? `\n   Note: ${item.instructions}` : ''}`)
      .join('\n');

    const content = `*${clinicName} - Digital Prescription (Rx)*\nPatient: ${rx.patientName}\nDoctor: ${rx.doctorName} (${rx.doctorRegNo})\nDiagnosis: ${rx.diagnosis}\n\n*Medications:*\n${medLines}\n\nPlease complete the prescribed course and contact us if symptoms persist.`;

    let pdfResult: { publicUrl: string; fileName: string } | null = null;
    try {
      pdfResult = await generateAndStorePdfDocument({
        tenantId: tenantId.toString(),
        businessName: clinicName,
        customerName: rx.patientName,
        customerPhone: rx.patientPhone,
        documentTitle: 'Digital Dental Prescription (Rx)',
        referenceNumber: `RX-${rx._id.toString().slice(-6).toUpperCase()}`,
        date: new Date(rx.date || Date.now()),
        items: (rx.items || []).map((item: any) => ({
          name: `${item.medicineName} (${item.dosage}, ${item.duration})`,
          quantity: 1,
          total: 0
        })),
        subtotal: 0,
        grandTotal: 0,
        notes: `Diagnosis: ${rx.diagnosis} | Prescribed by ${rx.doctorName} (${rx.doctorRegNo})`
      });
    } catch (pdfErr: any) {
      console.warn('[DentalRouter] Rx PDF notice:', pdfErr.message);
    }

    const dispatchResult = await dispatchDentalWhatsApp({
      tenantId,
      customerId: rx.customerId,
      phone: rx.patientPhone,
      patientName: rx.patientName,
      text: content,
      mediaUrl: pdfResult?.publicUrl,
      fileName: pdfResult?.fileName
    });

    systemLogService.logInfo(
      'CLINICAL',
      'PRESCRIPTION_WHATSAPP_SENT',
      `Dispatched digital Rx for ${rx.patientName} (${rx.doctorName}) via WhatsApp.`,
      {
        vertical: 'dental',
        tenantId,
        req,
        target: { type: 'prescription', id: rx._id.toString(), name: rx.patientName },
        details: { dispatchedLive: dispatchResult.dispatchedLive }
      }
    );

    return res.status(200).json({
      success: true,
      dispatchedLive: dispatchResult.dispatchedLive,
      messageId: dispatchResult.messageId || dispatchResult.wamid,
      pdfUrl: pdfResult?.publicUrl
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

    const branchFilter = buildBranchFilter(req.query.branchId);
    const anyExisting = await DentalLabOrder.countDocuments({ tenantId });

    // Fallback seed realistic Indian lab orders if tenant has none yet
    if (anyExisting === 0 && !(await isSmallSeedMode(tenantId, 'dental'))) {
      const seedBranchId = branchFilter.branchId || 'branch_calicut';
      const resolveCustomerIdForSeed = async (name: string, phone: string): Promise<string> => {
        let cust = await Customer.findOne({ tenantId, phone });
        if (!cust && safeObjectId(tenantId)) {
          cust = await Customer.create({
            tenantId: new mongoose.Types.ObjectId(tenantId),
            name,
            phone,
            tags: ['dental_patient'],
            chatStatus: 'open',
            leadStage: 'in_treatment',
            lastInteraction: new Date(),
            slaBreached: false,
            optOut: false,
            isDeleted: false
          });
        }
        return cust ? cust._id.toString() : new mongoose.Types.ObjectId().toString();
      };

      const [ajithId, rahulId, irfanId] = await Promise.all([
        resolveCustomerIdForSeed('Ajith Kumar P', '+919876543101'),
        resolveCustomerIdForSeed('Rahul Menon', '+919876543102'),
        resolveCustomerIdForSeed('Mohammed Irfan', '+919876543103')
      ]);

      const mockLabOrders = [
        {
          tenantId,
          branchId: seedBranchId,
          customerId: ajithId,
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
          branchId: seedBranchId,
          customerId: rahulId,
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
          branchId: seedBranchId,
          customerId: irfanId,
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
      await DentalLabOrder.insertMany(mockLabOrders);
    }

    const orders = await DentalLabOrder.find({ tenantId, ...branchFilter }).sort({ expectedDate: 1 });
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

    systemLogService.logInfo(
      'CLINICAL',
      'LAB_ORDER_CREATED',
      `Created lab order (${itemType}, Shade ${shade}) for ${patientName} at ${labName}.`,
      {
        vertical: 'dental',
        tenantId,
        req,
        target: { type: 'lab_order', id: labOrder._id.toString(), name: `${patientName} · ${itemType}` },
        details: { branchId, labName, cost }
      }
    );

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

    systemLogService.logInfo(
      'CLINICAL',
      'LAB_ORDER_STATUS_UPDATED',
      `Lab order (${order.itemType}) for ${order.patientName} marked as ${status.replace(/_/g, ' ')}.`,
      {
        vertical: 'dental',
        tenantId,
        req,
        target: { type: 'lab_order', id: order._id.toString(), name: order.patientName },
        details: { status, labName: order.labName }
      }
    );

    return res.status(200).json({ labOrder: order });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 14a-2. PUT /api/dental/lab-orders/:id
// Update dental lab order details
// ─────────────────────────────────────────────────────────────────────────────
router.put('/lab-orders/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = CreateLabOrderSchema.partial().extend({
      status: z.enum(['sent_to_lab', 'in_fabrication', 'received_at_clinic', 'cemented_fitted']).optional()
    }).safeParse(req.body);

    if (!parse.success) {
      return res.status(400).json({ error: 'Invalid lab order update payload', details: parse.error.issues });
    }

    const updatePayload: any = { ...parse.data };
    if (updatePayload.expectedDate) {
      updatePayload.expectedDate = new Date(updatePayload.expectedDate);
    }
    if (updatePayload.status === 'received_at_clinic') {
      updatePayload.receivedAt = new Date();
    }

    const order = await DentalLabOrder.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: updatePayload },
      { new: true }
    );
    if (!order) {
      return res.status(404).json({ error: 'Lab order not found' });
    }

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
// 15. VENDORS & DENTAL LAB PARTNERS CRUD (/api/dental/vendors)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/vendors', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const existingCount = await DentalLabVendor.countDocuments({ tenantId });
    if (existingCount === 0 && !(await isSmallSeedMode(tenantId, 'dental'))) {
      const seedVendors = [
        {
          tenantId,
          name: 'DentCare Dental Lab Pvt Ltd',
          category: 'dental_lab',
          contactPerson: 'K. S. Narayanan',
          phone: '+91 94471 22849',
          city: 'Kochi & All India',
          turnaroundDays: 3,
          specialties: ['Zirconia Crowns', 'E.max Veneers', 'Implant Prosthetics'],
          outstandingPayables: 14200,
          rating: 4.9
        },
        {
          tenantId,
          name: 'Laxmi Dental Exports',
          category: 'dental_lab',
          contactPerson: 'Rajesh Sharma',
          phone: '+91 98200 11928',
          city: 'Mumbai & Bangalore',
          turnaroundDays: 4,
          specialties: ['PFM Crowns', 'Cast Partial Dentures', 'CAD/CAM Bridges'],
          outstandingPayables: 8600,
          rating: 4.8
        },
        {
          tenantId,
          name: 'Illusion Aligners & CAD-CAM',
          category: 'dental_lab',
          contactPerson: 'Sameer Merchant',
          phone: '+91 91670 99482',
          city: 'Mumbai',
          turnaroundDays: 7,
          specialties: ['Clear Aligners', '3D Ortho Setup', 'Night Guards'],
          outstandingPayables: 24500,
          rating: 4.9
        },
        {
          tenantId,
          name: 'DentalKart Supplies & Materials',
          category: 'dental_materials',
          contactPerson: 'Operations Desk',
          phone: '+91 11 4084 4084',
          city: 'New Delhi',
          turnaroundDays: 2,
          specialties: ['Composites', 'Rotary Files', 'Disposables'],
          outstandingPayables: 5400,
          rating: 4.7
        },
        {
          tenantId,
          name: 'Bombay Dental Depot',
          category: 'dental_materials',
          contactPerson: 'Amitabh Joshi',
          phone: '+91 22 2208 4930',
          city: 'Mumbai',
          turnaroundDays: 3,
          specialties: ['Surgical Kits', 'Impression Materials', 'Anesthetics'],
          outstandingPayables: 0,
          rating: 4.6
        }
      ];
      await DentalLabVendor.insertMany(seedVendors);
    }

    const filter: any = { tenantId };
    if (req.query.category && req.query.category !== 'all') {
      filter.category = req.query.category;
    }

    const docs = await DentalLabVendor.find(filter).sort({ createdAt: 1 }).lean();
    const vendors = docs.map((v: any) => ({ ...v, id: v._id.toString() }));
    return res.status(200).json({ vendors });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

const VendorSchema = z.object({
  name: z.string().min(2),
  category: z.enum(['dental_lab', 'dental_materials', 'pharma', 'equipment']).optional().default('dental_lab'),
  contactPerson: z.string().optional(),
  phone: z.string().optional(),
  city: z.string().optional(),
  turnaroundDays: z.number().min(0).optional().default(3),
  specialties: z.array(z.string()).optional().default([]),
  outstandingPayables: z.number().min(0).optional().default(0),
  rating: z.number().min(0).max(5).optional().default(4.8)
});

router.post('/vendors', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = VendorSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const created = await DentalLabVendor.create({
      tenantId,
      ...parse.data
    });
    const vendor = { ...created.toObject(), id: created._id.toString() };
    return res.status(201).json({ vendor });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/vendors/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = VendorSchema.partial().safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const updated = await DentalLabVendor.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: parse.data },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ error: 'Vendor not found' });
    }
    const vendor = { ...updated.toObject(), id: updated._id.toString() };
    return res.status(200).json({ vendor });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/vendors/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const deleted = await DentalLabVendor.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) {
      return res.status(404).json({ error: 'Vendor not found' });
    }
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/vendors/:id/pay', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { amount, mode = 'bank_transfer', reference, notes, logExpense, branchId } = req.body || {};
    const payAmt = Number(amount);
    if (!payAmt || payAmt <= 0) {
      return res.status(400).json({ error: 'Payment amount must be greater than 0.' });
    }

    const vendorDoc = await DentalLabVendor.findOne({ _id: req.params.id, tenantId });
    if (!vendorDoc) {
      return res.status(404).json({ error: 'Vendor not found' });
    }

    vendorDoc.payments.push({
      amount: payAmt,
      mode,
      reference,
      paidAt: new Date(),
      notes
    });
    vendorDoc.outstandingPayables = Math.max(0, (vendorDoc.outstandingPayables || 0) - payAmt);
    await vendorDoc.save();

    let expense: any = null;
    if (logExpense) {
      expense = await DentalExpense.create({
        tenantId,
        branchId: branchId || 'branch_calicut',
        title: `Vendor Payment: ${vendorDoc.name}`,
        category: vendorDoc.category === 'dental_lab' ? 'lab_bills' : 'materials_stock',
        amount: payAmt,
        vendorName: vendorDoc.name,
        date: new Date(),
        paymentMode: ['upi', 'bank_transfer', 'cash', 'card'].includes(mode) ? mode : 'bank_transfer',
        invoiceRef: reference,
        notes: notes || `Settlement to ${vendorDoc.name}`
      });
    }

    const vendor = { ...vendorDoc.toObject(), id: vendorDoc._id.toString() };
    return res.status(200).json({ vendor, ...(expense ? { expense } : {}) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
async function ensureDefaultDentalBranches(tenantId: string) {
  let dbBranches = await DentalBranch.find({ tenantId, isActive: true }).sort({ isPrimary: -1, createdAt: 1 }).lean();
  if ((!dbBranches || dbBranches.length === 0) && !(await isSmallSeedMode(tenantId, 'dental'))) {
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
  return dbBranches;
}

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

    const dbBranches = await ensureDefaultDentalBranches(tenantId);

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
      legalEntityName: b.legalEntityName || '',
      gstin: b.gstin || '',
      pan: b.pan || '',
      clinicRegNumber: b.clinicRegNumber || '',
      stateLicenceNumber: b.stateLicenceNumber || '',
      taxState: b.taxState || '',
      upiVpa: b.upiVpa || '',
      isPrimary: Boolean(b.isPrimary),
      isActive: Boolean(b.isActive)
    }));

    const visibleBranches = isMultiBranch ? formatted : formatted.length > 0 ? [formatted[0]] : [];
    const canAddBranch = isMultiBranch && formatted.length < branchLimit;

    return res.status(200).json({
      isMultiBranch,
      planTier: isEnterprise ? 'ENTERPRISE' : isPro ? 'PRO' : 'STARTER',
      branchLimit,
      canAddBranch,
      branchesCount: formatted.length,
      currentBranch: formatted.find((b: any) => b.isPrimary) || formatted[0] || null,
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
  upiVpa: z.string().optional(),
  documents: z.array(z.object({
    name: z.string(),
    url: z.string(),
    type: z.string(),
    uploadedAt: z.string().optional().or(z.date().optional())
  })).optional(),
  isPrimary: z.boolean().default(false)
});

router.post('/branches', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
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
router.put('/branches/:id', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    await ensureDefaultDentalBranches(tenantId);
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

    systemLogService.logInfo(
      'CLINICAL',
      'BRANCH_UPDATED',
      `Updated branch settings for ${branch.name} (${branch.branchId}).`,
      {
        vertical: 'dental',
        tenantId,
        req,
        target: { type: 'branch', id: branch.branchId, name: branch.name },
        details: { branchId: branch.branchId, gstin: branch.gstin, upiVpa: (branch as any).upiVpa }
      }
    );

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
        legalEntityName: branch.legalEntityName || '',
        gstin: branch.gstin || '',
        pan: branch.pan || '',
        clinicRegNumber: branch.clinicRegNumber || '',
        stateLicenceNumber: branch.stateLicenceNumber || '',
        taxState: branch.taxState || '',
        upiVpa: (branch as any).upiVpa || '',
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
router.delete('/branches/:id', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    await ensureDefaultDentalBranches(tenantId);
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
async function ensureDefaultDentalStaff(tenantId: string) {
  let staffMembers = await DentalStaff.find({ tenantId }).sort({ createdAt: 1 }).lean();
  if ((!staffMembers || staffMembers.length === 0) && !(await isSmallSeedMode(tenantId, 'dental'))) {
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
  return staffMembers;
}

router.get('/staff', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const staffMembers = await ensureDefaultDentalStaff(tenantId);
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
  additionalPrivileges: z.array(z.string()).optional(),
  dutyStatus: z.enum(['online', 'inclinic', 'away', 'offline']).optional()
});

router.post('/staff', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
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
router.put('/staff/:id', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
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
// 17C-2. PATCH /api/dental/staff/:id/duty : Toggle doctor active duty status
// ─────────────────────────────────────────────────────────────────────────────
const StaffDutySchema = z.object({
  dutyStatus: z.enum(['online', 'inclinic', 'away', 'offline'])
});

router.patch('/staff/:id/duty', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = StaffDutySchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const orClauses: any[] = [{ staffId: req.params.id }];
    if (mongoose.isValidObjectId(req.params.id)) {
      orClauses.push({ _id: req.params.id });
    }

    const staff = await DentalStaff.findOne({
      tenantId,
      $or: orClauses
    });

    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found.' });
    }

    staff.dutyStatus = parse.data.dutyStatus;
    staff.lastActive = new Date();
    await staff.save();

    return res.status(200).json({ message: 'Duty status updated.', staff });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 17D. DELETE /api/dental/staff/:id : Remove / Deactivate Staff
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/staff/:id', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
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
router.post('/staff/invite', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { name, email, mobile, roleName, roleId, branchId, branchName, additionalPrivileges } = req.body;
    if (!name || !email) {
      return res.status(400).json({ error: 'Name and email are required for sending an invitation.' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const existingStaff = await DentalStaff.findOne({ tenantId, email: normalizedEmail });
    if (existingStaff && existingStaff.invitationStatus === 'Accepted' && existingStaff.accountStatus === 'Active') {
      return res.status(409).json({ error: 'An active staff member with this email already exists.' });
    }

    const inviteToken = `inv_${crypto.randomBytes(12).toString('hex')}`;
    const inviteExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const publicAppUrl = process.env.PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000';
    const inviteUrl = `${publicAppUrl}/accept-invite?token=${inviteToken}`;

    let staffDoc;
    if (existingStaff) {
      existingStaff.name = String(name).trim();
      if (mobile) existingStaff.mobile = String(mobile).trim();
      if (roleId) existingStaff.roleId = roleId;
      if (roleName) existingStaff.roleName = roleName;
      if (branchId) existingStaff.branchId = branchId;
      if (branchName) existingStaff.branchName = branchName;
      if (additionalPrivileges) existingStaff.additionalPrivileges = additionalPrivileges;
      existingStaff.accountStatus = 'Pending Invitation';
      existingStaff.invitationStatus = 'Pending';
      existingStaff.inviteToken = inviteToken;
      existingStaff.inviteExpiresAt = inviteExpiresAt;
      await existingStaff.save();
      staffDoc = existingStaff;
    } else {
      const staffCount = await DentalStaff.countDocuments({ tenantId });
      const staffId = `STF-${String(staffCount + 1).padStart(3, '0')}`;
      staffDoc = await DentalStaff.create({
        tenantId,
        staffId,
        name: String(name).trim(),
        email: normalizedEmail,
        mobile: mobile ? String(mobile).trim() : '',
        roleId: roleId || 'role_super_admin',
        roleName: roleName || 'Super Admin',
        branchId: branchId || 'all',
        branchName: branchName || 'All Branches',
        accountStatus: 'Pending Invitation',
        invitationStatus: 'Pending',
        inviteToken,
        inviteExpiresAt,
        accountAccess: true,
        additionalPrivileges: additionalPrivileges || []
      });
    }

    if (mobile && String(mobile).replace(/\D/g, '').length >= 8) {
      const tenantDoc = await Tenant.findById(tenantId).select('name').lean();
      const clinicName = tenantDoc?.name || 'Dental Clinic';
      try {
        await dispatchDentalWhatsApp({
          tenantId,
          phone: String(mobile).trim(),
          patientName: String(name).trim(),
          text: `Hello ${String(name).trim()}, you have been invited to join ${clinicName} as ${staffDoc.roleName} (${staffDoc.branchName}). Complete your onboarding here (valid 7 days):\n\n${inviteUrl}`
        });
      } catch (waErr: any) {
        console.warn('[DentalRouter] Staff invite WhatsApp dispatch warning:', waErr.message);
      }
    }

    return res.status(201).json({
      message: `Invitation generated successfully for ${name}. Verification link generated.`,
      inviteToken,
      inviteExpiresAt,
      inviteUrl,
      staff: staffDoc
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
    if ((!roles || roles.length === 0) && !(await isSmallSeedMode(tenantId, 'dental'))) {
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

router.post('/roles', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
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
router.put('/roles/:id', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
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
router.delete('/roles/:id', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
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
    if ((!services || services.length === 0) && !(await isSmallSeedMode(tenantId, 'dental'))) {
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

    const {
      name,
      category,
      code,
      description,
      durationMinutes,
      price,
      costPrice,
      commissionRate,
      consumablesUsed,
      isActive,
      isPopular
    } = req.body;
    if (!name || price === undefined || price === null) {
      return res.status(400).json({ error: 'Service name and price are required.' });
    }

    const sanitizedConsumables = Array.isArray(consumablesUsed)
      ? consumablesUsed
          .filter((c: any) => c?.inventoryItemId && Number(c?.quantityPerProcedure) > 0)
          .map((c: any) => ({
            inventoryItemId: String(c.inventoryItemId),
            itemName: String(c.itemName || 'Consumable').trim(),
            quantityPerProcedure: Number(c.quantityPerProcedure)
          }))
      : [];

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
      consumablesUsed: sanitizedConsumables,
      isActive: isActive !== false,
      isPopular: !!isPopular
    });

    return res.status(201).json({ success: true, service });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

const ServiceConsumableSchema = z.object({
  inventoryItemId: z.string().min(1),
  itemName: z.string().min(1),
  quantityPerProcedure: z.number().positive()
});

const UpdateServiceSchema = z.object({
  name: z.string().min(1).optional(),
  category: z.string().optional(),
  code: z.string().optional(),
  description: z.string().optional(),
  durationMinutes: z.number().min(5).max(480).optional(),
  price: z.number().min(0).optional(),
  costPrice: z.number().min(0).optional(),
  commissionRate: z.number().min(0).max(100).optional(),
  consumablesUsed: z.array(ServiceConsumableSchema).optional(),
  isActive: z.boolean().optional(),
  isPopular: z.boolean().optional()
});

router.put('/services/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = UpdateServiceSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const existingService = await DentalService.findOne({ _id: req.params.id, tenantId }).lean();
    const updated = await DentalService.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: parse.data },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Dental service not found.' });
    }

    if (existingService && parse.data.price !== undefined && Number((existingService as any).price) !== Number(parse.data.price)) {
      await logDentalAuditEvent({
        req,
        tenantId,
        action: 'PRICE_MODIFIED',
        entityType: 'service',
        entityId: updated._id.toString(),
        entityLabel: updated.name,
        diff: { before: { price: (existingService as any).price }, after: { price: updated.price } }
      });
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
    const branchFilter = buildBranchFilter(req.query.branchId);
    const totalCount = await DentalInventoryItem.countDocuments({ tenantId });

    if (totalCount === 0 && !(await isSmallSeedMode(tenantId, 'dental'))) {
      const seedBranch = branchId === 'all' ? 'branch_calicut' : branchId;
      const defaultInventory = [
        {
          tenantId,
          branchId: seedBranch,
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
          branchId: seedBranch,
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
          branchId: seedBranch,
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
          branchId: seedBranch,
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
          branchId: seedBranch,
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
          branchId: seedBranch,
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
          branchId: seedBranch,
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
          branchId: seedBranch,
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
    }

    const items = await DentalInventoryItem.find({ tenantId, ...branchFilter }).sort({ category: 1, name: 1 }).lean();

    return res.status(200).json({ success: true, items });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/inventory', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { name, category, sku, currentStock, minAlertThreshold, unit, costPerUnit, isSellable, sellingPrice, supplierName, batchNumber, expiryDate, location } = req.body;
    if (!name || currentStock === undefined || costPerUnit === undefined) {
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
      isSellable: Boolean(isSellable),
      sellingPrice: sellingPrice !== undefined && sellingPrice !== '' ? Math.max(0, Number(sellingPrice)) : undefined,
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

const UpdateInventorySchema = z.object({
  branchId: z.string().optional(),
  name: z.string().min(1).optional(),
  category: z.string().optional(),
  sku: z.string().optional(),
  currentStock: z.number().min(0).optional(),
  minAlertThreshold: z.number().min(0).optional(),
  unit: z.string().optional(),
  costPerUnit: z.number().min(0).optional(),
  isSellable: z.boolean().optional(),
  sellingPrice: z.number().min(0).optional(),
  supplierName: z.string().optional(),
  batchNumber: z.string().optional(),
  expiryDate: z.union([z.string(), z.date()]).optional(),
  location: z.string().optional(),
  stockChange: z.number().optional()
});

router.put('/inventory/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = UpdateInventorySchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const { stockChange, expiryDate, ...rest } = parse.data;
    const setPayload: any = { ...rest };
    if (expiryDate) setPayload.expiryDate = new Date(expiryDate);
    const updateQuery: any = {};
    if (Object.keys(setPayload).length > 0) updateQuery.$set = setPayload;
    if (typeof stockChange === 'number') {
      updateQuery.$inc = { currentStock: stockChange };
      updateQuery.$set = { ...(updateQuery.$set || {}), lastRestockedAt: new Date() };
    }

    const existingItem = await DentalInventoryItem.findOne({ _id: req.params.id, tenantId }).lean();
    const updated = await DentalInventoryItem.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      updateQuery,
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Inventory item not found.' });
    }

    if (existingItem && (typeof stockChange === 'number' || (parse.data.currentStock !== undefined && Number((existingItem as any).currentStock) !== Number(parse.data.currentStock)))) {
      await logDentalAuditEvent({
        req,
        tenantId,
        branchId: (updated as any).branchId || 'all',
        action: 'STOCK_ADJUSTMENT',
        entityType: 'inventory',
        entityId: updated._id.toString(),
        entityLabel: updated.name,
        diff: { before: { currentStock: (existingItem as any).currentStock }, after: { currentStock: updated.currentStock } }
      });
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

    const branchFilter = buildBranchFilter(req.query.branchId);
    const totalCount = await DentalExpense.countDocuments({ tenantId });
    if (totalCount === 0 && !(await isSmallSeedMode(tenantId, 'dental'))) {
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
    }

    const expenses = await DentalExpense.find({ tenantId, ...branchFilter }).sort({ date: -1 }).lean();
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

router.put('/expenses/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { title, category, amount, vendorName, date, paymentMode, invoiceRef, receiptUrl, isRecurring, notes, branchId } = req.body;
    const updates: Record<string, any> = {};
    if (title !== undefined) updates.title = String(title).trim();
    if (category !== undefined) updates.category = category;
    if (amount !== undefined) updates.amount = Math.max(0, Number(amount) || 0);
    if (vendorName !== undefined) updates.vendorName = vendorName ? String(vendorName).trim() : undefined;
    if (date !== undefined) updates.date = date ? new Date(date) : new Date();
    if (paymentMode !== undefined) updates.paymentMode = paymentMode;
    if (invoiceRef !== undefined) updates.invoiceRef = invoiceRef ? String(invoiceRef).trim() : undefined;
    if (receiptUrl !== undefined) updates.receiptUrl = receiptUrl ? String(receiptUrl).trim() : undefined;
    if (isRecurring !== undefined) updates.isRecurring = Boolean(isRecurring);
    if (notes !== undefined) updates.notes = notes ? String(notes).trim() : undefined;
    if (branchId !== undefined) updates.branchId = String(branchId);

    const updated = await DentalExpense.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: updates },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ error: 'Expense record not found.' });
    }

    return res.status(200).json({ success: true, expense: updated });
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

    const branchFilter = buildBranchFilter(req.query.branchId);
    const dateStr = (req.query.date as string) || new Date().toISOString().split('T')[0];
    const totalForDate = await DentalAttendance.countDocuments({ tenantId, date: dateStr });

    if (totalForDate === 0 && !(await isSmallSeedMode(tenantId, 'dental'))) {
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
    }

    const records = await DentalAttendance.find({ tenantId, date: dateStr, ...branchFilter }).lean();
    return res.status(200).json({ success: true, records, date: dateStr });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/attendance/clock', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { staffId, staffName, role, date, checkInTime, checkOutTime, status, notes, branchId } = req.body;
    if (!staffId || !date) {
      return res.status(400).json({ error: 'staffId and date are required.' });
    }

    const totalHours = computeHoursBetween(checkInTime, checkOutTime);
    const record = await DentalAttendance.findOneAndUpdate(
      { tenantId, staffId, date },
      {
        $set: {
          ...(branchId ? { branchId } : {}),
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
    const [yearNum, monthNum] = monthStr.split('-').map(Number);
    const monthStart = new Date(yearNum, (monthNum || 1) - 1, 1, 0, 0, 0);
    const monthEnd = new Date(yearNum, monthNum || 1, 0, 23, 59, 59);

    // Compute live procedure commissions per doctor from completed/paid DentalInvoices
    const [monthInvoices, servicesList] = await Promise.all([
      DentalInvoice.find({
        tenantId,
        date: { $gte: monthStart, $lte: monthEnd },
        status: { $in: ['paid', 'partial'] }
      }).lean(),
      DentalService.find({ tenantId }).lean()
    ]);

    const rateByCode = new Map<string, number>();
    for (const srv of servicesList) {
      if (srv.code) rateByCode.set(srv.code.toLowerCase(), srv.commissionRate || 15);
      if (srv.name) rateByCode.set(srv.name.toLowerCase(), srv.commissionRate || 15);
    }

    const commissionByDoctor: Record<string, number> = {};
    const commissionByDoctorName: Record<string, number> = {};
    for (const inv of monthInvoices) {
      const docKey = inv.doctorId || '';
      const docNameKey = (inv.doctorName || '').trim().toLowerCase();
      let invComm = 0;
      for (const li of inv.lineItems || []) {
        const rate =
          rateByCode.get((li.procedureCode || '').toLowerCase()) ||
          rateByCode.get((li.description || '').toLowerCase()) ||
          18;
        invComm += Math.round(((li.netAmount || 0) * rate) / 100);
      }
      if (docKey) commissionByDoctor[docKey] = (commissionByDoctor[docKey] || 0) + invComm;
      if (docNameKey) commissionByDoctorName[docNameKey] = (commissionByDoctorName[docNameKey] || 0) + invComm;
    }

    let records = await DentalPayroll.find({ tenantId, month: monthStr }).lean();

    if ((!records || records.length === 0) && !(await isSmallSeedMode(tenantId, 'dental'))) {
      await ensureDefaultDentalStaff(tenantId);
      const activeStaff = await DentalStaff.find({
        tenantId,
        accountStatus: { $ne: 'Deactivated' }
      }).lean();

      if (activeStaff.length > 0) {
        const staffPayrollSeed = activeStaff.map((s: any) => {
          const roleLabel = s.designation || s.roleName || 'Clinic Staff';
          const roleText = `${s.roleId || ''} ${s.roleName || ''} ${s.designation || ''}`.toLowerCase();
          const isDoctor = /doctor|dentist|surgeon|orthodontist|endodontist|prosthodontist|periodontist/.test(roleText);
          const defaultBase = isDoctor ? 55000 : /admin|manager/.test(roleText) ? 40000 : 22000;
          const comm =
            commissionByDoctor[s.staffId] ??
            commissionByDoctorName[(s.name || '').trim().toLowerCase()] ??
            0;
          return {
            tenantId,
            staffId: s.staffId,
            staffName: s.name,
            role: roleLabel,
            month: monthStr,
            baseSalary: defaultBase,
            procedureCommissions: comm,
            bonus: 0,
            deductions: 0,
            netPayout: defaultBase + comm,
            status: 'pending_approval',
            paymentMode: 'bank_transfer'
          };
        });
        await DentalPayroll.insertMany(staffPayrollSeed);
        records = await DentalPayroll.find({ tenantId, month: monthStr }).lean();
      } else {
        records = [];
      }
    } else {
      // Refresh non-paid records with up-to-date computed commissions for this month
      for (const rec of records) {
        const computedComm =
          commissionByDoctor[rec.staffId] ??
          commissionByDoctorName[String(rec.staffName || '').trim().toLowerCase()];
        if (rec.status !== 'paid' && computedComm !== undefined) {
          if (rec.procedureCommissions !== computedComm) {
            const nextNet = (rec.baseSalary || 0) + computedComm + (rec.bonus || 0) - (rec.deductions || 0);
            await DentalPayroll.updateOne(
              { _id: rec._id },
              { $set: { procedureCommissions: computedComm, netPayout: nextNet } }
            );
            rec.procedureCommissions = computedComm;
            rec.netPayout = nextNet;
          }
        }
      }
    }

    const branchQuery = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : '';
    if (branchQuery && branchQuery !== 'all') {
      const branchStaff = await DentalStaff.find({
        tenantId,
        branchId: { $in: [branchQuery, 'all'] }
      }).lean();
      if (branchStaff.length > 0) {
        const staffIds = new Set(branchStaff.map((s: any) => String(s.staffId)));
        const staffNames = new Set(branchStaff.map((s: any) => String(s.name || '').toLowerCase()));
        const branchMatched = records.filter(
          (r: any) =>
            staffIds.has(String(r.staffId)) ||
            staffNames.has(String(r.staffName || '').toLowerCase()) ||
            String(r.staffId || '').startsWith('doc_') ||
            String(r.staffId || '').startsWith('staff_')
        );
        if (branchMatched.length > 0) {
          records = branchMatched;
        }
      }
    }

    return res.status(200).json({ success: true, records, month: monthStr });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/payroll/:id', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await DentalPayroll.findOne({ _id: req.params.id, tenantId });
    if (!existing) {
      return res.status(404).json({ error: 'Payroll record not found.' });
    }
    if (existing.status === 'paid') {
      return res.status(400).json({ error: 'Paid payroll slips cannot be modified.' });
    }

    const baseSalary = req.body.baseSalary !== undefined ? Math.max(0, Number(req.body.baseSalary) || 0) : existing.baseSalary;
    const bonus = req.body.bonus !== undefined ? Math.max(0, Number(req.body.bonus) || 0) : existing.bonus;
    const deductions = req.body.deductions !== undefined ? Math.max(0, Number(req.body.deductions) || 0) : existing.deductions;
    const procedureCommissions =
      req.body.procedureCommissions !== undefined
        ? Math.max(0, Number(req.body.procedureCommissions) || 0)
        : existing.procedureCommissions;
    const netPayout = Math.max(0, baseSalary + procedureCommissions + bonus - deductions);

    existing.baseSalary = baseSalary;
    existing.bonus = bonus;
    existing.deductions = deductions;
    existing.procedureCommissions = procedureCommissions;
    existing.netPayout = netPayout;
    if (req.body.paymentMode) existing.paymentMode = req.body.paymentMode;
    if (req.body.notes !== undefined) existing.notes = String(req.body.notes || '').trim();
    if (req.body.status && ['draft', 'pending_approval'].includes(req.body.status)) {
      existing.status = req.body.status;
    }

    await existing.save();

    return res.status(200).json({ success: true, payroll: existing });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/payroll/:id/status', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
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

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'BILLING',
      vertical: 'dental',
      action: 'PAYROLL_STATUS_UPDATED',
      summary: `Payroll for ${updated.staffName} (${updated.month}) marked ${updated.status} (₹${Number(updated.netPayout || 0).toLocaleString('en-IN')}).`,
      tenantId,
      req,
      target: { type: 'payroll', id: updated._id.toString(), name: updated.staffName },
      details: { month: updated.month, netPayout: updated.netPayout, paymentMode: updated.paymentMode, transactionRef }
    });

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

    const rawBranch = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : '';
    const filter: any = { tenantId };
    if (rawBranch && rawBranch !== 'all') {
      filter.$or = [{ branchId: rawBranch }, { branchId: { $exists: false } }, { branchId: 'all' }];
    }

    const forms = await DentalConsentForm.find(filter).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ success: true, forms });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/forms', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { patientName, patientPhone, formType, title, doctorName, content, sendWhatsApp, branchId } = req.body;
    if (!patientName || !formType || !title) {
      return res.status(400).json({ error: 'Patient name, form type, and title are required.' });
    }

    const resolvedBranchId = branchId || 'branch_calicut';
    const form = await DentalConsentForm.create({
      tenantId,
      branchId: resolvedBranchId,
      patientName: patientName.trim(),
      patientPhone: patientPhone ? patientPhone.trim() : '+91 98765 43210',
      formType,
      title,
      doctorName: doctorName || 'Dr. Manoj',
      content: content || 'Clinical informed consent and agreement.',
      status: 'pending_signature',
      dispatchedViaWhatsApp: !!sendWhatsApp
    });

    if (sendWhatsApp && patientPhone) {
      const publicAppUrl = process.env.PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000';
      const signUrl = appendPublicLinkToken(`${publicAppUrl}/consent/${form._id.toString()}`, {
        scope: 'dental_form',
        resourceId: form._id.toString(),
        tenantId: String(tenantId)
      });
      await dispatchDentalWhatsApp({
        tenantId,
        phone: patientPhone.trim(),
        patientName: patientName.trim(),
        text: `Hello ${patientName.trim()}, please review and digitally sign your consent form "${title}" before your procedure with ${doctorName || 'Dr. Manoj'}:\n\n${signUrl}`
      });
    }

    systemLogService.logInfo(
      'CLINICAL',
      'CONSENT_FORM_CREATED',
      `Created digital consent form "${title}" for ${patientName.trim()}.`,
      {
        vertical: 'dental',
        tenantId,
        req,
        target: { type: 'consent_form', id: form._id.toString(), name: title },
        details: { branchId: resolvedBranchId, formType, dispatchedViaWhatsApp: !!sendWhatsApp }
      }
    );

    return res.status(201).json({ success: true, form });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/forms/:id/send-whatsapp', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const form = await DentalConsentForm.findOne({ _id: req.params.id, tenantId });
    if (!form) {
      return res.status(404).json({ error: 'Form not found.' });
    }
    if (!form.patientPhone) {
      return res.status(400).json({ error: 'Patient phone number is required to send WhatsApp link.' });
    }

    const publicAppUrl = process.env.PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000';
    const signUrl = appendPublicLinkToken(`${publicAppUrl}/consent/${form._id.toString()}`, {
      scope: 'dental_form',
      resourceId: form._id.toString(),
      tenantId: String(tenantId)
    });
    const tenantDoc = await Tenant.findById(tenantId).select('name').lean().catch(() => null);
    const clinicName = (tenantDoc as any)?.name || 'Dental Clinic';

    const dispatchRes = await dispatchDentalWhatsApp({
      tenantId,
      customerId: form.patientId,
      phone: form.patientPhone.trim(),
      patientName: form.patientName,
      text: `Hello ${form.patientName}, please review and digitally sign your consent form *"${form.title}"* for ${clinicName} (${form.doctorName}):\n\n${signUrl}`
    });

    form.dispatchedViaWhatsApp = true;
    await form.save();

    systemLogService.logInfo(
      'CLINICAL',
      'CONSENT_WHATSAPP_SENT',
      `Sent e-consent signing link "${form.title}" to ${form.patientName}.`,
      {
        vertical: 'dental',
        tenantId,
        req,
        target: { type: 'consent_form', id: form._id.toString(), name: form.patientName },
        details: { dispatchedLive: dispatchRes.dispatchedLive, signUrl }
      }
    );

    return res.status(200).json({
      success: true,
      form,
      signUrl,
      dispatchedLive: dispatchRes.dispatchedLive
    });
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

    systemLogService.logInfo(
      'CLINICAL',
      'CONSENT_FORM_SIGNED',
      `Chairside digital signature captured for "${updated.title}" (${updated.patientName}).`,
      {
        vertical: 'dental',
        tenantId,
        req,
        target: { type: 'consent_form', id: updated._id.toString(), name: updated.title },
        details: { branchId: (updated as any).branchId || 'branch_calicut', formType: updated.formType, source: 'chairside' }
      }
    );

    return res.status(200).json({ success: true, form: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/forms/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { patientName, patientPhone, formType, title, doctorName, content } = req.body;
    const updates: Record<string, any> = {};
    if (patientName !== undefined) updates.patientName = String(patientName).trim();
    if (patientPhone !== undefined) updates.patientPhone = String(patientPhone).trim();
    if (formType !== undefined) updates.formType = formType;
    if (title !== undefined) updates.title = String(title).trim();
    if (doctorName !== undefined) updates.doctorName = String(doctorName).trim();
    if (content !== undefined) updates.content = String(content).trim();

    const updated = await DentalConsentForm.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: updates },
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

router.delete('/forms/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const deleted = await DentalConsentForm.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) {
      return res.status(404).json({ error: 'Form not found.' });
    }

    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 13. POST /api/dental/seed-mock
// Seeds realistic complete week (Monday to Sunday) Dentobees-matching dataset
// ─────────────────────────────────────────────────────────────────────────────
router.post('/seed-mock', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rawSize = req.query.size ?? req.body?.size;
    const isReset = req.query.reset === 'true' || req.body?.reset === true;
    const hasExplicitSize = rawSize !== undefined && rawSize !== null && String(rawSize).trim() !== '';

    if (req.query.legacySeed !== 'true') {
      if (!isReset && !hasExplicitSize) {
        const count = await DentalAppointment.countDocuments({ tenantId });
        if (count > 0) {
          return res.status(200).json({ message: 'Dental data already exists', seeded: false, count });
        }
      }

      const size = normalizeDemoSize(rawSize, 'medium');
      const summary = await seedDentalDataset(tenantId, size, true);

      systemLogService.logInfo(
        'CLINICAL',
        'CLINICAL_MOCK_SEEDED',
        `Seeded ${size} Dental OS dataset (${summary.appointmentsCount} appointments, ${summary.invoicesCount} invoices, ${summary.patientsCount} patients).`,
        {
          tenantId,
          req,
          vertical: 'dental',
          details: { ...summary, isReset },
          target: { type: 'clinical_dataset', id: tenantId.toString() }
        }
      );

      return res.status(201).json({
        message: `Seeded Dental OS (${size}) mock dataset successfully`,
        seeded: true,
        ...summary
      });
    }

    // Legacy fallback path preserved when legacySeed=true
    if (isReset) {
      await DentalAppointment.deleteMany({ tenantId });
      await DentalInvoice.deleteMany({ tenantId });
      await DentalLabOrder.deleteMany({ tenantId });
      await DentalPrescription.deleteMany({ tenantId });
      await DentalToothRecord.deleteMany({ tenantId });
      await DentalInsuranceClaim.deleteMany({ tenantId });
      syncedClaimTenants.delete(tenantId);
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
      await DentalInsuranceClaim.deleteMany({ tenantId });
      syncedClaimTenants.delete(tenantId);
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
      const baseTags = ['dental_patient'];
      const customFieldEntries = new Map<string, any>([
        ['age', p.age],
        ['gender', p.gender]
      ]);
      if (p.name === 'Ajith Kumar P') {
        baseTags.push('penicillin_allergy', 'diabetic');
        customFieldEntries.set('medicalAlerts', 'Penicillin Allergy, Diabetic Type 2');
      } else if (p.name === 'Rahul Menon') {
        baseTags.push('latex_allergy');
        customFieldEntries.set('medicalAlerts', 'Latex Sensitive');
      }

      if (!cust) {
        cust = await Customer.create({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          name: p.name,
          phone: p.phone,
          tags: baseTags,
          chatStatus: 'open',
          leadStage: 'consultation_booked',
          lastInteraction: new Date(),
          slaBreached: false,
          optOut: false,
          isDeleted: false,
          customFields: customFieldEntries
        });
      } else if (baseTags.length > 1) {
        cust.tags = Array.from(new Set([...(cust.tags || []), ...baseTags]));
        if (!cust.customFields) cust.customFields = new Map<string, any>();
        for (const [k, v] of customFieldEntries.entries()) {
          cust.customFields.set(k, v);
        }
        await cust.save();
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
            medicineName: 'Clindamycin 300mg (Dalacin C - Safe for Penicillin Allergy)',
            genericComposition: 'Clindamycin Hydrochloride 300mg',
            dosage: '1-0-1 (After Meals)',
            duration: '5 Days',
            instructions: 'Alternative non-penicillin antibiotic safe for Penicillin allergy. Take with full glass of water.'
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

// ─────────────────────────────────────────────────────────────────────────────
// 25. TIER 1 — TREATMENT PLANS & COST ESTIMATES (/api/dental/treatment-plans)
// ─────────────────────────────────────────────────────────────────────────────
const TreatmentPlanItemSchema = z.object({
  toothNumber: z.number().optional(),
  surfaces: z.array(z.string()).optional(),
  serviceId: z.string().optional(),
  procedureCode: z.string().optional(),
  description: z.string().min(1),
  unitPrice: z.number().min(0),
  discount: z.number().min(0).optional().default(0),
  phaseStatus: z.enum(['proposed', 'approved', 'in_progress', 'completed']).optional().default('proposed')
});

const TreatmentPlanSchema = z.object({
  branchId: z.string().optional().default('branch_calicut'),
  customerId: z.string().optional(),
  patientName: z.string().min(2),
  patientPhone: z.string().min(6),
  doctorId: z.string().optional().default('doc_manoj'),
  doctorName: z.string().optional().default('Dr. Manoj'),
  items: z.array(TreatmentPlanItemSchema).min(1),
  status: z.enum(['proposed', 'approved', 'in_progress', 'completed']).optional(),
  notes: z.string().optional()
});

router.get('/treatment-plans', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const filter: any = { tenantId, ...buildBranchFilter(req.query.branchId) };
    if (req.query.customerId) filter.customerId = String(req.query.customerId);

    const plans = await DentalTreatmentPlan.find(filter).sort({ createdAt: -1 });
    for (const plan of plans) {
      const prevTotal = plan.totalEstimate;
      recomputeTreatmentPlanState(plan, plan.status);
      if (plan.totalEstimate !== prevTotal) {
        await plan.save();
      }
    }

    return res.status(200).json({ plans });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/treatment-plans', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = TreatmentPlanSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const data = parse.data;
    let resolvedCustomerId = data.customerId;
    if (!resolvedCustomerId) {
      let cust = await Customer.findOne({ tenantId, phone: data.patientPhone.trim() });
      if (!cust && safeObjectId(tenantId)) {
        cust = await Customer.create({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          name: data.patientName.trim(),
          phone: data.patientPhone.trim(),
          tags: ['dental_patient'],
          chatStatus: 'open',
          leadStage: 'in_treatment',
          lastInteraction: new Date(),
          slaBreached: false,
          optOut: false,
          isDeleted: false
        });
      }
      resolvedCustomerId = cust ? cust._id.toString() : new mongoose.Types.ObjectId().toString();
    }

    const plan = new DentalTreatmentPlan({
      tenantId,
      branchId: data.branchId,
      customerId: resolvedCustomerId,
      patientName: data.patientName.trim(),
      patientPhone: data.patientPhone.trim(),
      doctorId: data.doctorId,
      doctorName: data.doctorName,
      items: data.items,
      status: data.status || 'proposed',
      totalEstimate: 0,
      notes: data.notes
    });
    recomputeTreatmentPlanState(plan, data.status);
    await plan.save();

    systemLogService.logInfo(
      'CLINICAL',
      'TREATMENT_PLAN_CREATED',
      `Created treatment plan (${data.items.length} phase${data.items.length === 1 ? '' : 's'}, ₹${plan.totalEstimate.toLocaleString('en-IN')}) for ${data.patientName.trim()}.`,
      {
        vertical: 'dental',
        tenantId,
        req,
        target: { type: 'treatment_plan', id: plan._id.toString(), name: data.patientName.trim() },
        details: { branchId: data.branchId, totalEstimate: plan.totalEstimate }
      }
    );

    return res.status(201).json({ plan });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/treatment-plans/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = TreatmentPlanSchema.partial().safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const plan = await DentalTreatmentPlan.findOne({ _id: req.params.id, tenantId });
    if (!plan) {
      return res.status(404).json({ error: 'Treatment plan not found' });
    }

    const data = parse.data;
    if (data.branchId !== undefined) plan.branchId = data.branchId;
    if (data.customerId !== undefined) plan.customerId = data.customerId;
    if (data.patientName !== undefined) plan.patientName = data.patientName;
    if (data.patientPhone !== undefined) plan.patientPhone = data.patientPhone;
    if (data.doctorId !== undefined) plan.doctorId = data.doctorId;
    if (data.doctorName !== undefined) plan.doctorName = data.doctorName;
    if (data.items !== undefined) plan.items = data.items as any;
    if (data.notes !== undefined) plan.notes = data.notes;

    recomputeTreatmentPlanState(plan, data.status);
    await plan.save();

    return res.status(200).json({ plan });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/treatment-plans/:id/phase', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { itemIndex, itemId, phaseStatus } = req.body || {};
    if (!['proposed', 'approved', 'in_progress', 'completed'].includes(phaseStatus)) {
      return res.status(400).json({ error: 'Invalid phaseStatus' });
    }

    const plan = await DentalTreatmentPlan.findOne({ _id: req.params.id, tenantId });
    if (!plan) {
      return res.status(404).json({ error: 'Treatment plan not found' });
    }

    let updatedSpecificItem = false;
    if (itemId) {
      const target = plan.items.find((i: any) => i._id?.toString() === String(itemId));
      if (!target) return res.status(404).json({ error: 'Treatment plan item not found' });
      target.phaseStatus = phaseStatus;
      updatedSpecificItem = true;
    } else if (typeof itemIndex === 'number') {
      if (!plan.items[itemIndex]) return res.status(404).json({ error: 'Treatment plan item index out of range' });
      plan.items[itemIndex].phaseStatus = phaseStatus;
      updatedSpecificItem = true;
    }

    if (updatedSpecificItem) {
      recomputeTreatmentPlanState(plan);
    } else {
      for (const item of plan.items) {
        item.phaseStatus = phaseStatus;
      }
      recomputeTreatmentPlanState(plan, phaseStatus);
    }

    await plan.save();
    return res.status(200).json({ plan });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/treatment-plans/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const deleted = await DentalTreatmentPlan.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) {
      return res.status(404).json({ error: 'Treatment plan not found' });
    }
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/treatment-plans/:id/send-estimate', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const plan = await DentalTreatmentPlan.findOne({ _id: req.params.id, tenantId });
    if (!plan) {
      return res.status(404).json({ error: 'Treatment plan not found' });
    }

    recomputeTreatmentPlanState(plan, plan.status);
    const tenantDoc = await Tenant.findById(tenantId).lean();
    const clinicName = tenantDoc?.name || 'Dental Clinic';

    const pdfRes = await generateAndStorePdfDocument({
      tenantId,
      businessName: clinicName,
      customerName: plan.patientName,
      customerPhone: plan.patientPhone,
      documentTitle: 'Dental Treatment Plan & Cost Estimate',
      referenceNumber: `TP-${plan._id.toString().slice(-6).toUpperCase()}`,
      date: new Date(),
      items: (plan.items || []).map((i: any) => ({
        name: `${i.description}${i.toothNumber ? ` (#${i.toothNumber})` : ''}`,
        quantity: 1,
        total: Math.max(0, (i.unitPrice || 0) - (i.discount || 0))
      })),
      subtotal: plan.totalEstimate,
      grandTotal: plan.totalEstimate,
      notes: plan.notes || `Prepared by ${plan.doctorName}`
    });

    const summaryLines = (plan.items || [])
      .map((i: any) => `• ${i.description}${i.toothNumber ? ` (#${i.toothNumber})` : ''}: ₹${Math.max(0, (i.unitPrice || 0) - (i.discount || 0)).toLocaleString('en-IN')}`)
      .join('\n');

    const dispatchRes = await dispatchDentalWhatsApp({
      tenantId,
      customerId: plan.customerId,
      phone: plan.patientPhone,
      patientName: plan.patientName,
      text: `Hello ${plan.patientName}, here is your personalized dental treatment plan & estimate from ${clinicName} (${plan.doctorName}):\n\n${summaryLines}\n\n*Total Estimate:* ₹${plan.totalEstimate.toLocaleString('en-IN')}\n\nPlease review the attached PDF estimate and reply if you would like to approve and schedule your next phase.`,
      mediaUrl: pdfRes.publicUrl,
      fileName: pdfRes.fileName
    });

    return res.status(200).json({
      success: true,
      pdfUrl: pdfRes.publicUrl,
      dispatchedLive: dispatchRes.dispatchedLive
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/treatment-plans/:id/convert-invoice', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const plan = await DentalTreatmentPlan.findOne({ _id: req.params.id, tenantId });
    if (!plan) {
      return res.status(404).json({ error: 'Treatment plan not found' });
    }

    const { branchId, itemIndexes } = req.body || {};
    const selectedIndices: number[] = Array.isArray(itemIndexes) && itemIndexes.length > 0
      ? itemIndexes.map(Number).filter((idx: number) => Number.isInteger(idx) && Boolean(plan.items[idx]))
      : plan.items.map((_, idx) => idx);

    if (selectedIndices.length === 0) {
      return res.status(400).json({ error: 'No valid treatment plan items selected to invoice.' });
    }

    const lineItems = selectedIndices.map(idx => {
      const item = plan.items[idx];
      const unitPrice = Math.max(0, Number(item.unitPrice || 0));
      const discount = Math.max(0, Number(item.discount || 0));
      const netAmount = Math.max(0, unitPrice - discount);
      return {
        procedureCode: item.procedureCode || 'TREATMENT',
        description: item.description,
        toothNumbers: item.toothNumber ? [item.toothNumber] : [],
        unitPrice,
        discount,
        labCost: 0,
        netAmount
      };
    });

    const totalAmount = lineItems.reduce((sum, li) => sum + li.netAmount, 0);
    const invoiceNumber = await generateUniqueInvoiceNumber(tenantId);
    const targetBranchId = branchId || plan.branchId || 'branch_calicut';

    const invoice = await DentalInvoice.create({
      tenantId,
      branchId: targetBranchId,
      invoiceNumber,
      customerId: plan.customerId,
      patientName: plan.patientName,
      patientPhone: plan.patientPhone,
      doctorId: plan.doctorId || 'doc_manoj',
      doctorName: plan.doctorName || 'Dr. Manoj',
      date: new Date(),
      lineItems,
      totalAmount,
      discountTotal: 0,
      grandTotal: totalAmount,
      payments: [],
      paidAmount: 0,
      pendingDue: totalAmount,
      status: totalAmount === 0 ? 'paid' : 'pending',
      notes: `Converted from Treatment Plan ${plan._id.toString()}`
    });

    for (const idx of selectedIndices) {
      if (plan.items[idx].phaseStatus === 'proposed' || plan.items[idx].phaseStatus === 'approved') {
        plan.items[idx].phaseStatus = 'in_progress';
      }
    }
    recomputeTreatmentPlanState(plan);
    await plan.save();

    await deductConsumablesForProcedures(
      tenantId,
      targetBranchId,
      lineItems.map(li => ({ code: li.procedureCode, name: li.description }))
    );

    systemLogService.logInfo(
      'BILLING',
      'TREATMENT_PLAN_INVOICED',
      `Converted treatment plan for ${plan.patientName} into Invoice ${invoiceNumber} (₹${totalAmount.toLocaleString('en-IN')}).`,
      {
        vertical: 'dental',
        tenantId,
        req,
        target: { type: 'invoice', id: invoice._id.toString(), name: invoiceNumber },
        details: { planId: plan._id.toString(), branchId: targetBranchId, grandTotal: totalAmount }
      }
    );

    return res.status(201).json({ invoice, plan });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 26. TIER 1 — CLINICAL IMAGING & X-RAY VAULT (/api/dental/imaging)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/imaging', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const filter: any = { tenantId, ...buildBranchFilter(req.query.branchId) };
    if (req.query.customerId) filter.customerId = String(req.query.customerId);
    if (req.query.category && req.query.category !== 'all') filter.category = String(req.query.category);
    if (req.query.toothNumber) {
      const tooth = Number(req.query.toothNumber);
      if (!Number.isNaN(tooth)) filter.toothNumbers = tooth;
    }

    const media = await DentalClinicalMedia.find(filter).sort({ capturedAt: -1, createdAt: -1 }).lean();
    return res.status(200).json({ media });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/imaging', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      branchId = 'branch_calicut',
      customerId,
      patientName,
      toothNumbers,
      toothNumber,
      category = 'iopa',
      caption,
      base64Data,
      fileName,
      mimeType,
      url
    } = req.body || {};

    let finalUrl = typeof url === 'string' ? url.trim() : '';
    let resolvedMime = typeof mimeType === 'string' && mimeType.trim() ? mimeType.trim() : 'image/jpeg';

    if (req.file?.buffer) {
      resolvedMime = req.file.mimetype || resolvedMime;
      const uploadName = req.file.originalname || fileName || `xray_${Date.now()}.jpg`;
      finalUrl = await uploadDirectBufferToR2(tenantId, uploadName, req.file.buffer, resolvedMime);
    } else if (typeof base64Data === 'string' && base64Data.trim()) {
      let cleanBase64 = base64Data.trim();
      const dataUrlMatch = cleanBase64.match(/^data:([^;]+);base64,(.*)$/s);
      if (dataUrlMatch) {
        resolvedMime = dataUrlMatch[1] || resolvedMime;
        cleanBase64 = dataUrlMatch[2];
      }
      const buf = Buffer.from(cleanBase64, 'base64');
      if (buf.length === 0) {
        return res.status(400).json({ error: 'Invalid base64Data payload.' });
      }
      const ext = resolvedMime.includes('png') ? 'png' : resolvedMime.includes('pdf') ? 'pdf' : 'jpg';
      const uploadName = fileName || `xray_${Date.now()}.${ext}`;
      finalUrl = await uploadDirectBufferToR2(tenantId, uploadName, buf, resolvedMime);
    }

    if (!finalUrl) {
      return res.status(400).json({ error: 'Provide a multipart file, base64Data, or url.' });
    }

    let resolvedPatientName = typeof patientName === 'string' ? patientName.trim() : '';
    if (!resolvedPatientName && customerId && safeObjectId(customerId)) {
      const cust = await Customer.findOne({ _id: customerId, tenantId }).select('name').lean();
      if (cust?.name) resolvedPatientName = cust.name;
    }
    if (!resolvedPatientName) resolvedPatientName = 'Patient';

    const resolvedCustomerId = customerId ? String(customerId) : new mongoose.Types.ObjectId().toString();
    const parsedTeeth = extractFdiToothNumbers(toothNumbers ?? toothNumber, caption);
    const validCategories = ['iopa', 'opg', 'cbct', 'intraoral', 'document'];
    const resolvedCategory = validCategories.includes(String(category)) ? category : 'iopa';

    const mediaDoc = await DentalClinicalMedia.create({
      tenantId,
      branchId: branchId || 'branch_calicut',
      customerId: resolvedCustomerId,
      patientName: resolvedPatientName,
      toothNumbers: parsedTeeth,
      category: resolvedCategory,
      url: finalUrl,
      mimeType: resolvedMime,
      caption: caption ? String(caption).trim() : '',
      source: 'upload',
      capturedAt: new Date()
    });

    return res.status(201).json({ media: mediaDoc });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/imaging/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const deleted = await DentalClinicalMedia.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) {
      return res.status(404).json({ error: 'Media record not found' });
    }
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 27. TIER 2 — CLINIC SWEEPS & 6-MONTH RECALLS (/api/dental/sweeps/run, /recalls)
// ─────────────────────────────────────────────────────────────────────────────
router.post('/sweeps/run', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const summary = await runDentalClinicSweeps(tenantId);
    return res.status(200).json({ success: true, summary });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/recalls', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const daysThreshold = Math.max(30, Number(req.query.days || 180));
    const cutoffDate = new Date(Date.now() - daysThreshold * 24 * 60 * 60 * 1000);
    const recentRecallWindow = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    const branchFilter = buildBranchFilter(req.query.branchId);

    const completedAppts = await DentalAppointment.find({
      tenantId,
      ...branchFilter,
      status: 'completed'
    })
      .sort({ scheduledTime: -1 })
      .lean();

    const latestByCustomer = new Map<string, any>();
    for (const appt of completedAppts) {
      if (!appt.customerId) continue;
      if (!latestByCustomer.has(appt.customerId)) {
        latestByCustomer.set(appt.customerId, appt);
      }
    }

    const futureOrRecent = await DentalAppointment.find({
      tenantId,
      status: { $nin: ['cancelled', 'no_show'] },
      scheduledTime: { $gt: cutoffDate }
    })
      .select('customerId')
      .lean();
    const activeCustomers = new Set(futureOrRecent.map((a: any) => String(a.customerId)));

    const tenantObjId = safeObjectId(tenantId);
    const recentRecalls = tenantObjId
      ? await ScheduledMessage.find({
          tenantId: tenantObjId,
          'payload.templateName': 'six_month_recall',
          createdAt: { $gte: recentRecallWindow },
          status: { $in: ['pending', 'processing', 'sent'] }
        })
          .select('customerId')
          .lean()
      : [];
    const messagedSet = new Set(recentRecalls.map((r: any) => String(r.customerId)));

    const recalls: any[] = [];
    for (const [custId, lastAppt] of latestByCustomer.entries()) {
      if (activeCustomers.has(custId)) continue;
      const visitMs = new Date(lastAppt.scheduledTime).getTime();
      if (visitMs > cutoffDate.getTime()) continue;

      const daysSinceLastVisit = Math.floor((Date.now() - visitMs) / (24 * 60 * 60 * 1000));
      recalls.push({
        customerId: custId,
        patientName: lastAppt.patientName,
        patientPhone: lastAppt.patientPhone,
        branchId: lastAppt.branchId,
        lastVisitDate: lastAppt.scheduledTime,
        lastProcedure: lastAppt.reasonForVisit,
        doctorName: lastAppt.doctorName,
        daysSinceLastVisit,
        recallStatus: messagedSet.has(custId) ? 'messaged' : 'due'
      });
    }

    return res.status(200).json({ recalls, totalDue: recalls.filter(r => r.recallStatus === 'due').length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/recalls/send', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { customerIds, customerId, message, branchId } = req.body || {};
    const branchFilter = buildBranchFilter(branchId);
    const targetIds: string[] = Array.isArray(customerIds)
      ? customerIds.map(String)
      : customerId
      ? [String(customerId)]
      : [];

    const tenantObjId = safeObjectId(tenantId);
    let customers: any[] = [];
    if (targetIds.length > 0) {
      const validIds = targetIds.filter(id => mongoose.Types.ObjectId.isValid(id));
      customers = await Customer.find({
        _id: { $in: validIds },
        tenantId,
        isDeleted: { $ne: true }
      });
    } else {
      const cutoff = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
      const oldCompleted = await DentalAppointment.find({
        tenantId,
        ...branchFilter,
        status: 'completed',
        scheduledTime: { $lte: cutoff }
      })
        .select('customerId')
        .lean();
      const ids = Array.from(new Set(oldCompleted.map((a: any) => a.customerId).filter(id => mongoose.Types.ObjectId.isValid(id))));
      if (ids.length > 0) {
        customers = await Customer.find({ _id: { $in: ids }, tenantId, isDeleted: { $ne: true } });
      }
    }

    const results: any[] = [];
    for (const cust of customers) {
      if (cust.optOut) continue;
      const text =
        message ||
        `Hello ${cust.name}, it's time for your 6-month routine dental checkup & scaling! Keeping up with bi-annual hygiene visits prevents cavities and gum issues. Reply BOOK to schedule your visit.`;

      const dispatchRes = await dispatchDentalWhatsApp({
        tenantId,
        customerId: cust._id.toString(),
        phone: cust.phone,
        patientName: cust.name,
        text
      });

      if (tenantObjId) {
        await ScheduledMessage.create({
          tenantId: tenantObjId,
          customerId: cust._id,
          recipientPhone: cust.phone,
          jobType: 'drip_nurture',
          priority: 4,
          scheduledAt: new Date(),
          executedAt: new Date(),
          status: 'sent',
          payload: {
            templateName: 'six_month_recall',
            templateLanguage: 'en',
            customText: text,
            components: [cust.name]
          }
        });
      }

      results.push({ customerId: cust._id.toString(), phone: cust.phone, dispatchedLive: dispatchRes.dispatchedLive });
    }

    systemLogService.logInfo(
      'CLINICAL',
      'RECALL_BATCH_SENT',
      `Dispatched ${results.length} 6-month dental hygiene recall message(s).`,
      {
        vertical: 'dental',
        tenantId,
        req,
        details: { sentCount: results.length, branchId: branchId || 'all' }
      }
    );

    return res.status(200).json({ success: true, sentCount: results.length, results });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 28. TIER 3 — INTER-BRANCH STOCK TRANSFERS (/api/dental/stock-transfers)
// ─────────────────────────────────────────────────────────────────────────────
const StockTransferItemSchema = z.object({
  inventoryItemId: z.string().min(1),
  itemName: z.string().optional(),
  sku: z.string().optional(),
  batchNumber: z.string().optional(),
  quantity: z.number().int().min(1),
  unit: z.string().optional()
});

const CreateStockTransferSchema = z.object({
  fromBranchId: z.string().min(1),
  toBranchId: z.string().min(1),
  items: z.array(StockTransferItemSchema).min(1),
  requestedBy: z.string().optional(),
  notes: z.string().optional()
});

router.get('/stock-transfers', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const filter: any = { tenantId };
    if (req.query.branchId && req.query.branchId !== 'all') {
      const b = String(req.query.branchId);
      filter.$or = [{ fromBranchId: b }, { toBranchId: b }];
    }
    if (req.query.status && req.query.status !== 'all') {
      filter.status = String(req.query.status);
    }

    const transfers = await DentalStockTransfer.find(filter).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ transfers });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/stock-transfers', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = CreateStockTransferSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const data = parse.data;
    if (data.fromBranchId === data.toBranchId) {
      return res.status(400).json({ error: 'Source and destination branches must be different.' });
    }

    const enrichedItems: any[] = [];
    for (const reqItem of data.items) {
      const src = await DentalInventoryItem.findOne({
        _id: reqItem.inventoryItemId,
        tenantId,
        branchId: data.fromBranchId
      }).lean();
      if (!src) {
        return res.status(404).json({ error: `Inventory item ${reqItem.inventoryItemId} not found in source branch ${data.fromBranchId}.` });
      }
      if ((src as any).currentStock < reqItem.quantity) {
        return res.status(400).json({
          error: `Insufficient stock for ${(src as any).name}: available ${(src as any).currentStock}, requested ${reqItem.quantity}.`
        });
      }
      enrichedItems.push({
        inventoryItemId: (src as any)._id.toString(),
        itemName: reqItem.itemName || (src as any).name,
        sku: reqItem.sku || (src as any).sku,
        batchNumber: reqItem.batchNumber || (src as any).batchNumber,
        quantity: reqItem.quantity,
        unit: reqItem.unit || (src as any).unit
      });
    }

    const transfer = await DentalStockTransfer.create({
      tenantId,
      fromBranchId: data.fromBranchId,
      toBranchId: data.toBranchId,
      items: enrichedItems,
      status: 'requested',
      requestedBy: data.requestedBy || req.user?.email || 'Clinic Admin',
      notes: data.notes
    });

    return res.status(201).json({ transfer });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/stock-transfers/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { status } = req.body || {};
    if (!['requested', 'in_transit', 'received', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Invalid stock transfer status' });
    }

    const transfer = await DentalStockTransfer.findOne({ _id: req.params.id, tenantId });
    if (!transfer) {
      return res.status(404).json({ error: 'Stock transfer not found' });
    }

    const prevStatus = transfer.status;
    if (prevStatus === status) {
      return res.status(200).json({ transfer });
    }

    const deductFromSource = async () => {
      for (const item of transfer.items) {
        const src = await DentalInventoryItem.findOne({
          _id: item.inventoryItemId,
          tenantId,
          branchId: transfer.fromBranchId
        });
        if (!src || src.currentStock < item.quantity) {
          throw new Error(`Insufficient stock for ${item.itemName} in ${transfer.fromBranchId}.`);
        }
      }
      for (const item of transfer.items) {
        await DentalInventoryItem.findOneAndUpdate(
          { _id: item.inventoryItemId, tenantId, branchId: transfer.fromBranchId },
          [{ $set: { currentStock: { $max: [0, { $subtract: ['$currentStock', item.quantity] }] } } }]
        );
      }
    };

    if (status === 'in_transit') {
      if (prevStatus === 'received' || prevStatus === 'cancelled') {
        return res.status(400).json({ error: `Cannot transition stock transfer from ${prevStatus} to in_transit.` });
      }
      await deductFromSource();
      transfer.status = 'in_transit';
      transfer.dispatchedAt = new Date();
    } else if (status === 'received') {
      if (prevStatus === 'cancelled') {
        return res.status(400).json({ error: 'Cannot receive a cancelled stock transfer.' });
      }
      if (prevStatus === 'requested') {
        await deductFromSource();
        transfer.dispatchedAt = new Date();
      }
      for (const item of transfer.items) {
        const src: any = await DentalInventoryItem.findOne({ _id: item.inventoryItemId, tenantId }).lean();
        const destQuery: any = {
          tenantId,
          branchId: transfer.toBranchId,
          ...(item.sku ? { sku: item.sku } : { name: item.itemName })
        };
        const existingDest = await DentalInventoryItem.findOne(destQuery);
        if (existingDest) {
          existingDest.currentStock += item.quantity;
          existingDest.lastRestockedAt = new Date();
          await existingDest.save();
        } else {
          await DentalInventoryItem.create({
            tenantId,
            branchId: transfer.toBranchId,
            name: item.itemName,
            category: src?.category || 'restorative',
            sku: item.sku || src?.sku,
            currentStock: item.quantity,
            minAlertThreshold: src?.minAlertThreshold ?? 4,
            unit: item.unit || src?.unit || 'boxes',
            costPerUnit: src?.costPerUnit ?? 0,
            supplierName: src?.supplierName,
            batchNumber: item.batchNumber || src?.batchNumber,
            expiryDate: src?.expiryDate,
            location: src?.location || 'Branch Receiving Store',
            lastRestockedAt: new Date()
          });
        }
      }
      transfer.status = 'received';
      transfer.receivedAt = new Date();
    } else if (status === 'cancelled') {
      if (prevStatus === 'received') {
        return res.status(400).json({ error: 'Cannot cancel an already received stock transfer.' });
      }
      if (prevStatus === 'in_transit') {
        for (const item of transfer.items) {
          await DentalInventoryItem.findOneAndUpdate(
            { _id: item.inventoryItemId, tenantId, branchId: transfer.fromBranchId },
            { $inc: { currentStock: item.quantity } }
          );
        }
      }
      transfer.status = 'cancelled';
    }

    await transfer.save();
    return res.status(200).json({ transfer });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 29. TIER 3 — AUTOCLAVE & STERILIZATION CYCLE LOG (/api/dental/sterilization)
// ─────────────────────────────────────────────────────────────────────────────
const SterilizationCycleSchema = z.object({
  branchId: z.string().optional().default('branch_calicut'),
  cycleNumber: z.string().min(1),
  autoclaveUnit: z.string().min(1),
  cassetteIds: z.array(z.string()).optional().default([]),
  temperatureCelsius: z.number().min(100).max(200),
  pressurePsi: z.number().min(5).max(60),
  durationMinutes: z.number().min(1).max(240),
  chemicalIndicatorResult: z.enum(['pass', 'fail']).optional().default('pass'),
  sporeTestResult: z.enum(['pass', 'fail', 'pending']).optional().default('pending'),
  operatorStaffId: z.string().optional(),
  operatorName: z.string().min(1),
  signedOffAt: z.string().or(z.date()).optional(),
  notes: z.string().optional()
});

router.get('/sterilization', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const existingCount = await DentalSterilizationCycle.countDocuments({ tenantId });
    if (existingCount === 0 && !(await isSmallSeedMode(tenantId, 'dental'))) {
      const seedBranch =
        req.query.branchId && req.query.branchId !== 'all' ? String(req.query.branchId) : 'branch_calicut';
      await DentalSterilizationCycle.insertMany([
        {
          tenantId,
          branchId: seedBranch,
          cycleNumber: 'AC-2026-101',
          autoclaveUnit: 'W&H Lisa Class-B Autoclave #1',
          cassetteIds: ['ENDO-CAS-01', 'SURG-CAS-02', 'CONS-CAS-04'],
          temperatureCelsius: 134,
          pressurePsi: 30,
          durationMinutes: 18,
          chemicalIndicatorResult: 'pass',
          sporeTestResult: 'pass',
          operatorStaffId: 'staff_anitha',
          operatorName: 'Anitha R (Senior Dental Nurse)',
          signedOffAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
          notes: 'Morning Bowie-Dick & Class-5 integrator strip verified'
        },
        {
          tenantId,
          branchId: seedBranch,
          cycleNumber: 'AC-2026-102',
          autoclaveUnit: 'W&H Lisa Class-B Autoclave #1',
          cassetteIds: ['IMP-KIT-03', 'PERIO-CAS-02'],
          temperatureCelsius: 134,
          pressurePsi: 31,
          durationMinutes: 20,
          chemicalIndicatorResult: 'pass',
          sporeTestResult: 'pass',
          operatorStaffId: 'staff_anitha',
          operatorName: 'Anitha R (Senior Dental Nurse)',
          signedOffAt: new Date(Date.now() - 6 * 60 * 60 * 1000),
          notes: 'Surgical implant cassette wrapped & vacuum dried'
        },
        {
          tenantId,
          branchId: seedBranch,
          cycleNumber: 'AC-2026-103',
          autoclaveUnit: 'Runyes Class-B Autoclave #2',
          cassetteIds: ['ORTHO-PLIER-01', 'SCALING-TIPS-06'],
          temperatureCelsius: 121,
          pressurePsi: 15,
          durationMinutes: 30,
          chemicalIndicatorResult: 'pass',
          sporeTestResult: 'pending',
          operatorStaffId: 'staff_anitha',
          operatorName: 'Anitha R (Senior Dental Nurse)',
          signedOffAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
          notes: 'Biological spore ampoule incubating (24h readout pending)'
        }
      ]);
    }

    const filter: any = { tenantId, ...buildBranchFilter(req.query.branchId) };
    const cycles = await DentalSterilizationCycle.find(filter).sort({ signedOffAt: -1, createdAt: -1 }).lean();
    return res.status(200).json({ cycles });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/sterilization', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = SterilizationCycleSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const data = parse.data;
    const cycle = await DentalSterilizationCycle.create({
      ...data,
      branchId: data.branchId || 'branch_calicut',
      tenantId,
      signedOffAt: data.signedOffAt ? new Date(data.signedOffAt) : new Date()
    });

    if (cycle.chemicalIndicatorResult === 'fail' || cycle.sporeTestResult === 'fail') {
      systemLogService.logWarn(
        'CLINICAL',
        'STERILIZATION_SPORE_ALERT',
        `Sterilization cycle ${cycle.cycleNumber} (${cycle.autoclaveUnit}) reported a FAILED indicator/spore check! Quarantining cassette batch.`,
        {
          vertical: 'dental',
          tenantId,
          req,
          target: { type: 'sterilization', id: cycle._id.toString(), name: cycle.cycleNumber },
          details: { branchId: cycle.branchId, autoclaveUnit: cycle.autoclaveUnit, sporeTestResult: cycle.sporeTestResult }
        }
      );
    } else {
      systemLogService.logInfo(
        'CLINICAL',
        'STERILIZATION_LOGGED',
        `Autoclave cycle ${cycle.cycleNumber} (${cycle.autoclaveUnit}) signed off by ${cycle.operatorName}.`,
        {
          vertical: 'dental',
          tenantId,
          req,
          target: { type: 'sterilization', id: cycle._id.toString(), name: cycle.cycleNumber },
          details: { branchId: cycle.branchId, temperatureCelsius: cycle.temperatureCelsius }
        }
      );
    }

    return res.status(201).json({ cycle });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/sterilization/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = SterilizationCycleSchema.partial().safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const updatePayload: any = { ...parse.data };
    if (updatePayload.signedOffAt) {
      updatePayload.signedOffAt = new Date(updatePayload.signedOffAt);
    }

    const cycle = await DentalSterilizationCycle.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: updatePayload },
      { new: true }
    );
    if (!cycle) {
      return res.status(404).json({ error: 'Sterilization cycle not found' });
    }

    if (cycle.sporeTestResult === 'fail' || cycle.chemicalIndicatorResult === 'fail') {
      systemLogService.logWarn(
        'CLINICAL',
        'STERILIZATION_SPORE_ALERT',
        `Sterilization cycle ${cycle.cycleNumber} updated to FAILED readout.`,
        {
          vertical: 'dental',
          tenantId,
          req,
          target: { type: 'sterilization', id: cycle._id.toString(), name: cycle.cycleNumber }
        }
      );
    }

    return res.status(200).json({ cycle });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/sterilization/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const deleted = await DentalSterilizationCycle.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) {
      return res.status(404).json({ error: 'Sterilization cycle not found' });
    }
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 29. OPERATORY CHAIRS CRUD & CONFIGURATION
// ─────────────────────────────────────────────────────────────────────────────
const ChairSchema = z.object({
  branchId: z.string().min(1).default('branch_calicut'),
  chairId: z.string().min(1).optional(),
  name: z.string().min(2, 'Chair name is required'),
  operatoryNumber: z.number().int().min(1).max(99).optional().default(1),
  chairType: z.enum(['general', 'surgical', 'hygiene', 'pediatric', 'ortho']).optional().default('general'),
  status: z.enum(['active', 'maintenance', 'inactive']).optional().default('active'),
  assignedDoctorId: z.string().optional(),
  assignedDoctorName: z.string().optional(),
  notes: z.string().optional()
});

router.get('/chairs', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const branchId = (req.query.branchId as string) || 'branch_calicut';
    if (branchId === 'all') {
      const branches = await DentalBranch.find({ tenantId, isActive: true }).lean();
      if (branches.length > 0) {
        await Promise.all(
          branches.map((b: any) => getActiveBranchChairs(tenantId, b.branchId, b.chairsCount || 3))
        );
      } else {
        await getActiveBranchChairs(tenantId, 'branch_calicut', 3);
      }
      const chairs = await DentalChair.find({ tenantId }).sort({ branchId: 1, operatoryNumber: 1 }).lean();
      return res.status(200).json({ success: true, chairs });
    }

    const branch = await DentalBranch.findOne({ tenantId, branchId }).lean();
    const chairs = await getActiveBranchChairs(tenantId, branchId, Number((branch as any)?.chairsCount || 3));
    return res.status(200).json({ success: true, chairs });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/chairs', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = ChairSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const data = parse.data;
    const existingInBranch = await DentalChair.find({ tenantId, branchId: data.branchId }).lean();
    const nextNum = data.operatoryNumber || existingInBranch.length + 1;
    const generatedId = data.chairId?.trim() || `chair_${data.branchId}_${Date.now().toString().slice(-4)}`;

    const chair = await DentalChair.create({
      ...data,
      tenantId,
      chairId: generatedId,
      operatoryNumber: nextNum
    });

    const totalBranchChairs = await DentalChair.countDocuments({ tenantId, branchId: data.branchId, status: { $ne: 'inactive' } });
    await DentalBranch.updateOne({ tenantId, branchId: data.branchId }, { $set: { chairsCount: Math.max(1, totalBranchChairs) } });

    return res.status(201).json({ success: true, chair });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/chairs/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = ChairSchema.partial().safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const existing = await DentalChair.findOne({ _id: req.params.id, tenantId }).lean();
    if (!existing) {
      return res.status(404).json({ error: 'Operatory chair not found' });
    }

    const updated = await DentalChair.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: parse.data },
      { new: true }
    );

    if (updated && parse.data.status && parse.data.status !== (existing as any).status) {
      await logDentalAuditEvent({
        req,
        tenantId,
        branchId: updated.branchId,
        action: 'CHAIR_MAINTENANCE',
        entityType: 'chair',
        entityId: updated._id.toString(),
        entityLabel: updated.name,
        diff: { before: { status: (existing as any).status }, after: { status: updated.status } }
      });
    }

    const activeCount = await DentalChair.countDocuments({ tenantId, branchId: (existing as any).branchId, status: { $ne: 'inactive' } });
    await DentalBranch.updateOne({ tenantId, branchId: (existing as any).branchId }, { $set: { chairsCount: Math.max(1, activeCount) } });

    return res.status(200).json({ success: true, chair: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/chairs/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const deleted = await DentalChair.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) {
      return res.status(404).json({ error: 'Operatory chair not found' });
    }

    const remainingCount = await DentalChair.countDocuments({ tenantId, branchId: deleted.branchId, status: { $ne: 'inactive' } });
    await DentalBranch.updateOne({ tenantId, branchId: deleted.branchId }, { $set: { chairsCount: Math.max(1, remainingCount) } });

    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 30. HOLIDAY & CLINIC CLOSURE MARKING SYSTEM
// ─────────────────────────────────────────────────────────────────────────────
const HolidaySchema = z.object({
  branchId: z.string().min(1).default('all'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  name: z.string().min(2, 'Holiday or closure title is required'),
  type: z.enum(['clinic_holiday', 'doctor_leave', 'emergency_closure']).optional().default('clinic_holiday'),
  doctorId: z.string().optional(),
  doctorName: z.string().optional(),
  isRecurringAnnual: z.boolean().optional().default(false),
  notes: z.string().optional()
});

router.get('/holidays', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const branchId = (req.query.branchId as string) || 'all';
    const filter: any = { tenantId };
    if (branchId && branchId !== 'all') {
      filter.branchId = { $in: [branchId, 'all'] };
    }

    const holidays = await DentalHoliday.find(filter).sort({ date: 1 }).lean();
    const branches = await DentalBranch.find({ tenantId, isActive: true }).select('branchId name weeklyHolidays').lean();
    return res.status(200).json({ success: true, holidays, branchWeeklyOffs: branches });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/holidays', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = HolidaySchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const holiday = await DentalHoliday.create({
      ...parse.data,
      tenantId
    });

    await logDentalAuditEvent({
      req,
      tenantId,
      branchId: holiday.branchId,
      action: 'HOLIDAY_ADDED',
      entityType: 'holiday',
      entityId: holiday._id.toString(),
      entityLabel: `${holiday.name} (${holiday.date})`,
      diff: { before: null, after: { date: holiday.date, type: holiday.type, name: holiday.name } }
    });

    return res.status(201).json({ success: true, holiday });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/holidays/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = HolidaySchema.partial().safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const updated = await DentalHoliday.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: parse.data },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ error: 'Holiday record not found' });
    }
    return res.status(200).json({ success: true, holiday: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/holidays/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const deleted = await DentalHoliday.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) {
      return res.status(404).json({ error: 'Holiday record not found' });
    }
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/branches/:branchId/weekly-offs', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const weeklyHolidays = typeof req.body?.weeklyHolidays === 'string' ? req.body.weeklyHolidays.trim() : 'Sunday';
    const updated = await DentalBranch.findOneAndUpdate(
      { tenantId, branchId: req.params.branchId },
      { $set: { weeklyHolidays } },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ error: 'Branch not found' });
    }
    return res.status(200).json({ success: true, branch: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 31. TIER 4 IMMUTABLE AUDIT LOG VIEWER
// ─────────────────────────────────────────────────────────────────────────────
router.get('/audit-logs', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const filter: any = { tenantId };
    if (req.query.branchId && req.query.branchId !== 'all') {
      filter.branchId = { $in: [req.query.branchId, 'all'] };
    }
    if (req.query.action && req.query.action !== 'all') {
      filter.action = req.query.action;
    }

    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 100));
    const logs = await DentalAuditLog.find(filter).sort({ timestamp: -1, createdAt: -1 }).limit(limit).lean();
    return res.status(200).json({ success: true, logs });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 32. TIER 4 BULK CSV DATA MIGRATION IMPORTERS
// ─────────────────────────────────────────────────────────────────────────────
const BulkPatientRowSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(6),
  age: z.union([z.number(), z.string()]).optional(),
  gender: z.enum(['male', 'female', 'other']).optional().default('female'),
  medicalAlerts: z.union([z.array(z.string()), z.string()]).optional(),
  branchId: z.string().optional()
});

router.post('/import/patients', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const defaultBranchId = (req.body?.branchId as string) || 'branch_calicut';
    if (rows.length === 0) {
      return res.status(400).json({ error: 'No patient rows supplied for import.' });
    }

    let imported = 0;
    let skipped = 0;
    for (const raw of rows) {
      const parsed = BulkPatientRowSchema.safeParse(raw);
      if (!parsed.success) {
        skipped++;
        continue;
      }
      const d = parsed.data;
      let cleanPhone = d.phone.trim();
      if (!cleanPhone.startsWith('+')) cleanPhone = '+91' + cleanPhone.replace(/^0+/, '').replace(/\s+/g, '');

      const alertsArr = Array.isArray(d.medicalAlerts)
        ? d.medicalAlerts
        : typeof d.medicalAlerts === 'string' && d.medicalAlerts.trim()
        ? d.medicalAlerts.split(/[;|,]+/).map(s => s.trim()).filter(Boolean)
        : [];

      const tags = new Set<string>(['dental_patient']);
      alertsArr.forEach(a => {
        const lower = a.toLowerCase();
        if (lower.includes('penicillin')) tags.add('penicillin_allergy');
        if (lower.includes('diabet')) tags.add('diabetic');
        if (lower.includes('hyper') || lower.includes('bp')) tags.add('hypertension');
      });

      const existing = await Customer.findOne({ tenantId, phone: cleanPhone });
      if (existing) {
        existing.name = d.name.trim();
        existing.isDeleted = false;
        existing.tags = Array.from(new Set([...(existing.tags || []), ...tags]));
        if (!existing.customFields) existing.customFields = new Map();
        if (d.age !== undefined) existing.customFields.set('age', Number(d.age) || 30);
        if (d.gender) existing.customFields.set('gender', d.gender);
        if (alertsArr.length > 0) existing.customFields.set('medicalAlerts', alertsArr.join(', '));
        await existing.save();
      } else {
        await Customer.create({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          name: d.name.trim(),
          phone: cleanPhone,
          tags: Array.from(tags),
          chatStatus: 'open',
          leadStage: 'consultation_booked',
          isDeleted: false,
          customFields: {
            branchId: d.branchId || defaultBranchId,
            age: d.age ? Number(d.age) : 30,
            gender: d.gender || 'female',
            medicalAlerts: alertsArr.join(', ')
          }
        });
      }
      imported++;
    }

    await logDentalAuditEvent({
      req,
      tenantId,
      branchId: defaultBranchId,
      action: 'BULK_IMPORT',
      entityType: 'patient',
      entityId: `import_patients_${Date.now()}`,
      entityLabel: `Bulk Patient CSV Import (${imported} imported, ${skipped} skipped)`
    });

    return res.status(200).json({ success: true, imported, skipped });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/import/services', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (rows.length === 0) {
      return res.status(400).json({ error: 'No service rows supplied for import.' });
    }

    let imported = 0;
    let skipped = 0;
    for (const raw of rows) {
      const name = String(raw?.name || '').trim();
      const price = Number(raw?.price);
      if (!name || Number.isNaN(price) || price < 0) {
        skipped++;
        continue;
      }
      await DentalService.findOneAndUpdate(
        { tenantId, name },
        {
          $set: {
            category: String(raw?.category || 'General & Consultation').trim(),
            code: raw?.code ? String(raw.code).trim() : undefined,
            durationMinutes: Math.max(10, Number(raw?.durationMinutes) || 30),
            price,
            costPrice: Math.max(0, Number(raw?.costPrice) || 0),
            commissionRate: Math.max(0, Math.min(100, Number(raw?.commissionRate) || 15)),
            isActive: true
          }
        },
        { upsert: true, new: true }
      );
      imported++;
    }

    await logDentalAuditEvent({
      req,
      tenantId,
      action: 'BULK_IMPORT',
      entityType: 'service',
      entityId: `import_services_${Date.now()}`,
      entityLabel: `Bulk Services CSV Import (${imported} imported, ${skipped} skipped)`
    });

    return res.status(200).json({ success: true, imported, skipped });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/import/inventory', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const defaultBranchId = (req.body?.branchId as string) || 'branch_calicut';
    if (rows.length === 0) {
      return res.status(400).json({ error: 'No inventory rows supplied for import.' });
    }

    let imported = 0;
    let skipped = 0;
    for (const raw of rows) {
      const name = String(raw?.name || '').trim();
      const currentStock = Number(raw?.currentStock ?? 0);
      const costPerUnit = Number(raw?.costPerUnit ?? 0);
      if (!name || Number.isNaN(currentStock)) {
        skipped++;
        continue;
      }

      const branchId = String(raw?.branchId || defaultBranchId);
      await DentalInventoryItem.findOneAndUpdate(
        { tenantId, branchId, name },
        {
          $set: {
            category: String(raw?.category || 'restorative').trim(),
            sku: raw?.sku ? String(raw.sku).trim() : undefined,
            currentStock: Math.max(0, currentStock),
            minAlertThreshold: Math.max(0, Number(raw?.minAlertThreshold) || 5),
            unit: String(raw?.unit || 'units').trim(),
            costPerUnit: Math.max(0, costPerUnit),
            supplierName: raw?.supplierName ? String(raw.supplierName).trim() : undefined,
            batchNumber: raw?.batchNumber ? String(raw.batchNumber).trim() : undefined,
            expiryDate: raw?.expiryDate ? new Date(raw.expiryDate) : undefined,
            location: raw?.location ? String(raw.location).trim() : undefined
          }
        },
        { upsert: true, new: true }
      );
      imported++;
    }

    await logDentalAuditEvent({
      req,
      tenantId,
      branchId: defaultBranchId,
      action: 'BULK_IMPORT',
      entityType: 'inventory',
      entityId: `import_inventory_${Date.now()}`,
      entityLabel: `Bulk Inventory CSV Import (${imported} imported, ${skipped} skipped)`
    });

    return res.status(200).json({ success: true, imported, skipped });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/import/expenses', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const defaultBranchId = (req.body?.branchId as string) || 'branch_calicut';
    if (rows.length === 0) {
      return res.status(400).json({ error: 'No expense rows supplied for import' });
    }

    const validCategories = ['lab_bills', 'materials_stock', 'equipment_maintenance', 'rent_utilities', 'staff_refreshments', 'marketing', 'other'];
    const validModes = ['upi', 'bank_transfer', 'cash', 'card'];
    let imported = 0;
    let skipped = 0;

    for (const raw of rows) {
      const title = String(raw?.title || '').trim();
      const amount = Number(raw?.amount);
      if (!title || Number.isNaN(amount) || amount <= 0) {
        skipped++;
        continue;
      }
      const category = validCategories.includes(String(raw?.category || '').trim())
        ? String(raw.category).trim()
        : 'materials_stock';
      const paymentMode = validModes.includes(String(raw?.paymentMode || '').trim())
        ? String(raw.paymentMode).trim()
        : 'upi';

      await DentalExpense.create({
        tenantId,
        branchId: String(raw?.branchId || defaultBranchId),
        title,
        category,
        amount,
        vendorName: raw?.vendorName ? String(raw.vendorName).trim() : undefined,
        date: raw?.date ? new Date(raw.date) : new Date(),
        paymentMode,
        invoiceRef: raw?.invoiceRef ? String(raw.invoiceRef).trim() : undefined,
        isRecurring: String(raw?.isRecurring || '').toLowerCase() === 'true',
        notes: raw?.notes ? String(raw.notes).trim() : undefined
      });
      imported++;
    }

    await logDentalAuditEvent({
      req,
      tenantId,
      branchId: defaultBranchId,
      action: 'BULK_IMPORT',
      entityType: 'expense',
      entityId: `import_expenses_${Date.now()}`,
      entityLabel: `Bulk Expenses CSV Import (${imported} imported, ${skipped} skipped)`
    });

    return res.status(200).json({ success: true, imported, skipped });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/import/staff', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const defaultBranchId = (req.body?.branchId as string) || 'all';
    if (rows.length === 0) {
      return res.status(400).json({ error: 'No staff rows supplied for import' });
    }

    const roleSlugMap: Record<string, string> = {
      'super admin': 'role_super_admin',
      'clinic admin': 'role_clinic_admin',
      'dentist / doctor': 'role_dentist',
      doctor: 'role_dentist',
      dentist: 'role_dentist',
      receptionist: 'role_receptionist',
      accountant: 'role_accountant'
    };

    let imported = 0;
    let skipped = 0;
    let existingCount = await DentalStaff.countDocuments({ tenantId });

    for (const raw of rows) {
      const name = String(raw?.name || '').trim();
      const rawEmail = String(raw?.email || '').trim().toLowerCase();
      const rawMobile = String(raw?.mobile || '').trim();
      if (!name || (!rawEmail && !rawMobile)) {
        skipped++;
        continue;
      }

      const roleName = String(raw?.roleName || 'Dentist / Doctor').trim();
      const roleId = roleSlugMap[roleName.toLowerCase()] || 'role_dentist';
      const branchId = String(raw?.branchId || defaultBranchId || 'all');
      const staffEmail = rawEmail || `${name.toLowerCase().replace(/[^a-z0-9]+/g, '.')}.${Date.now() % 10000}@clinic.local`;

      const existing = await DentalStaff.findOne({
        tenantId,
        $or: [
          ...(rawEmail ? [{ email: rawEmail }] : []),
          ...(rawMobile ? [{ mobile: rawMobile }] : [])
        ]
      });

      if (existing) {
        existing.name = name;
        if (rawMobile) existing.mobile = rawMobile;
        existing.roleId = roleId;
        existing.roleName = roleName;
        if (raw?.designation) existing.designation = String(raw.designation).trim();
        if (raw?.employeeId) existing.employeeId = String(raw.employeeId).trim();
        existing.branchId = branchId;
        await existing.save();
      } else {
        existingCount++;
        const staffId = `STF-${String(existingCount).padStart(3, '0')}`;
        await DentalStaff.create({
          tenantId,
          staffId,
          name,
          email: staffEmail,
          mobile: rawMobile || undefined,
          employeeId: raw?.employeeId ? String(raw.employeeId).trim() : undefined,
          roleId,
          roleName,
          branchId,
          branchName: branchId === 'all' ? 'All Branches' : branchId,
          designation: raw?.designation ? String(raw.designation).trim() : roleName,
          accountStatus: 'Active',
          invitationStatus: 'Accepted',
          accountAccess: true
        });
      }
      imported++;
    }

    await logDentalAuditEvent({
      req,
      tenantId,
      branchId: defaultBranchId,
      action: 'BULK_IMPORT',
      entityType: 'staff',
      entityId: `import_staff_${Date.now()}`,
      entityLabel: `Bulk Staff CSV Import (${imported} imported, ${skipped} skipped)`
    });

    return res.status(200).json({ success: true, imported, skipped });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/import/vendors', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const defaultBranchId = (req.body?.branchId as string) || 'branch_calicut';
    if (rows.length === 0) {
      return res.status(400).json({ error: 'No vendor rows supplied for import' });
    }

    let imported = 0;
    let skipped = 0;
    for (const raw of rows) {
      const name = String(raw?.name || '').trim();
      if (!name) {
        skipped++;
        continue;
      }
      const specialties = Array.isArray(raw?.specialties)
        ? raw.specialties
        : typeof raw?.specialties === 'string' && raw.specialties.trim()
        ? raw.specialties.split(/[;|,]+/).map((s: string) => s.trim()).filter(Boolean)
        : [];

      await DentalLabVendor.findOneAndUpdate(
        { tenantId, name },
        {
          $set: {
            category: String(raw?.category || 'dental_lab').trim(),
            contactPerson: raw?.contactPerson ? String(raw.contactPerson).trim() : undefined,
            phone: raw?.phone ? String(raw.phone).trim() : undefined,
            city: raw?.city ? String(raw.city).trim() : undefined,
            turnaroundDays: Math.max(0, Number(raw?.turnaroundDays) || 3),
            specialties,
            outstandingPayables: Math.max(0, Number(raw?.outstandingPayables) || 0)
          }
        },
        { upsert: true, new: true }
      );
      imported++;
    }

    await logDentalAuditEvent({
      req,
      tenantId,
      branchId: defaultBranchId,
      action: 'BULK_IMPORT',
      entityType: 'vendor',
      entityId: `import_vendors_${Date.now()}`,
      entityLabel: `Bulk Lab Partners CSV Import (${imported} imported, ${skipped} skipped)`
    });

    return res.status(200).json({ success: true, imported, skipped });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 33. GST-READY ACCOUNTING EXPORT (TALLY PRIME / ZOHO BOOKS)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/accounting/tally-export', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const filter: any = { tenantId, ...buildBranchFilter(req.query.branchId) };
    const fromDate = req.query.from as string;
    const toDate = req.query.to as string;
    if (fromDate || toDate) {
      filter.date = {};
      if (fromDate) filter.date.$gte = new Date(`${fromDate}T00:00:00.000Z`);
      if (toDate) filter.date.$lte = new Date(`${toDate}T23:59:59.999Z`);
    }

    const format = ((req.query.format as string) || 'tally').toLowerCase();
    const gstMode = ((req.query.gstMode as string) || 'exempt').toLowerCase(); // exempt (SAC 999312 Healthcare) vs taxable (18% Cosmetic/Aligners)
    const invoices = await DentalInvoice.find(filter).sort({ date: -1 }).lean();

    const rows = invoices.map((inv: any) => {
      const grandTotal = Number(inv.grandTotal || 0);
      const isTaxable = gstMode === 'taxable_18';
      const taxableValue = isTaxable ? Number((grandTotal / 1.18).toFixed(2)) : grandTotal;
      const totalGst = isTaxable ? Number((grandTotal - taxableValue).toFixed(2)) : 0;
      const cgst = isTaxable ? Number((totalGst / 2).toFixed(2)) : 0;
      const sgst = isTaxable ? Number((totalGst - cgst).toFixed(2)) : 0;
      const lastPay = Array.isArray(inv.payments) && inv.payments.length > 0 ? inv.payments[inv.payments.length - 1] : null;
      const isoDate = new Date(inv.date || inv.createdAt).toISOString().split('T')[0];

      return {
        voucherDate: isoDate,
        invoiceNumber: inv.invoiceNumber,
        voucherType: format === 'zoho' ? 'Invoice' : 'Sales',
        partyLedgerName: inv.patientName,
        patientPhone: inv.patientPhone,
        branchId: inv.branchId,
        sacCode: '999312',
        particulars: (inv.lineItems || []).map((l: any) => l.description).join(' + ') || 'Dental Consultation & Treatment',
        taxableValue,
        cgstRate: isTaxable ? 9 : 0,
        cgstAmount: cgst,
        sgstRate: isTaxable ? 9 : 0,
        sgstAmount: sgst,
        igstAmount: 0,
        grandTotal,
        paidAmount: Number(inv.paidAmount || 0),
        pendingDue: Number(inv.pendingDue || 0),
        status: inv.status,
        paymentMode: lastPay?.mode || 'unpaid',
        paymentReference: lastPay?.transactionRef || ''
      };
    });

    return res.status(200).json({ success: true, format, gstMode, count: rows.length, rows });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
