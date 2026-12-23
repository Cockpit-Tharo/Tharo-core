import { Types } from 'mongoose';
import {
  getCeremonyModel,
  getHouseholdModel,
  getMessageJobModel,
  getRoomModel,
  getWeddingAgencyModel,
  getWeddingAutomationRuleModel,
  getWeddingAutomationRunLogModel,
  getWeddingModelDef,
  getWeddingUserModel,
} from '../models';
import type {
  IWeddingAutomationAudienceFilter,
  IWeddingAutomationRule,
  WeddingAutomationCategory,
  WeddingAutomationTriggerType,
} from '../models/WeddingAutomationRule';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { generateUrlToken } from '../utils/cryptoUtils';
import { normalizeToE164, resolveCountryIso2 } from '../utils/phoneUtils';
import { acquireLock, releaseLock } from '../../core/resilience/redisClient';
import {
  buildGuestPortalUrl,
  dispatchDueWeddingMessageJobs,
  resolveEffectiveWabaForWedding,
  resolveHouseholdWhatsAppRecipients,
  runDailyHostDigestSweep,
  triggerVendorSnapshotDispatch,
} from './messagingOrchestrator';

export interface WeddingAutomationBlueprint {
  ruleKey: string;
  category: WeddingAutomationCategory;
  name: string;
  description: string;
  triggerType: WeddingAutomationTriggerType;
  offsetHours: number;
  scheduleTimeLocal: string;
  audienceFilter: IWeddingAutomationAudienceFilter;
  templateName: string;
  messageBodyOverride: string;
  quietHours: { enabled: boolean; startLocal: string; endLocal: string };
  targetSubTab: string;
  resolveInitialEnabled: (wedding: any) => boolean;
}

const WEDDING_AUTOMATION_BLUEPRINTS: WeddingAutomationBlueprint[] = [
  {
    ruleKey: 'rsvp_gentle_chaser',
    category: 'rsvp',
    name: 'RSVP Gentle Chaser (Pending Families)',
    description:
      'Gently nudges pending families ahead of check-in deadlines while automatically skipping confirmed, declined, and opted-out guests.',
    triggerType: 'rsvp_pending_chaser',
    offsetHours: -168,
    scheduleTimeLocal: '10:30',
    audienceFilter: { rsvpStatus: 'pending', side: 'all', vipOnly: false, outstationOnly: false },
    templateName: 'tharo_wedding_utility_v1',
    messageBodyOverride:
      'Namaste {{salutation}} {{household_name}}! We look forward to celebrating {{couple_names}} with you. Kindly confirm your family RSVP here: {{portal_link}}',
    quietHours: { enabled: true, startLocal: '22:00', endLocal: '07:00' },
    targetSubTab: 'households',
    resolveInitialEnabled: (wedding) => wedding?.rsvpConfig?.autoRsvpNudgeEnabled !== false,
  },
  {
    ruleKey: 'ceremony_briefing',
    category: 'ceremonies',
    name: 'Ceremony Briefing & Dress Code',
    description:
      'Sends ceremony-specific dress code, timings, and portal details ONLY to invited households while shielding private venues.',
    triggerType: 'ceremony_briefing',
    offsetHours: -24,
    scheduleTimeLocal: '09:00',
    audienceFilter: { rsvpStatus: 'confirmed', side: 'all', vipOnly: false, outstationOnly: false },
    templateName: 'tharo_wedding_utility_v1',
    messageBodyOverride:
      'Namaste {{salutation}} {{household_name}}! {{ceremony_title}} begins {{ceremony_time}}. Attire: {{dress_code}}. Venue: {{venue_name}}. Full itinerary: {{portal_link}}',
    quietHours: { enabled: true, startLocal: '22:00', endLocal: '07:00' },
    targetSubTab: 'ceremonies',
    resolveInitialEnabled: (wedding) => wedding?.rsvpConfig?.prepReminderEnabled !== false,
  },
  {
    ruleKey: 'missing_travel_nudge',
    category: 'logistics',
    name: 'Missing Travel Ticket & Arrival Nudge',
    description:
      'Nudges confirmed outstation and NRI families who have not yet shared flight or train arrival legs so airport transfers stay on time.',
    triggerType: 'missing_travel_nudge',
    offsetHours: -120,
    scheduleTimeLocal: '11:00',
    audienceFilter: {
      rsvpStatus: 'confirmed',
      side: 'all',
      outstationOnly: true,
      missingTravel: true,
    },
    templateName: 'tharo_wedding_utility_v1',
    messageBodyOverride:
      'Namaste {{salutation}} {{household_name}}! Please share your arrival flight or train details for {{couple_names}} so our hospitality desk can arrange pickup: {{portal_link}}',
    quietHours: { enabled: true, startLocal: '22:00', endLocal: '07:00' },
    targetSubTab: 'pickups',
    resolveInitialEnabled: () => false,
  },
  {
    ruleKey: 'masked_id_proof_reminder',
    category: 'logistics',
    name: 'Guest ID Proof Upload Reminder',
    description:
      'Reminds hotel-staying confirmed families missing Guest ID Proof ahead of arrival with a direct link to upload securely.',
    triggerType: 'missing_id_nudge',
    offsetHours: -72,
    scheduleTimeLocal: '12:00',
    audienceFilter: {
      rsvpStatus: 'confirmed',
      side: 'all',
      missingId: true,
    },
    templateName: 'tharo_wedding_utility_v1',
    messageBodyOverride:
      'Namaste {{salutation}} {{household_name}}! To make hotel check-in seamless, please upload Guest ID Proof for attending family members: {{portal_link}}',
    quietHours: { enabled: true, startLocal: '22:00', endLocal: '07:00' },
    targetSubTab: 'households',
    resolveInitialEnabled: () => false,
  },
  {
    ruleKey: 'room_assignment_reveal',
    category: 'logistics',
    name: 'Room Assignment Reveal Alert',
    description:
      'Notifies assigned families ONLY when room visibility is set to Visible to Guests—never exposes rooms while hidden.',
    triggerType: 'room_reveal_alert',
    offsetHours: -24,
    scheduleTimeLocal: '14:00',
    audienceFilter: { rsvpStatus: 'confirmed', side: 'all' },
    templateName: 'tharo_wedding_utility_v1',
    messageBodyOverride:
      'Namaste {{salutation}} {{household_name}}! Your stay arrangements for {{couple_names}} are ready. View your room & check-in pass here: {{portal_link}}',
    quietHours: { enabled: true, startLocal: '22:00', endLocal: '07:00' },
    targetSubTab: 'rooms',
    resolveInitialEnabled: (wedding) => wedding?.rsvpConfig?.autoRoomRevealGuardEnabled !== false,
  },
  {
    ruleKey: 'daily_host_digest',
    category: 'vendors_hosts',
    name: 'Daily 8 PM Host Celebration Digest',
    description:
      'Sends a nightly RSVP, pending request, and photo moderation summary to Bride & Groom parents (side-isolated, skips quiet days).',
    triggerType: 'host_daily_digest',
    offsetHours: 0,
    scheduleTimeLocal: '20:00',
    audienceFilter: { rsvpStatus: 'all', side: 'all' },
    templateName: 'tharo_wedding_utility_v1',
    messageBodyOverride:
      'Daily Host Digest ({{wedding_title}}): Confirmed families, pending hospitality requests & photos ready for review in your Host Lounge.',
    quietHours: { enabled: false, startLocal: '22:00', endLocal: '07:00' },
    targetSubTab: 'wedding_setup',
    resolveInitialEnabled: (wedding) => Boolean(wedding?.dailyHostDigestEnabled),
  },
  {
    ruleKey: 'vendor_manifest_snapshots',
    category: 'vendors_hosts',
    name: 'Caterer Plate-Count & Hotel Desk Snapshots',
    description:
      'Dispatches zero-PII headcounts (Pure Veg, Jain, Chauvihar) and hotel check-in counts to vendors at T-24h / T-6h.',
    triggerType: 'vendor_snapshots',
    offsetHours: -24,
    scheduleTimeLocal: '09:00',
    audienceFilter: { rsvpStatus: 'confirmed', side: 'all' },
    templateName: 'tharo_wedding_utility_v1',
    messageBodyOverride:
      'Vendor Snapshot ({{wedding_title}}): Aggregate dietary headcounts and room check-in summary via read-only vendor link.',
    quietHours: { enabled: true, startLocal: '22:00', endLocal: '07:00' },
    targetSubTab: 'live_control',
    resolveInitialEnabled: (wedding) =>
      Boolean(
        wedding?.vendorSnapshots?.catererT24Enabled ||
          wedding?.vendorSnapshots?.catererT6Enabled ||
          wedding?.vendorSnapshots?.hotelDeskSnapshotsEnabled
      ),
  },
  {
    ruleKey: 'post_wedding_album_blast',
    category: 'post_wedding',
    name: 'Post-Wedding Thank-You & Album Blast',
    description:
      'Sends gratitude note with your external shared photo album link after celebrations wrap (skipped if album URL is blank) plus ID wipe reassurance.',
    triggerType: 'post_wedding_album',
    offsetHours: 12,
    scheduleTimeLocal: '11:00',
    audienceFilter: { rsvpStatus: 'confirmed', side: 'all' },
    templateName: 'tharo_wedding_utility_v1',
    messageBodyOverride:
      'Thank you {{salutation}} {{household_name}} for blessing {{couple_names}}! Relive the celebration photos here: {{album_url}} (Guest ID Proofs auto-purge on schedule).',
    quietHours: { enabled: true, startLocal: '22:00', endLocal: '07:00' },
    targetSubTab: 'retention',
    resolveInitialEnabled: () => false,
  },
];

function parseClockMinutes(hhmm?: string): number | null {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 24 || min < 0 || min > 59) {
    return null;
  }
  return (h % 24) * 60 + min;
}

export function getLocalClockInZone(
  now: Date,
  timeZone?: string
): { dateKey: string; hhmm: string; minutesOfDay: number } {
  const safeTz = String(timeZone || '').trim() || 'Asia/Kolkata';
  try {
    const dateKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    const rawTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: safeTz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    const parts = rawTime.split(':');
    const hhNum = Number(parts[0] || 0) % 24;
    const mmNum = Number(parts[1] || 0) % 60;
    const hhmm = `${String(hhNum).padStart(2, '0')}:${String(mmNum).padStart(2, '0')}`;
    return { dateKey, hhmm, minutesOfDay: hhNum * 60 + mmNum };
  } catch {
    const dateKey = now.toISOString().slice(0, 10);
    const hh = now.getUTCHours();
    const mm = now.getUTCMinutes();
    const hhmm = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    return { dateKey, hhmm, minutesOfDay: hh * 60 + mm };
  }
}

export function isWithinQuietHours(
  now: Date,
  venueTimezone?: string,
  quietHours?: { enabled?: boolean; startLocal?: string; endLocal?: string } | null
): boolean {
  if (!quietHours?.enabled) return false;
  const startMin = parseClockMinutes(quietHours.startLocal || '22:00');
  const endMin = parseClockMinutes(quietHours.endLocal || '07:00');
  if (startMin === null || endMin === null || startMin === endMin) return false;
  const { minutesOfDay } = getLocalClockInZone(now, venueTimezone);
  if (startMin < endMin) {
    return minutesOfDay >= startMin && minutesOfDay < endMin;
  }
  return minutesOfDay >= startMin || minutesOfDay < endMin;
}

function formatCoupleNames(wedding: any): string {
  const cn = wedding?.coupleNames;
  if (typeof cn === 'string' && cn.trim()) return cn.trim();
  if (cn && typeof cn === 'object') {
    const joined = [cn.partner1, cn.partner2].filter((v) => typeof v === 'string' && v.trim()).join(' & ');
    if (joined) return joined;
  }
  return wedding?.title || 'the Wedding Celebration';
}

function buildLocalScheduleDate(baseNow: Date, scheduleTimeLocal: string, venueTimezone: string, addDays = 0): Date {
  const targetMinutes = parseClockMinutes(scheduleTimeLocal) ?? 20 * 60;
  const shifted = new Date(baseNow.getTime() + addDays * 86400000);
  const clock = getLocalClockInZone(shifted, venueTimezone);
  const deltaMin = targetMinutes - clock.minutesOfDay;
  return new Date(shifted.getTime() + deltaMin * 60 * 1000);
}

export type WeddingAutomationRuleShape = {
  _id?: any;
  ruleKey?: string;
  isSystemBlueprint?: boolean;
  category?: WeddingAutomationCategory;
  name?: string;
  description?: string;
  enabled?: boolean;
  triggerType?: WeddingAutomationTriggerType;
  offsetHours?: number;
  scheduleTimeLocal?: string;
  audienceFilter?: IWeddingAutomationAudienceFilter;
  templateName?: string;
  templateLanguage?: string;
  customVariables?: Record<string, string>;
  messageBodyOverride?: string;
  quietHours?: { enabled?: boolean; startLocal?: string; endLocal?: string };
  respectOptOut?: boolean;
  respectPrivateVenues?: boolean;
  respectRoomVisibility?: boolean;
  targetSubTab?: string;
  lastRunAt?: Date | string | null;
  nextRunAt?: Date | string | null;
};

export function computeNextRunAt(
  wedding: any,
  rule: WeddingAutomationRuleShape,
  ceremonies: any[],
  now = new Date()
): Date | null {
  if (!rule.enabled) return null;
  const tz = String(wedding?.venueTimezone || 'Asia/Kolkata');
  const trigger = rule.triggerType;
  const offsetMs = Number(rule.offsetHours ?? -24) * 3600 * 1000;

  if (trigger === 'host_daily_digest' || trigger === 'custom_schedule') {
    const clockHm = rule.scheduleTimeLocal || (trigger === 'host_daily_digest' ? '20:00' : '10:00');
    const localClock = getLocalClockInZone(now, tz);
    const ranToday = rule.lastRunAt
      ? getLocalClockInZone(new Date(rule.lastRunAt), tz).dateKey === localClock.dateKey
      : false;
    if (ranToday) {
      return buildLocalScheduleDate(now, clockHm, tz, 1);
    }
    const todayTarget = buildLocalScheduleDate(now, clockHm, tz, 0);
    return todayTarget;
  }

  if (trigger === 'ceremony_briefing') {
    const specificId = rule.audienceFilter?.ceremonyId ? String(rule.audienceFilter.ceremonyId) : '';
    const candidates = (ceremonies || [])
      .filter((c) => (!specificId || String(c._id) === specificId) && c.state !== 'completed')
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    for (const c of candidates) {
      const fireAt = new Date(new Date(c.startTime).getTime() + offsetMs);
      if (rule.lastRunAt && fireAt.getTime() <= new Date(rule.lastRunAt).getTime()) {
        continue;
      }
      if (new Date(c.endTime).getTime() >= now.getTime()) {
        return fireAt;
      }
    }
    return null;
  }

  if (trigger === 'post_wedding_album') {
    const endTimes = (ceremonies || []).map((c) => new Date(c.endTime).getTime()).filter(Number.isFinite);
    const weddingEndMs = wedding?.endDate ? new Date(wedding.endDate).getTime() : now.getTime();
    const refEndMs = Math.max(weddingEndMs, ...(endTimes.length > 0 ? endTimes : [0]));
    const fireAt = new Date(refEndMs + Math.max(0, Number(rule.offsetHours ?? 12)) * 3600 * 1000);
    if (rule.lastRunAt && new Date(rule.lastRunAt).getTime() >= fireAt.getTime()) {
      return null;
    }
    return fireAt;
  }

  const startTimes = (ceremonies || []).map((c) => new Date(c.startTime).getTime()).filter(Number.isFinite);
  const weddingStartMs = wedding?.startDate ? new Date(wedding.startDate).getTime() : now.getTime();
  const refStartMs = startTimes.length > 0 ? Math.min(weddingStartMs, ...startTimes) : weddingStartMs;
  const fireAt = new Date(refStartMs + offsetMs);
  if (rule.lastRunAt) {
    const weddingEndMs = wedding?.endDate ? new Date(wedding.endDate).getTime() : weddingStartMs + 3 * 86400000;
    const nextRetry = new Date(new Date(rule.lastRunAt).getTime() + 48 * 3600 * 1000);
    if (nextRetry.getTime() <= weddingEndMs) return nextRetry;
    return null;
  }
  return fireAt;
}

export async function ensureWeddingAutomationRulesSeeded(agencyId: string, weddingId: string) {
  const Wedding = getWeddingModelDef();
  const Ceremony = getCeremonyModel();
  const Rule = getWeddingAutomationRuleModel();

  const [wedding, ceremonies] = await Promise.all([
    Wedding.findOne({ _id: weddingId, agencyId }),
    Ceremony.find({ weddingId, agencyId }).sort({ sortOrder: 1, startTime: 1 }).lean(),
  ]);
  if (!wedding) throw new Error('Wedding not found.');

  for (const bp of WEDDING_AUTOMATION_BLUEPRINTS) {
    const initialEnabled = bp.resolveInitialEnabled(wedding);
    const scheduleTimeLocal =
      bp.ruleKey === 'daily_host_digest'
        ? wedding.dailyHostDigestTime || bp.scheduleTimeLocal
        : bp.scheduleTimeLocal;
    const nextRunAt = computeNextRunAt(
      wedding,
      {
        triggerType: bp.triggerType,
        enabled: initialEnabled,
        offsetHours: bp.offsetHours,
        scheduleTimeLocal,
        audienceFilter: bp.audienceFilter,
      },
      ceremonies
    );

    await Rule.findOneAndUpdate(
      { agencyId: wedding.agencyId, weddingId: wedding._id, ruleKey: bp.ruleKey },
      {
        $setOnInsert: {
          agencyId: wedding.agencyId,
          weddingId: wedding._id,
          ruleKey: bp.ruleKey,
          isSystemBlueprint: true,
          category: bp.category,
          name: bp.name,
          description: bp.description,
          enabled: initialEnabled,
          triggerType: bp.triggerType,
          offsetHours: bp.offsetHours,
          scheduleTimeLocal,
          audienceFilter: bp.audienceFilter,
          templateName: bp.templateName,
          templateLanguage: 'en',
          customVariables: {},
          messageBodyOverride: bp.messageBodyOverride,
          quietHours: bp.quietHours,
          respectOptOut: true,
          respectPrivateVenues: true,
          respectRoomVisibility: true,
          targetSubTab: bp.targetSubTab,
          nextRunAt,
          sentCount: 0,
          skippedCount: 0,
          failedCount: 0,
        },
      },
      { upsert: true, new: true }
    );
  }

  const rules = await Rule.find({ agencyId: wedding.agencyId, weddingId: wedding._id }).sort({
    isSystemBlueprint: -1,
    createdAt: 1,
  });

  for (const r of rules) {
    if (r.enabled && !r.nextRunAt) {
      r.nextRunAt = computeNextRunAt(wedding, r, ceremonies);
      await r.save();
    }
  }

  return rules;
}

export async function syncWeddingConfigToAutomationRules(wedding: any) {
  const rules = await ensureWeddingAutomationRulesSeeded(
    String(wedding.agencyId),
    String(wedding._id)
  );
  const ceremonies = await getCeremonyModel()
    .find({ weddingId: wedding._id, agencyId: wedding.agencyId })
    .lean();

  for (const r of rules) {
    let mirrorEnabled: boolean | null = null;
    let mirrorScheduleTime: string | null = null;
    if (r.ruleKey === 'rsvp_gentle_chaser') {
      mirrorEnabled = wedding.rsvpConfig?.autoRsvpNudgeEnabled !== false;
    } else if (r.ruleKey === 'ceremony_briefing') {
      mirrorEnabled = wedding.rsvpConfig?.prepReminderEnabled !== false;
    } else if (r.ruleKey === 'room_assignment_reveal') {
      mirrorEnabled = wedding.rsvpConfig?.autoRoomRevealGuardEnabled !== false;
    } else if (r.ruleKey === 'daily_host_digest') {
      mirrorEnabled = Boolean(wedding.dailyHostDigestEnabled);
      if (wedding.dailyHostDigestTime && wedding.dailyHostDigestTime !== r.scheduleTimeLocal) {
        mirrorScheduleTime = wedding.dailyHostDigestTime;
      }
    } else if (r.ruleKey === 'vendor_manifest_snapshots') {
      mirrorEnabled = Boolean(
        wedding.vendorSnapshots?.catererT24Enabled ||
          wedding.vendorSnapshots?.catererT6Enabled ||
          wedding.vendorSnapshots?.hotelDeskSnapshotsEnabled
      );
    }

    let dirty = false;
    if (mirrorEnabled !== null && r.enabled !== mirrorEnabled) {
      r.enabled = mirrorEnabled;
      dirty = true;
    }
    if (mirrorScheduleTime !== null && r.scheduleTimeLocal !== mirrorScheduleTime) {
      r.scheduleTimeLocal = mirrorScheduleTime;
      dirty = true;
    }
    if (dirty) {
      r.nextRunAt = computeNextRunAt(wedding, r, ceremonies);
      await r.save();
    }
  }
}

export async function syncRuleChangesToWeddingConfig(wedding: any, rule: IWeddingAutomationRule) {
  let changed = false;
  if (
    rule.ruleKey === 'rsvp_gentle_chaser' ||
    rule.ruleKey === 'ceremony_briefing' ||
    rule.ruleKey === 'room_assignment_reveal'
  ) {
    const nextCfg = { ...(wedding.rsvpConfig || {}) };
    if (rule.ruleKey === 'rsvp_gentle_chaser') nextCfg.autoRsvpNudgeEnabled = Boolean(rule.enabled);
    if (rule.ruleKey === 'ceremony_briefing') nextCfg.prepReminderEnabled = Boolean(rule.enabled);
    if (rule.ruleKey === 'room_assignment_reveal') {
      nextCfg.autoRoomRevealGuardEnabled = Boolean(rule.enabled);
    }
    wedding.rsvpConfig = nextCfg;
    wedding.markModified('rsvpConfig');
    changed = true;
  } else if (rule.ruleKey === 'daily_host_digest') {
    wedding.dailyHostDigestEnabled = Boolean(rule.enabled);
    if (rule.scheduleTimeLocal && /^\d{2}:\d{2}$/.test(rule.scheduleTimeLocal)) {
      wedding.dailyHostDigestTime = rule.scheduleTimeLocal;
    }
    changed = true;
  } else if (rule.ruleKey === 'vendor_manifest_snapshots') {
    const prev = wedding.vendorSnapshots || {};
    if (!rule.enabled) {
      wedding.vendorSnapshots = {
        ...prev,
        catererT24Enabled: false,
        catererT6Enabled: false,
        hotelDeskSnapshotsEnabled: false,
      };
    } else if (!prev.catererT24Enabled && !prev.catererT6Enabled && !prev.hotelDeskSnapshotsEnabled) {
      wedding.vendorSnapshots = {
        ...prev,
        catererT24Enabled: Boolean(prev.catererPhoneE164),
        hotelDeskSnapshotsEnabled: !prev.catererPhoneE164,
      };
    }
    wedding.markModified('vendorSnapshots');
    changed = true;
  }
  if (changed) {
    await wedding.save();
  }
}

function renderRuleTemplateForHousehold(params: {
  wedding: any;
  rule: WeddingAutomationRuleShape;
  household?: any;
  ceremony?: any;
  hidePrivateVenue?: boolean;
}): string {
  const { wedding, rule, household, ceremony, hidePrivateVenue } = params;
  const coupleNames = formatCoupleNames(wedding);
  const portalUrl = household?.accessToken
    ? buildGuestPortalUrl(wedding, household.accessToken)
    : buildGuestPortalUrl(wedding, '');
  const rawVenue =
    ceremony?.usingBackupVenue && ceremony?.backupVenueName
      ? ceremony.backupVenueName
      : ceremony?.venueName || wedding?.venueName || 'Celebration Venue';
  const safeVenue = hidePrivateVenue ? 'Shared privately inside your Wedding Portal' : rawVenue;
  const tz = wedding?.venueTimezone || 'Asia/Kolkata';
  const ceremonyTime = ceremony?.startTime
    ? new Intl.DateTimeFormat('en-IN', {
        timeZone: tz,
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(ceremony.startTime))
    : 'Scheduled time';
  const albumUrl = String(wedding?.officialAlbumUrl || '').trim();

  const rawTemplate =
    String(rule.messageBodyOverride || '').trim() ||
    `Namaste {{salutation}} {{household_name}}! Update for {{couple_names}}: {{portal_link}}`;

  let rendered = rawTemplate
    .replace(/\{\{\s*salutation\s*\}\}/gi, String(household?.salutation || 'Dear').trim())
    .replace(
      /\{\{\s*household_name\s*\}\}/gi,
      String(household?.householdName || 'Guest Family').trim()
    )
    .replace(/\{\{\s*couple_names\s*\}\}/gi, coupleNames)
    .replace(/\{\{\s*wedding_title\s*\}\}/gi, String(wedding?.title || coupleNames))
    .replace(/\{\{\s*ceremony_title\s*\}\}/gi, String(ceremony?.title || 'Wedding Celebration'))
    .replace(/\{\{\s*ceremony_time\s*\}\}/gi, ceremonyTime)
    .replace(/\{\{\s*dress_code\s*\}\}/gi, String(ceremony?.dressCode || 'Festive Traditional'))
    .replace(/\{\{\s*venue_name\s*\}\}/gi, safeVenue)
    .replace(/\{\{\s*portal_link\s*\}\}/gi, portalUrl)
    .replace(/\{\{\s*album_url\s*\}\}/gi, albumUrl);

  const customVars = rule.customVariables && typeof rule.customVariables === 'object' ? rule.customVariables : {};
  for (const [k, v] of Object.entries(customVars)) {
    const cleanKey = String(k || '').replace(/[^a-zA-Z0-9_]/g, '');
    if (!cleanKey) continue;
    rendered = rendered.replace(new RegExp(`\\{\\{\\s*${cleanKey}\\s*\\}\\}`, 'gi'), String(v ?? ''));
  }

  return rendered.trim();
}

export async function previewWeddingAutomationAudience(input: {
  agencyId: string;
  weddingId: string;
  rule: WeddingAutomationRuleShape;
}): Promise<{
  matchingCount: number;
  skippedCount: number;
  skipReasons: Record<string, number>;
  targetLabel: string;
  sampleHouseholds: Array<{ _id: string; householdName: string; rsvpStatus: string; side: string; vipTier?: string }>;
  renderedSamplePreview: string;
}> {
  const Wedding = getWeddingModelDef();
  const Ceremony = getCeremonyModel();
  const Household = getHouseholdModel();
  const Room = getRoomModel();
  const WeddingUser = getWeddingUserModel();

  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId }).lean();
  if (!wedding) throw new Error('Wedding not found.');

  const [ceremonies, households, rooms, hosts] = await Promise.all([
    Ceremony.find({ weddingId: wedding._id, agencyId: wedding.agencyId })
      .sort({ sortOrder: 1, startTime: 1 })
      .lean(),
    Household.find({ weddingId: wedding._id, agencyId: wedding.agencyId }).lean(),
    Room.find({ weddingId: wedding._id, agencyId: wedding.agencyId })
      .select('_id hotelName roomNumber visibility assignedHouseholdId')
      .lean(),
    WeddingUser.find({
      agencyId: wedding.agencyId,
      role: 'host',
      isActive: { $ne: false },
      allowedWeddingIds: wedding._id,
    })
      .select('_id name phoneE164 hostSide')
      .lean(),
  ]);

  const rule = input.rule;
  const trigger = rule.triggerType;
  const filter = rule.audienceFilter || {};
  const skipReasons: Record<string, number> = {};
  const incSkip = (reason: string) => {
    skipReasons[reason] = (skipReasons[reason] || 0) + 1;
  };

  if (trigger === 'host_daily_digest') {
    const validHosts = hosts.filter((h) => Boolean(h.phoneE164));
    return {
      matchingCount: validHosts.length,
      skippedCount: hosts.length - validHosts.length,
      skipReasons: hosts.length - validHosts.length > 0 ? { missing_phone: hosts.length - validHosts.length } : {},
      targetLabel: 'Verified Family Hosts',
      sampleHouseholds: validHosts.slice(0, 5).map((h) => ({
        _id: String(h._id),
        householdName: `${h.name} (${h.hostSide || 'both'} host)`,
        rsvpStatus: 'host',
        side: h.hostSide || 'both',
      })),
      renderedSamplePreview: renderRuleTemplateForHousehold({ wedding, rule }),
    };
  }

  if (trigger === 'vendor_snapshots') {
    const targets: string[] = [];
    if (wedding.vendorSnapshots?.catererPhoneE164 && (wedding.vendorSnapshots?.catererT24Enabled || wedding.vendorSnapshots?.catererT6Enabled)) {
      targets.push('Wedding Caterer');
    }
    if (wedding.vendorSnapshots?.hotelDeskSnapshotsEnabled && (wedding.vendorSnapshots?.catererPhoneE164 || (wedding.hotelDeskLinks || []).length > 0)) {
      targets.push('Hotel Front Desk');
    }
    return {
      matchingCount: targets.length,
      skippedCount: 0,
      skipReasons: {},
      targetLabel: 'Zero-PII Vendor Endpoints',
      sampleHouseholds: targets.map((t, idx) => ({
        _id: `vendor_${idx}`,
        householdName: t,
        rsvpStatus: 'vendor',
        side: 'all',
      })),
      renderedSamplePreview: renderRuleTemplateForHousehold({ wedding, rule }),
    };
  }

  const targetCeremony =
    (filter.ceremonyId
      ? ceremonies.find((c) => String(c._id) === String(filter.ceremonyId))
      : null) ||
    ceremonies.find((c) => c.state !== 'completed') ||
    ceremonies[0] ||
    null;

  const isPrivateVenueProtected = Boolean(
    rule.respectPrivateVenues !== false &&
      ((targetCeremony && targetCeremony.isPrivate) ||
        (wedding.rsvpConfig as any)?.hidePrivateVenueDetails ||
        (wedding as any).hidePrivateVenueDetails)
  );

  // If ceremony_briefing & hidePrivateVenue -> keep venue anonymized even if ceremony is public
  const roomsByHh = new Map<string, any[]>();
  for (const r of rooms) {
    if (!r.assignedHouseholdId) continue;
    const key = String(r.assignedHouseholdId);
    const list = roomsByHh.get(key) || [];
    list.push(r);
    roomsByHh.set(key, list);
  }

  const albumBlank = trigger === 'post_wedding_album' && !String(wedding.officialAlbumUrl || '').trim();
  const matched: any[] = [];

  for (const hh of households) {
    if (hh.rsvpStatus === 'declined') {
      incSkip('declined');
      continue;
    }

    if (rule.respectOptOut !== false && hh.whatsappOptOut) {
      incSkip('opted_out');
      continue;
    }

    if (albumBlank) {
      incSkip('missing_album_url');
      continue;
    }

    if (filter.side && filter.side !== 'all') {
      if (filter.side === 'vip') {
        if (hh.vipTier !== 'vip' && hh.vipTier !== 'vvip') continue;
      } else if (hh.side !== filter.side && hh.side !== 'both') {
        continue;
      }
    }

    if (filter.vipOnly && hh.vipTier !== 'vip' && hh.vipTier !== 'vvip') continue;

    const rsvpFilter = filter.rsvpStatus || 'all';
    if (rsvpFilter === 'pending' && hh.rsvpStatus !== 'pending') continue;
    if (rsvpFilter === 'maybe' && hh.rsvpStatus !== 'maybe') continue;
    if (
      rsvpFilter === 'confirmed' &&
      hh.rsvpStatus !== 'confirmed' &&
      hh.rsvpStatus !== 'partial'
    ) {
      continue;
    }

    const members = Array.isArray(hh.members) ? hh.members : [];

    if (filter.outstationOnly || trigger === 'missing_travel_nudge') {
      if (hh.guestOrigin === 'local' && hh.needsPickup !== 'yes') continue;
    }

    if (filter.missingTravel || trigger === 'missing_travel_nudge') {
      const hasAnyLeg = members.some((m: any) => Array.isArray(m.travelLegs) && m.travelLegs.length > 0);
      if (hasAnyLeg) continue;
    }

    if (filter.missingId || trigger === 'missing_id_nudge') {
      const staysAtHotel =
        hh.needsRoom === 'yes' || hh.guestOrigin !== 'local' || (roomsByHh.get(String(hh._id)) || []).length > 0;
      if (!staysAtHotel) continue;
      const attendingMembers = members.filter((m: any) =>
        (m.ceremonyRsvps || []).some((r: any) => r.status === 'attending')
      );
      const checkMembers = attendingMembers.length > 0 ? attendingMembers : members;
      const anyMissingId = checkMembers.some((m: any) => !m.idDocKey);
      if (!anyMissingId) continue;
    }

    if (trigger === 'ceremony_briefing' && targetCeremony) {
      const invited = members.some((m: any) =>
        (m.invitedCeremonyIds || []).some((cid: any) => String(cid) === String(targetCeremony._id))
      );
      if (!invited) {
        incSkip('uninvited_ceremony');
        continue;
      }
    }

    if (trigger === 'room_reveal_alert') {
      const hhRooms = roomsByHh.get(String(hh._id)) || [];
      if (hhRooms.length === 0) continue;
      const hasVisibleRoom = hhRooms.some(
        (r: any) => r.visibility === 'published' || r.visibility === 'checked_in'
      );
      if (!hasVisibleRoom && rule.respectRoomVisibility !== false) {
        incSkip('room_visibility_off');
        continue;
      }
    }

    const recipients = resolveHouseholdWhatsAppRecipients(hh, {
      defaultCountry: resolveCountryIso2(wedding.venueCountry),
    });
    if (recipients.length === 0) {
      incSkip('missing_phone');
      continue;
    }

    matched.push(hh);
  }

  const skippedCount = Object.values(skipReasons).reduce((s, n) => s + Number(n || 0), 0);
  return {
    matchingCount: matched.length,
    skippedCount,
    skipReasons,
    targetLabel: 'Eligible Households',
    sampleHouseholds: matched.slice(0, 5).map((h) => ({
      _id: String(h._id),
      householdName: h.householdName,
      rsvpStatus: h.rsvpStatus,
      side: h.side,
      vipTier: h.vipTier,
    })),
    renderedSamplePreview: renderRuleTemplateForHousehold({
      wedding,
      rule,
      household: matched[0] || households[0] || null,
      ceremony: targetCeremony,
      hidePrivateVenue: isPrivateVenueProtected,
    }),
  };
}

export async function executeWeddingAutomationRule(input: {
  wedding: any;
  agency: any;
  rule: IWeddingAutomationRule;
  now?: Date;
  triggeredBy?: 'scheduler' | 'manual_sync' | 'test_send';
  forceRun?: boolean;
}) {
  const { wedding, agency, rule } = input;
  const now = input.now || new Date();
  const triggeredBy = input.triggeredBy || 'scheduler';
  const tz = wedding.venueTimezone || 'Asia/Kolkata';
  const { dateKey } = getLocalClockInZone(now, tz);
  const RunLog = getWeddingAutomationRunLogModel();
  const Ceremony = getCeremonyModel();
  const Household = getHouseholdModel();
  const Room = getRoomModel();
  const MessageJob = getMessageJobModel();

  const ceremonies = await Ceremony.find({ weddingId: wedding._id, agencyId: wedding.agencyId })
    .sort({ sortOrder: 1, startTime: 1 })
    .lean();

  const preview = await previewWeddingAutomationAudience({
    agencyId: String(wedding.agencyId),
    weddingId: String(wedding._id),
    rule,
  });

  const runWindowKey =
    rule.triggerType === 'post_wedding_album'
      ? `post_album:${String(wedding._id)}`
      : `${dateKey}:${rule.ruleKey}:${rule.offsetHours}`;

  const effectiveSender = resolveEffectiveWabaForWedding(agency, wedding);
  if (effectiveSender.connectionStatus === 'offboarded_reconnecting') {
    const skippedReasons = { ...preview.skipReasons, sender_offboarded: preview.matchingCount };
    const log = await RunLog.create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      ruleId: rule._id,
      ruleKey: rule.ruleKey,
      ruleName: rule.name,
      runWindowKey,
      triggeredBy,
      triggeredAt: now,
      status: 'skipped',
      targetedCount: preview.matchingCount + preview.skippedCount,
      sentCount: 0,
      skippedCount: preview.matchingCount + preview.skippedCount,
      failedCount: 0,
      skipReasons: skippedReasons,
      sampleRecipients: [],
      errorSummary: 'WhatsApp sender temporarily offboarded — paused until reconnected.',
    });
    rule.lastRunAt = now;
    rule.skippedCount += preview.matchingCount + preview.skippedCount;
    await rule.save();
    return { status: 'skipped' as const, sentCount: 0, skippedCount: preview.matchingCount, log };
  }

  if (triggeredBy !== 'test_send' && isWithinQuietHours(now, tz, rule.quietHours)) {
    const skippedReasons = { ...preview.skipReasons, quiet_hours: Math.max(1, preview.matchingCount) };
    const totalSkipped = preview.matchingCount + preview.skippedCount;
    const log = await RunLog.create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      ruleId: rule._id,
      ruleKey: rule.ruleKey,
      ruleName: rule.name,
      runWindowKey,
      triggeredBy,
      triggeredAt: now,
      status: 'skipped',
      targetedCount: totalSkipped,
      sentCount: 0,
      skippedCount: totalSkipped,
      failedCount: 0,
      skipReasons: skippedReasons,
      sampleRecipients: [],
      errorSummary: `Quiet hours active (${rule.quietHours?.startLocal || '22:00'}–${rule.quietHours?.endLocal || '07:00'} ${tz}).`,
    });
    return { status: 'skipped' as const, sentCount: 0, skippedCount: totalSkipped, log };
  }

  if (rule.triggerType === 'host_daily_digest') {
    const sweep = await runDailyHostDigestSweep(now, {
      weddingId: String(wedding._id),
      force: Boolean(input.forceRun),
    });
    const log = await RunLog.create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      ruleId: rule._id,
      ruleKey: rule.ruleKey,
      ruleName: rule.name,
      runWindowKey,
      triggeredBy,
      triggeredAt: now,
      status: sweep.digestsQueued > 0 ? 'completed' : 'skipped',
      targetedCount: preview.matchingCount,
      sentCount: sweep.digestsQueued,
      skippedCount: sweep.skippedZeroDelta,
      failedCount: 0,
      skipReasons: sweep.skippedZeroDelta > 0 ? { zero_delta: sweep.skippedZeroDelta } : {},
      sampleRecipients: preview.sampleHouseholds.map((s) => s.householdName),
    });
    rule.lastRunAt = now;
    rule.nextRunAt = computeNextRunAt(wedding, rule, ceremonies, now);
    rule.sentCount += sweep.digestsQueued;
    rule.skippedCount += sweep.skippedZeroDelta;
    await rule.save();
    return { status: log.status, sentCount: sweep.digestsQueued, skippedCount: sweep.skippedZeroDelta, log };
  }

  if (rule.triggerType === 'vendor_snapshots') {
    let sentSnap = 0;
    const snapErrs: string[] = [];
    const vs = wedding.vendorSnapshots || {};
    if (vs.catererPhoneE164 && vs.catererT24Enabled) {
      try {
        await triggerVendorSnapshotDispatch({
          agencyId: String(wedding.agencyId),
          weddingId: String(wedding._id),
          target: 'caterer_t24',
        });
        sentSnap += 1;
      } catch (e: any) {
        snapErrs.push(e?.message || 'caterer_t24 failed');
      }
    }
    if (vs.catererPhoneE164 && vs.catererT6Enabled) {
      try {
        await triggerVendorSnapshotDispatch({
          agencyId: String(wedding.agencyId),
          weddingId: String(wedding._id),
          target: 'caterer_t6',
        });
        sentSnap += 1;
      } catch (e: any) {
        snapErrs.push(e?.message || 'caterer_t6 failed');
      }
    }
    if (vs.hotelDeskSnapshotsEnabled && vs.catererPhoneE164) {
      try {
        await triggerVendorSnapshotDispatch({
          agencyId: String(wedding.agencyId),
          weddingId: String(wedding._id),
          target: 'hotel_desk_t24',
        });
        sentSnap += 1;
      } catch (e: any) {
        snapErrs.push(e?.message || 'hotel_desk_t24 failed');
      }
    }

    const log = await RunLog.create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      ruleId: rule._id,
      ruleKey: rule.ruleKey,
      ruleName: rule.name,
      runWindowKey,
      triggeredBy,
      triggeredAt: now,
      status: snapErrs.length > 0 && sentSnap === 0 ? 'failed' : sentSnap > 0 ? 'completed' : 'skipped',
      targetedCount: sentSnap + snapErrs.length,
      sentCount: sentSnap,
      skippedCount: sentSnap === 0 && snapErrs.length === 0 ? 1 : 0,
      failedCount: snapErrs.length,
      skipReasons: sentSnap === 0 && snapErrs.length === 0 ? { vendor_phone_unset: 1 } : {},
      sampleRecipients: preview.sampleHouseholds.map((s) => s.householdName),
      errorSummary: snapErrs.join('; ').slice(0, 400),
    });
    rule.lastRunAt = now;
    rule.nextRunAt = computeNextRunAt(wedding, rule, ceremonies, now);
    rule.sentCount += sentSnap;
    rule.failedCount += snapErrs.length;
    await rule.save();
    return { status: log.status, sentCount: sentSnap, skippedCount: log.skippedCount, log };
  }

  // Household-targeted rules (with per-(rule, household, phone, window) idempotency)
  const [households, rooms] = await Promise.all([
    Household.find({ weddingId: wedding._id, agencyId: wedding.agencyId }).lean(),
    Room.find({ weddingId: wedding._id, agencyId: wedding.agencyId })
      .select('_id visibility assignedHouseholdId')
      .lean(),
  ]);

  const targetCeremony =
    (rule.audienceFilter?.ceremonyId
      ? ceremonies.find((c) => String(c._id) === String(rule.audienceFilter.ceremonyId))
      : null) ||
    ceremonies.find((c) => c.state !== 'completed') ||
    ceremonies[0] ||
    null;

  const isPrivateVenueProtected = Boolean(
    rule.respectPrivateVenues !== false &&
      ((targetCeremony && targetCeremony.isPrivate) ||
        (wedding.rsvpConfig as any)?.hidePrivateVenueDetails ||
        (wedding as any).hidePrivateVenueDetails)
  );

  const hhIdsEligible = new Set(preview.sampleHouseholds.map((s) => String(s._id)));
  // Re-evaluate full eligible set directly (not just top-5 preview slice)
  const roomsByHh = new Map<string, any[]>();
  for (const r of rooms) {
    if (!r.assignedHouseholdId) continue;
    const key = String(r.assignedHouseholdId);
    const arr = roomsByHh.get(key) || [];
    arr.push(r);
    roomsByHh.set(key, arr);
  }
  void hhIdsEligible;

  let queuedJobs = 0;
  let dupSkipped = 0;
  const skipReasons: Record<string, number> = { ...preview.skipReasons };
  const sampleRecipients: string[] = [];
  const defaultCountry = resolveCountryIso2(wedding.venueCountry);
  const albumBlank =
    rule.triggerType === 'post_wedding_album' && !String(wedding.officialAlbumUrl || '').trim();

  for (const hh of households) {
    if (hh.rsvpStatus === 'declined') continue;
    if (rule.respectOptOut !== false && hh.whatsappOptOut) continue;
    if (albumBlank) continue;

    const filter = rule.audienceFilter || {};
    if (filter.side && filter.side !== 'all') {
      if (filter.side === 'vip') {
        if (hh.vipTier !== 'vip' && hh.vipTier !== 'vvip') continue;
      } else if (hh.side !== filter.side && hh.side !== 'both') {
        continue;
      }
    }
    if (filter.vipOnly && hh.vipTier !== 'vip' && hh.vipTier !== 'vvip') continue;
    const rsvpFilter = filter.rsvpStatus || 'all';
    if (rsvpFilter === 'pending' && hh.rsvpStatus !== 'pending') continue;
    if (rsvpFilter === 'maybe' && hh.rsvpStatus !== 'maybe') continue;
    if (
      rsvpFilter === 'confirmed' &&
      hh.rsvpStatus !== 'confirmed' &&
      hh.rsvpStatus !== 'partial'
    ) {
      continue;
    }

    const members = Array.isArray(hh.members) ? hh.members : [];
    if (filter.outstationOnly || rule.triggerType === 'missing_travel_nudge') {
      if (hh.guestOrigin === 'local' && hh.needsPickup !== 'yes') continue;
    }
    if (filter.missingTravel || rule.triggerType === 'missing_travel_nudge') {
      const hasLeg = members.some((m: any) => Array.isArray(m.travelLegs) && m.travelLegs.length > 0);
      if (hasLeg) continue;
    }
    if (filter.missingId || rule.triggerType === 'missing_id_nudge') {
      const staysAtHotel =
        hh.needsRoom === 'yes' || hh.guestOrigin !== 'local' || (roomsByHh.get(String(hh._id)) || []).length > 0;
      if (!staysAtHotel) continue;
      const attending = members.filter((m: any) =>
        (m.ceremonyRsvps || []).some((r: any) => r.status === 'attending')
      );
      const checkMembers = attending.length > 0 ? attending : members;
      if (!checkMembers.some((m: any) => !m.idDocKey)) continue;
    }
    if (rule.triggerType === 'ceremony_briefing' && targetCeremony) {
      const invited = members.some((m: any) =>
        (m.invitedCeremonyIds || []).some((cid: any) => String(cid) === String(targetCeremony._id))
      );
      if (!invited) continue;
    }
    if (rule.triggerType === 'room_reveal_alert') {
      const hhRooms = roomsByHh.get(String(hh._id)) || [];
      if (hhRooms.length === 0) continue;
      const hasVisible = hhRooms.some(
        (r: any) => r.visibility === 'published' || r.visibility === 'checked_in'
      );
      if (!hasVisible && rule.respectRoomVisibility !== false) continue;
    }

    const recipients = resolveHouseholdWhatsAppRecipients(hh, { defaultCountry });
    if (recipients.length === 0) continue;

    const renderedBody = renderRuleTemplateForHousehold({
      wedding,
      rule,
      household: hh,
      ceremony: targetCeremony,
      hidePrivateVenue: isPrivateVenueProtected,
    });
    const portalLink = buildGuestPortalUrl(wedding, hh.accessToken);

    for (const rec of recipients) {
      const idem = `auto_rule:${String(rule._id)}:${String(hh._id)}:${rec.phoneE164}:${runWindowKey}`;
      const alreadyQueued = await MessageJob.exists({ idempotencyKey: idem });
      if (alreadyQueued) {
        dupSkipped += 1;
        continue;
      }
      try {
        await MessageJob.create({
          agencyId: wedding.agencyId,
          weddingId: wedding._id,
          householdId: hh._id,
          ...(rec.memberId && !rec.isPrimary ? { memberId: rec.memberId } : {}),
          ...(targetCeremony && rule.triggerType === 'ceremony_briefing'
            ? { ceremonyId: targetCeremony._id }
            : {}),
          recipientPhoneE164: rec.phoneE164,
          recipientName: rec.recipientName || hh.householdName,
          idempotencyKey: idem,
          triggerType: 'auto',
          autoStage: 'automation_rule',
          templateCategory: 'utility_template',
          templateName: rule.templateName || 'tharo_wedding_utility_v1',
          resolvedBody: renderedBody,
          templateVariables: [renderedBody],
          portalLink,
          scheduledFor: now,
          priority: 3,
          status: 'queued',
          isDemoSimulated: Boolean(wedding.isDemo),
        });
        queuedJobs += 1;
        if (sampleRecipients.length < 5) {
          sampleRecipients.push(hh.householdName);
        }
      } catch (err: any) {
        if (err?.code === 11000) {
          dupSkipped += 1;
        } else {
          throw err;
        }
      }
    }
  }

  if (dupSkipped > 0) {
    skipReasons.already_sent_idempotent = (skipReasons.already_sent_idempotent || 0) + dupSkipped;
  }

  if (queuedJobs > 0) {
    await dispatchDueWeddingMessageJobs(Math.max(25, queuedJobs), String(wedding._id)).catch(() => null);
  }

  const totalSkipped = Object.values(skipReasons).reduce((s, n) => s + Number(n || 0), 0);
  const runStatus =
    queuedJobs > 0 ? 'completed' : totalSkipped > 0 ? 'skipped' : 'completed';

  const log = await RunLog.create({
    agencyId: wedding.agencyId,
    weddingId: wedding._id,
    ruleId: rule._id,
    ruleKey: rule.ruleKey,
    ruleName: rule.name,
    runWindowKey,
    triggeredBy,
    triggeredAt: now,
    status: runStatus,
    targetedCount: queuedJobs + totalSkipped,
    sentCount: queuedJobs,
    skippedCount: totalSkipped,
    failedCount: 0,
    skipReasons,
    sampleRecipients,
  });

  rule.lastRunAt = now;
  rule.nextRunAt = computeNextRunAt(wedding, rule, ceremonies, now);
  rule.sentCount += queuedJobs;
  rule.skippedCount += totalSkipped;
  await rule.save();

  return { status: runStatus, sentCount: queuedJobs, skippedCount: totalSkipped, log };
}

export async function sendWeddingAutomationTestPreview(input: {
  agencyId: string;
  weddingId: string;
  ruleId: string;
  targetPhone: string;
  plannerName?: string;
}) {
  const Wedding = getWeddingModelDef();
  const Rule = getWeddingAutomationRuleModel();
  const RunLog = getWeddingAutomationRunLogModel();
  const MessageJob = getMessageJobModel();

  const [wedding, rule] = await Promise.all([
    Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId }).lean(),
    Rule.findOne({ _id: input.ruleId, weddingId: input.weddingId, agencyId: input.agencyId }).lean(),
  ]);
  if (!wedding) throw new Error('Wedding not found.');
  if (!rule) throw new Error('Automation rule not found.');

  const country = resolveCountryIso2(wedding.venueCountry);
  const phoneE164 = normalizeToE164(input.targetPhone, country);
  if (!phoneE164) {
    const err: any = new Error('Enter a valid WhatsApp phone number (e.g. +9198...) for test preview.');
    err.status = 400;
    throw err;
  }

  const preview = await previewWeddingAutomationAudience({
    agencyId: String(wedding.agencyId),
    weddingId: String(wedding._id),
    rule,
  });

  const renderedBody = `[TEST PREVIEW — ${rule.name}] ${preview.renderedSamplePreview}`;
  await MessageJob.create({
    agencyId: wedding.agencyId,
    weddingId: wedding._id,
    recipientPhoneE164: phoneE164,
    recipientName: input.plannerName || 'Planner Preview',
    idempotencyKey: `auto_test:${String(rule._id)}:${phoneE164}:${Date.now()}:${generateUrlToken(3)}`,
    triggerType: 'manual_custom',
    autoStage: 'automation_rule',
    templateCategory: 'utility_template',
    templateName: rule.templateName || 'tharo_wedding_utility_v1',
    resolvedBody: renderedBody,
    templateVariables: [renderedBody],
    portalLink: buildGuestPortalUrl(wedding, ''),
    scheduledFor: new Date(),
    priority: 1,
    status: 'queued',
    isDemoSimulated: Boolean(wedding.isDemo),
  });

  await dispatchDueWeddingMessageJobs(5, String(wedding._id)).catch(() => null);

  await RunLog.create({
    agencyId: wedding.agencyId,
    weddingId: wedding._id,
    ruleId: rule._id,
    ruleKey: rule.ruleKey,
    ruleName: rule.name,
    runWindowKey: `test:${Date.now()}`,
    triggeredBy: 'test_send',
    triggeredAt: new Date(),
    status: 'completed',
    targetedCount: 1,
    sentCount: 1,
    skippedCount: 0,
    failedCount: 0,
    skipReasons: {},
    sampleRecipients: [phoneE164],
  });

  return {
    sent: true,
    recipientPhoneE164: phoneE164,
    renderedBody,
  };
}

export async function runWeddingAutomationSweep(
  now = new Date(),
  opts?: { weddingId?: string; force?: boolean }
): Promise<{ scannedRules: number; sentCount: number; skippedCount: number; failedCount: number }> {
  const lockKey = opts?.weddingId ? `wed:auto:sweep:${opts.weddingId}` : 'wed:auto:sweep';
  const lockToken = await acquireLock(lockKey, 50).catch(() => 'nolock');
  if (!lockToken) {
    return { scannedRules: 0, sentCount: 0, skippedCount: 0, failedCount: 0 };
  }

  try {
    const Rule = getWeddingAutomationRuleModel();
    const Wedding = getWeddingModelDef();
    const Agency = getWeddingAgencyModel();

    if (opts?.weddingId && Types.ObjectId.isValid(opts.weddingId)) {
      const wed = await Wedding.findById(opts.weddingId).select('_id agencyId').lean();
      if (wed) {
        await ensureWeddingAutomationRulesSeeded(String(wed.agencyId), String(wed._id)).catch(() => null);
      }
    }

    const query: Record<string, any> = {
      enabled: true,
      ...(opts?.weddingId && Types.ObjectId.isValid(opts.weddingId)
        ? { weddingId: new Types.ObjectId(opts.weddingId) }
        : {}),
      ...(opts?.force ? {} : { nextRunAt: { $ne: null, $lte: now } }),
    };

    const dueRules = await Rule.find(query).limit(100);
    let scannedRules = 0;
    let sentCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const rule of dueRules) {
      const [wedding, agency] = await Promise.all([
        Wedding.findOne({ _id: rule.weddingId, agencyId: rule.agencyId }),
        Agency.findById(rule.agencyId).lean(),
      ]);
      if (!wedding) continue;
      if (!opts?.weddingId && (wedding.isDemo || wedding.status === 'archived')) continue;

      scannedRules += 1;
      try {
        const res = await executeWeddingAutomationRule({
          wedding,
          agency,
          rule,
          now,
          triggeredBy: 'scheduler',
          forceRun: Boolean(opts?.force),
        });
        sentCount += res.sentCount;
        skippedCount += res.skippedCount;
        await emitWeddingDomainEvent({
          agencyId: String(wedding.agencyId),
          weddingId: String(wedding._id),
          eventName: 'automation.executed',
          audience: 'planner',
          data: {
            ruleId: String(rule._id),
            ruleKey: rule.ruleKey,
            status: res.status,
            sentCount: res.sentCount,
            skippedCount: res.skippedCount,
          },
        }).catch(() => null);
      } catch (err: any) {
        failedCount += 1;
        rule.failedCount += 1;
        await rule.save().catch(() => null);
        await getWeddingAutomationRunLogModel()
          .create({
            agencyId: wedding.agencyId,
            weddingId: wedding._id,
            ruleId: rule._id,
            ruleKey: rule.ruleKey,
            ruleName: rule.name,
            runWindowKey: `${getLocalClockInZone(now, wedding.venueTimezone).dateKey}:error`,
            triggeredBy: 'scheduler',
            triggeredAt: now,
            status: 'failed',
            targetedCount: 0,
            sentCount: 0,
            skippedCount: 0,
            failedCount: 1,
            skipReasons: {},
            sampleRecipients: [],
            errorSummary: String(err?.message || 'Automation run error').slice(0, 400),
          })
          .catch(() => null);
      }
    }

    return { scannedRules, sentCount, skippedCount, failedCount };
  } finally {
    if (lockToken !== 'nolock') {
      await releaseLock(lockKey, lockToken).catch(() => null);
    }
  }
}
