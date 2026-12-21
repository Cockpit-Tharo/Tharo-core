import type { ICeremony } from '../models/Ceremony';
import type { IHousehold } from '../models/Household';
import type { MessageJobAutoStage } from '../models/MessageJob';

export type GateBlockReason =
  | 'FORBIDDEN_FOR_MOMENTS_VIEWER'
  | 'WHATSAPP_OPT_OUT'
  | 'GATE1_NOT_INVITED'
  | 'GATE2_NOT_CONFIRMED'
  | 'ALREADY_RSVPED'
  | 'GATE3_ARRIVES_AFTER_CEREMONY'
  | 'PREP_REMINDERS_DISABLED';

export type CeremonyGateMode = 'gate1_invited' | 'gate2_attending' | 'full_3_gate';

export interface EvaluateCeremonyGatesInput {
  role?: string;
  household: Pick<IHousehold, 'members' | 'rsvpStatus'> & { whatsappOptOut?: boolean };
  ceremony: Pick<ICeremony, '_id' | 'startTime'> &
    Partial<Pick<ICeremony, 'endTime' | 'delayMinutes' | 'isPrivate' | 'strictStartTime'>>;
  stage: MessageJobAutoStage | 'portal_access';
  memberId?: string;
  includePending?: boolean;
  gateMode?: CeremonyGateMode;
  prepReminderEnabled?: boolean;
  gate3TravelFilterEnabled?: boolean;
  transitBufferMinutes?: number;
  minAttendanceWindowMinutes?: number;
  isPhysicallyCheckedIn?: boolean;
}

export interface EvaluateCeremonyGatesResult {
  eligible: boolean;
  reason?: GateBlockReason;
  gateStage?: 'gate0' | 'gate1' | 'gate2' | 'gate3' | 'config';
}

/**
 * Pure, cycle-free single source of truth for Gate 0 (role) and Gates 1-3 across
 * prep reminders, live alerts, dispatch checks, custom broadcasts, and ZIP access.
 */
export function evaluateCeremonyGates(
  input: EvaluateCeremonyGatesInput
): EvaluateCeremonyGatesResult {
  const {
    role,
    household,
    ceremony,
    stage,
    memberId,
    includePending = false,
    gateMode = 'full_3_gate',
    prepReminderEnabled = true,
    gate3TravelFilterEnabled = true,
    transitBufferMinutes = 45,
    minAttendanceWindowMinutes = 60,
    isPhysicallyCheckedIn = false,
  } = input;

  // Gate 0: Virtual MOMENTS_VIEWER role never accesses ceremony schedules, alerts, or private ZIPs
  if (role === 'MOMENTS_VIEWER') {
    return { eligible: false, reason: 'FORBIDDEN_FOR_MOMENTS_VIEWER', gateStage: 'gate0' };
  }

  // Gate 0: Household WhatsApp Opt-Out / Do-Not-Disturb blocks all automated WhatsApp outbound messages
  if (stage !== 'portal_access' && household.whatsappOptOut) {
    return { eligible: false, reason: 'WHATSAPP_OPT_OUT', gateStage: 'gate0' };
  }

  if (stage === 'prep_t2h' && !prepReminderEnabled) {
    return { eligible: false, reason: 'PREP_REMINDERS_DISABLED', gateStage: 'config' };
  }

  if (stage === 'invite' || stage === 'rsvp_nudge') {
    if (stage === 'rsvp_nudge' && household.rsvpStatus !== 'pending') {
      return { eligible: false, reason: 'ALREADY_RSVPED', gateStage: 'gate2' };
    }
    return { eligible: true };
  }

  const ceremonyId = String(ceremony._id);
  const allMembers = household.members || [];
  const targetMembers = memberId
    ? allMembers.filter((m) => String(m._id) === memberId)
    : allMembers;

  // Gate 1: Invited to ceremony (respecting explicit tier assignments + private flag)
  const invitedSet = new Set<string>();
  for (const m of allMembers) {
    for (const cid of m.invitedCeremonyIds || []) {
      invitedSet.add(String(cid));
    }
  }
  const hasExplicitTierInvites = invitedSet.size > 0;
  const invitedMembers = targetMembers.filter((m) => {
    const memberInvited = (m.invitedCeremonyIds || []).some((id) => String(id) === ceremonyId);
    if (ceremony.isPrivate) return memberInvited;
    return hasExplicitTierInvites ? memberInvited : true;
  });

  if (invitedMembers.length === 0) {
    return { eligible: false, reason: 'GATE1_NOT_INVITED', gateStage: 'gate1' };
  }

  if (stage === 'portal_access' || gateMode === 'gate1_invited') {
    return { eligible: true };
  }

  // Gate 2: Confirmed attendance (or pending when explicit venue contingency includePending=true)
  const confirmedMembers = invitedMembers.filter((m) =>
    (m.ceremonyRsvps || []).some(
      (r) => String(r.ceremonyId) === ceremonyId && r.status === 'attending'
    )
  );
  const eligiblePendingMembers =
    includePending && household.rsvpStatus === 'pending'
      ? invitedMembers.filter((m) => {
          const rsvp = (m.ceremonyRsvps || []).find((r) => String(r.ceremonyId) === ceremonyId);
          return !rsvp || rsvp.status !== 'declined';
        })
      : [];

  const attendingOrEligibleMembers =
    confirmedMembers.length > 0 ? confirmedMembers : eligiblePendingMembers;

  if (attendingOrEligibleMembers.length === 0 && stage !== 'memories_ready') {
    return { eligible: false, reason: 'GATE2_NOT_CONFIRMED', gateStage: 'gate2' };
  }

  if (gateMode === 'gate2_attending') {
    return { eligible: true };
  }

  // Gate 3: Arrival-Time smart suppressor for ceremony reminders / broadcasts / live alerts
  const shouldApplyGate3 =
    stage === 'prep_t2h' ||
    stage === 'daily_brief' ||
    stage === 'delay_alert' ||
    stage === 'venue_swap' ||
    stage === 'custom_group';

  if (shouldApplyGate3 && gate3TravelFilterEnabled) {
    const arrivalLegs = attendingOrEligibleMembers
      .flatMap((m) => m.travelLegs || [])
      .filter((l) => l.direction === 'arrival');

    const arrivedByCrew =
      isPhysicallyCheckedIn ||
      arrivalLegs.some((l) => l.pickupStatus === 'dropped' || l.pickupStatus === 'picked_up');

    if (arrivedByCrew) {
      return { eligible: true };
    }

    // Do not suppress an entire household when at least one attending/eligible member is local
    // or has no constrained late arrival time (matches test expectations for mixed local+outstation households).
    const hasUnconstrainedMember = attendingOrEligibleMembers.some(
      (m) => !(m.travelLegs || []).some((l) => l.direction === 'arrival' && Boolean(l.arrivalTime))
    );
    if (hasUnconstrainedMember) {
      return { eligible: true };
    }

    const earliestArrival = arrivalLegs
      .filter((l) => Boolean(l.arrivalTime))
      .map((l) => new Date(l.arrivalTime!).getTime())
      .filter((ms) => Number.isFinite(ms))
      .sort((a, b) => a - b)[0];

    if (earliestArrival !== undefined) {
      const delayMs = Number(ceremony.delayMinutes || 0) * 60 * 1000;
      const effectiveStart = new Date(ceremony.startTime).getTime() + delayMs;
      let effectiveCutoff = effectiveStart;

      if (!ceremony.strictStartTime && ceremony.endTime) {
        const effectiveEnd = new Date(ceremony.endTime).getTime() + delayMs;
        const windowCutoff = effectiveEnd - Math.max(0, minAttendanceWindowMinutes) * 60 * 1000;
        effectiveCutoff = Math.max(effectiveStart, windowCutoff);
      }

      const arrivalReadyAt = earliestArrival + Math.max(0, transitBufferMinutes) * 60 * 1000;
      if (arrivalReadyAt > effectiveCutoff) {
        return { eligible: false, reason: 'GATE3_ARRIVES_AFTER_CEREMONY', gateStage: 'gate3' };
      }
    }
  }

  return { eligible: true };
}
