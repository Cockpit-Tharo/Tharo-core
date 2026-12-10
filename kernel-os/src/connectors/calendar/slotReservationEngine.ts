import mongoose from 'mongoose';
import SlotReservation, { ISlotReservation, ResourceType } from './SlotReservation';
import { acquireLock, releaseLock } from '../../core/resilience/redisClient';

export interface IHoldSlotParams {
  tenantId: string;
  customerId: string;
  customerPhone: string;
  resourceId: string;
  resourceType?: ResourceType;
  resourceName: string;
  serviceName?: string;
  startTime: Date;
  durationMinutes: number;
  holdMinutes?: number;
  notes?: string;
  metadata?: any;
}

export interface IAvailableSlotQuery {
  tenantId: string;
  resourceId: string;
  date: Date; // The specific day to inspect
  startHour?: number; // e.g. 9 for 09:00
  endHour?: number;   // e.g. 19 for 19:00
  slotDurationMinutes?: number; // e.g. 30
  bufferMinutes?: number; // e.g. 5
}

export interface ISlotOption {
  startTime: Date;
  endTime: Date;
  formattedTime: string; // "10:30 AM"
  isAvailable: boolean;
}

/**
 * Places an atomic temporary hold on a slot to prevent concurrent double-booking while customer confirms over WhatsApp.
 */
export async function holdSlot(params: IHoldSlotParams): Promise<{ success: boolean; reservation?: ISlotReservation; error?: string }> {
  const {
    tenantId,
    customerId,
    customerPhone,
    resourceId,
    resourceType = 'staff',
    resourceName,
    serviceName,
    startTime,
    durationMinutes,
    holdMinutes = 10,
    notes,
    metadata
  } = params;

  const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);
  const now = new Date();

  // Distributed Mutex: Serialize concurrent booking attempts for this specific doctor / resource
  const lockKey = `lock:slot:${tenantId}:${resourceId}`;
  const lockToken = await acquireLock(lockKey, 5); // 5-second lease window
  if (!lockToken) {
    return {
      success: false,
      error: 'Slot reservation in progress by another request; please retry shortly.',
    };
  }

  try {
    // Find any overlapping reservations that are either confirmed OR still within their temporary hold
    const overlapping = await SlotReservation.findOne({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      resourceId,
      status: { $in: ['confirmed', 'temporary_hold'] },
      $and: [
        { startTime: { $lt: endTime } },
        { endTime: { $gt: startTime } },
        {
          $or: [
            { status: 'confirmed' },
            { status: 'temporary_hold', holdExpiresAt: { $gt: now } }
          ]
        }
      ]
    });

    if (overlapping) {
      return {
        success: false,
        error: `Slot is no longer available. Reserved from ${overlapping.startTime.toLocaleTimeString()} to ${overlapping.endTime.toLocaleTimeString()}.`
      };
    }

    const holdExpiresAt = new Date(now.getTime() + holdMinutes * 60 * 1000);

    const reservation = await SlotReservation.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: new mongoose.Types.ObjectId(customerId),
      customerPhone,
      resourceId,
      resourceType,
      resourceName,
      serviceName,
      startTime,
      endTime,
      status: 'temporary_hold',
      holdExpiresAt,
      notes,
      metadata
    });

    return { success: true, reservation };
  } finally {
    if (lockToken) {
      await releaseLock(lockKey, lockToken);
    }
  }
}

/**
 * Confirms a temporary hold into a permanent booking.
 */
export async function confirmReservation(reservationId: string): Promise<ISlotReservation | null> {
  const reservation = await SlotReservation.findById(reservationId);
  if (!reservation) return null;

  reservation.status = 'confirmed';
  reservation.holdExpiresAt = undefined;
  await reservation.save();

  return reservation;
}

/**
 * Cancels a reservation or releases a hold immediately.
 */
export async function cancelReservation(reservationId: string, reason?: string): Promise<ISlotReservation | null> {
  const reservation = await SlotReservation.findById(reservationId);
  if (!reservation) return null;

  reservation.status = 'cancelled';
  if (reason) {
    reservation.notes = reservation.notes ? `${reservation.notes} | Cancelled: ${reason}` : `Cancelled: ${reason}`;
  }
  await reservation.save();

  return reservation;
}

/**
 * Generates available time slots for a given resource and date.
 */
export async function getAvailableSlots(query: IAvailableSlotQuery): Promise<ISlotOption[]> {
  const {
    tenantId,
    resourceId,
    date,
    startHour = 10,
    endHour = 19,
    slotDurationMinutes = 30,
    bufferMinutes = 0
  } = query;

  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  const now = new Date();

  // Fetch all active reservations for the day
  const existingReservations = await SlotReservation.find({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    resourceId,
    startTime: { $gte: startOfDay, $lte: endOfDay },
    status: { $in: ['confirmed', 'temporary_hold'] },
    $or: [
      { status: 'confirmed' },
      { status: 'temporary_hold', holdExpiresAt: { $gt: now } }
    ]
  }).lean();

  const slots: ISlotOption[] = [];
  const currentSlotTime = new Date(date);
  currentSlotTime.setHours(startHour, 0, 0, 0);

  const dayEndTime = new Date(date);
  dayEndTime.setHours(endHour, 0, 0, 0);

  while (currentSlotTime.getTime() + slotDurationMinutes * 60 * 1000 <= dayEndTime.getTime()) {
    const slotStart = new Date(currentSlotTime);
    const slotEnd = new Date(slotStart.getTime() + slotDurationMinutes * 60 * 1000);

    // Don't show past slots for today
    const isPast = slotStart.getTime() <= now.getTime();

    // Check collision with existing reservations
    const hasConflict = existingReservations.some(r => {
      const resStart = new Date(r.startTime).getTime();
      const resEnd = new Date(r.endTime).getTime();
      return slotStart.getTime() < resEnd && slotEnd.getTime() > resStart;
    });

    slots.push({
      startTime: slotStart,
      endTime: slotEnd,
      formattedTime: slotStart.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      isAvailable: !isPast && !hasConflict
    });

    // Advance by slotDuration + buffer
    currentSlotTime.setTime(currentSlotTime.getTime() + (slotDurationMinutes + bufferMinutes) * 60 * 1000);
  }

  return slots;
}
