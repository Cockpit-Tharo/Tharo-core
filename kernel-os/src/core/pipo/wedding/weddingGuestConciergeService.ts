import { GoogleGenAI } from '@google/genai';
import { Types } from 'mongoose';
import getWeddingModelDef from '../../../wedding/models/Wedding';
import getHouseholdModel from '../../../wedding/models/Household';
import getCeremonyModel from '../../../wedding/models/Ceremony';
import getRoomModel from '../../../wedding/models/Room';
import getTravelBatchModel from '../../../wedding/models/TravelBatch';
import getMessageJobModel from '../../../wedding/models/MessageJob';
import getActivityLogModel from '../../../wedding/models/ActivityLog';
import { emitWeddingDomainEvent } from '../../../wedding/adapters/events/WeddingEventBus';
import { recomputeHouseholdRsvpStatusFromMembers } from '../../../wedding/services/householdImportExportService';
import {
  buildGuestPortalUrl,
  dispatchDueWeddingMessageJobs,
  syncHouseholdPrepReminders,
} from '../../../wedding/services/messagingOrchestrator';
import { isWithinQuietHours } from '../../../wedding/services/weddingAutomationService';
import { recordWeddingAiUsage } from '../../../wedding/models/WeddingAiUsageLedger';

export type WeddingCulturalTone =
  | 'warm_en'
  | 'marwari_en'
  | 'jain_en'
  | 'gujarati_en'
  | 'punjabi_en'
  | 'hi';

export interface WeddingGuestConciergeInboundInput {
  agencyId: string;
  weddingId: string;
  householdId: string;
  memberId?: string | null;
  fromPhoneE164: string;
  replyId?: string | null;
  wamid: string;
  textBody: string;
  replyType: string;
  receivedAt?: Date;
}

export interface WeddingGuestConciergeOutcome {
  handled: boolean;
  reason: string;
  handedOffToHuman?: boolean;
  rsvpUpdated?: boolean;
  replyJobQueued?: boolean;
  replyText?: string;
}

const OPT_OUT_STOP_REGEX = /^\s*(stop|unsubscribe|opt[\s-]?out|cancel messages|do not message)\s*[.!]?$/i;

const EXPLICIT_HUMAN_HANDOFF_REGEX =
  /(\btalk to (a )?human\b|\bspeak to (a )?(human|person|planner|manager|someone|team)\b|\bhuman\b|\bagent\b|\bplanner\b|\breal person\b|\bcall me\b|\bphone call\b|\bmanager se baat\b|\bteam se baat\b|\bcomplaint\b|\bunhappy\b|\bangry\b|\bfrustrat\w*\b|\bdisappoint\w*\b|\bबात करनी\b|\bइंसान\b|\bप्लैनर\b|\bकॉल\b)/i;

const URGENT_EXCEPTION_HANDOFF_REGEX =
  /(\broom change\b|\bchange (my |our )?room\b|\bupgrade (my |our )?room\b|\bextra room\b|\badd (\+?1|another|extra) (guest|person|member|seat)\b|\bplus one\b|\b\+1\b|\burgent\b|\bemergency\b|\bmedical\b|\bambulance\b|\bhospital\b|\bwheelchair\b|\bsevere allerg\w*\b)/i;

const OFF_TOPIC_REGEX =
  /(\bbitcoin\b|\bcrypto\b|\bstock market\b|\bnifty\b|\bsensex\b|\bpython code\b|\bjavascript\b|\breact\b|\belection\b|\bpresident\b|\bprime minister\b|\bcricket score\b|\bweather in (new york|london|tokyo)\b|\bwrite an essay\b|\bpoem about cats\b|\brecipe for pizza\b)/i;

const WEDDING_RELEVANCE_REGEX =
  /(\bhaldi\b|\bmehendi\b|\bmehndi\b|\bsangeet\b|\bphera\w*\b|\breception\b|\bceremon\w*\b|\bvenue\b|\blocation\b|\bmap\b|\bdress\b|\battire\b|\btiming\b|\btime\b|\bschedule\b|\brsvp\b|\battending\b|\bdecline\b|\bcount us\b|\bjain\b|\bveg\b|\bchauvihar\b|\bfood\b|\bdiet\b|\broom\b|\bhotel\b|\bstay\b|\bcheck[\s-]?in\b|\bpickup\b|\bairport\b|\btrain\b|\bflight\b|\bdriver\b|\bshuttle\b|\bportal\b|\blink\b|\binvite\b|\bwedding\b|\bshadi\b|\bshaadi\b|\bnamaste\b|\bhi\b|\bhello\b|\bjai jinendra\b|\bkhamma ghani\b|\bsat sri akal\b|\bjai shri krishna\b|\bकार्यक्रम\b|\bसमय\b|\bहोटल\b|\bकमरा\b|\bपिकअप\b)/i;

function formatCoupleNames(wedding: any): string {
  const cn = wedding?.coupleNames;
  if (cn && typeof cn === 'object') {
    const joined = [cn.partner1, cn.partner2]
      .filter((v) => typeof v === 'string' && v.trim())
      .join(' & ');
    if (joined) return joined;
  }
  return wedding?.title || 'the wedding';
}

function getToneGreeting(tone: WeddingCulturalTone | undefined, salutation: string, householdName: string): string {
  const familyLabel = `${salutation ? `${salutation} ` : ''}${householdName}`.trim();
  switch (tone) {
    case 'marwari_en':
      return `Khamma Ghani ${familyLabel}!`;
    case 'jain_en':
      return `Jai Jinendra ${familyLabel}!`;
    case 'gujarati_en':
      return `Jai Shri Krishna ${familyLabel}!`;
    case 'punjabi_en':
      return `Sat Sri Akal ${familyLabel}!`;
    case 'hi':
      return `नमस्ते ${familyLabel}!`;
    default:
      return `Namaste ${familyLabel}!`;
  }
}

function formatInTimezone(dateValue: Date | string | undefined, tz: string): string {
  if (!dateValue) return 'time TBC';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: tz || 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(dateValue));
  } catch {
    return new Date(dateValue).toISOString();
  }
}

/**
 * Permanently switches a household chat thread to `Human` mode (ZERO auto-resume / ZERO cooldown).
 * Pipo stays completely silent on this household thread until a Planner/Host manually switches back.
 */
export async function handOffHouseholdToHuman(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  reason: string;
  actorRole?: 'planner' | 'host' | 'system';
  actorName?: string;
  urgentAlert?: boolean;
}) {
  const cleanReason = String(input.reason || 'Manual handoff').trim().slice(0, 240);
  const now = new Date();
  const Household = getHouseholdModel();
  const updated = await Household.findOneAndUpdate(
    {
      _id: input.householdId,
      agencyId: input.agencyId,
      weddingId: input.weddingId,
    },
    {
      $set: {
        pipoChatMode: 'human',
        pipoHandedOffReason: cleanReason,
        pipoHandedOffAt: now,
      },
    },
    { new: true }
  ).lean();

  if (!updated) return null;

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'chat.pipo_mode_changed',
    audience: 'planner',
    data: {
      householdId: String(updated._id),
      householdName: updated.householdName,
      pipoChatMode: 'human',
      reason: cleanReason,
      handedOffAt: now.toISOString(),
      urgentAlert: Boolean(input.urgentAlert),
    },
    activity: {
      actorRole: input.actorRole || 'system',
      actorName: input.actorName || 'Pipo Guest Concierge',
      summary: `${updated.householdName} switched to Human mode (${cleanReason})`,
      entityType: 'household',
      entityId: String(updated._id),
      hostVisible: false,
    },
  }).catch(() => null);

  return updated;
}

async function queueAndDispatchConciergeReply(input: {
  wedding: any;
  household: any;
  fromPhoneE164: string;
  wamid: string;
  replyText: string;
}): Promise<boolean> {
  const MessageJob = getMessageJobModel();
  const portalUrl = buildGuestPortalUrl(input.wedding, input.household.accessToken);
  try {
    await MessageJob.create({
      agencyId: input.wedding.agencyId,
      weddingId: input.wedding._id,
      householdId: input.household._id,
      recipientPhoneE164: input.fromPhoneE164,
      recipientName: `${input.household.salutation ? `${input.household.salutation} ` : ''}${input.household.householdName}`.trim(),
      idempotencyKey: `pipo_concierge:${String(input.wedding._id)}:${String(input.household._id)}:${input.wamid}`,
      triggerType: 'manual_custom',
      autoStage: 'pipo_concierge',
      templateCategory: 'service_24h',
      resolvedBody: input.replyText,
      templateVariables: [],
      portalLink: portalUrl,
      replyToWamid: input.wamid,
      scheduledFor: new Date(),
      priority: 1,
      status: 'queued',
      isDemoSimulated: Boolean(input.wedding.isDemo),
    });
  } catch (err: any) {
    if (err?.code === 11000) return false;
    throw err;
  }

  await dispatchDueWeddingMessageJobs(10, String(input.wedding._id)).catch(() => null);
  return true;
}

async function tryApplyBoundedInChatRsvpUpdate(input: {
  wedding: any;
  household: any;
  allCeremonies: any[];
  visibleCeremonies: any[];
  rawText: string;
}): Promise<{ updated: boolean; summaryText?: string }> {
  if (input.wedding?.pipoConfig?.allowGuestRsvpUpdates === false) {
    return { updated: false };
  }

  const lower = input.rawText.toLowerCase();
  const wantsAttend =
    /\b(we will attend|we are attending|attending|confirm rsvp|confirm attendance|count us in|coming to|will join|rsvp yes|haan hum aayenge)\b/i.test(
      lower
    );
  const wantsDecline =
    /\b(cannot make it|can'?t make it|unable to attend|declining|decline rsvp|not coming|count us out|won'?t be able)\b/i.test(
      lower
    );
  const wantsJain = /\bjain\b/i.test(lower);
  const wantsVeg = /\bpure veg\b|\bvegetarian\b/i.test(lower);

  if (!wantsAttend && !wantsDecline && !wantsJain && !wantsVeg) {
    return { updated: false };
  }

  // Strictly match ONLY ceremonies present in `visibleCeremonies` (already privacy & invitation scoped!)
  const mentionedCeremonies = input.visibleCeremonies.filter((c) => {
    const titleLower = String(c.title || '').toLowerCase();
    const phaseLower = String(c.phaseKey || '').toLowerCase();
    return (
      (titleLower && lower.includes(titleLower)) ||
      (phaseLower && phaseLower !== 'custom' && lower.includes(phaseLower))
    );
  });

  const explicitCeremonyWordMentioned =
    /\b(haldi|mehendi|mehndi|sangeet|phera\w*|reception|cocktail|baraat|welcome dinner|after[\s-]?party)\b/i.test(
      lower
    );

  const hh = input.household;
  let changed = false;

  if ((wantsAttend || wantsDecline) && !(explicitCeremonyWordMentioned && mentionedCeremonies.length === 0)) {
    const nextStatus = wantsDecline ? 'declined' : 'attending';
    const targetIds = new Set(mentionedCeremonies.map((c) => String(c._id)));

    for (const member of hh.members || []) {
      const invitedSet = new Set<string>((member.invitedCeremonyIds || []).map(String));
      const allowedTargetIds: Set<string> =
        targetIds.size > 0
          ? new Set<string>([...targetIds].filter((cid) => invitedSet.has(cid)))
          : invitedSet;

      if (allowedTargetIds.size === 0) continue;
      if (!Array.isArray(member.ceremonyRsvps)) member.ceremonyRsvps = [];

      for (const cidStr of allowedTargetIds) {
        const existing = member.ceremonyRsvps.find((r: any) => String(r.ceremonyId) === cidStr);
        if (existing) {
          existing.status = nextStatus;
        } else {
          member.ceremonyRsvps.push({
            ceremonyId: new Types.ObjectId(cidStr),
            status: nextStatus,
          });
        }
        changed = true;
      }
    }
  }

  if (wantsJain || wantsVeg) {
    const tag = wantsJain ? 'Jain' : 'Vegetarian';
    for (const member of hh.members || []) {
      const existingTags: string[] = Array.isArray(member.dietaryTags) ? [...member.dietaryTags] : [];
      if (!existingTags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
        member.dietaryTags = [...existingTags, tag];
        changed = true;
      }
    }
  }

  if (!changed) {
    return { updated: false };
  }

  hh.rsvpSource = 'whatsapp_text';
  recomputeHouseholdRsvpStatusFromMembers(hh);
  await hh.save();

  await syncHouseholdPrepReminders({
    wedding: input.wedding,
    ceremonies: input.allCeremonies,
    household: hh,
  }).catch(() => null);

  await emitWeddingDomainEvent({
    agencyId: String(input.wedding.agencyId),
    weddingId: String(input.wedding._id),
    eventName: 'rsvp.updated',
    audience: 'all',
    data: {
      householdId: String(hh._id),
      rsvpStatus: hh.rsvpStatus,
      source: 'pipo_concierge',
    },
    activity: {
      actorRole: 'guest',
      actorName: hh.householdName,
      summary: `${hh.householdName} updated RSVP (${hh.rsvpStatus}) via WhatsApp Concierge`,
      entityType: 'household',
      entityId: String(hh._id),
      hostVisible: true,
    },
  }).catch(() => null);

  const labelNames =
    mentionedCeremonies.length > 0
      ? mentionedCeremonies.map((c) => c.title).join(', ')
      : 'your invited ceremonies';
  const dietaryNote = wantsJain ? ' with Jain dietary preference noted' : wantsVeg ? ' with Pure Veg preference noted' : '';
  const { getRsvpStatusLabel } = await import('../../../wedding/utils/weddingStatusCanonical');
  const verb = wantsDecline ? 'marked Declined for' : wantsAttend ? 'confirmed RSVP for' : 'updated preferences on';
  return {
    updated: true,
    summaryText: `Done! I've ${verb} ${labelNames}${dietaryNote} — your family RSVP is now ${getRsvpStatusLabel(hh.rsvpStatus)}.`,
  };
}

function buildDeterministicConciergeReply(params: {
  wedding: any;
  household: any;
  visibleCeremonies: any[];
  publishedRooms: any[];
  pickupBatches: any[];
  portalUrl: string;
  rawText: string;
  rsvpSummary?: string;
}): string {
  const tone = params.wedding?.pipoConfig?.culturalTone as WeddingCulturalTone | undefined;
  const greeting = getToneGreeting(tone, params.household.salutation || '', params.household.householdName);
  const couple = formatCoupleNames(params.wedding);
  const tz = params.wedding.venueTimezone || 'Asia/Kolkata';

  if (params.rsvpSummary) {
    return tone === 'hi'
      ? `${greeting} ${params.rsvpSummary} अपना निमंत्रण कार्ड यहाँ देखें: ${params.portalUrl}`
      : `${greeting} ${params.rsvpSummary} You can also view your family card anytime at ${params.portalUrl}`;
  }

  const lower = params.rawText.toLowerCase();

  // Strictly refuse answering uninvited private events OR out-of-scope off-topic prompts cleanly
  const isWeddingTopic = WEDDING_RELEVANCE_REGEX.test(lower);
  if (OFF_TOPIC_REGEX.test(lower) || (!isWeddingTopic && params.rawText.trim().length > 15)) {
    return tone === 'hi'
      ? `${greeting} मैं ${couple} के विवाह का अतिथि सहायक हूँ — कृपया समारोह के समय, स्थान, ड्रेस कोड, आरएसवीपी, कमरा या पिकअप से जुड़े प्रश्न पूछें: ${params.portalUrl}`
      : `${greeting} I'm the wedding concierge for ${couple}'s celebration, so I can only assist with your invited ceremonies, venues, dress codes, RSVP updates, stays, or airport pickups. View your family portal: ${params.portalUrl}`;
  }

  // Room stay query (strictly ONLY published / checked_in rooms)
  if (/(room|hotel|stay|check[\s-]?in|key)\b/i.test(lower)) {
    if (params.publishedRooms.length > 0) {
      const roomDesc = params.publishedRooms
        .map((r) => `${r.hotelName} · Room ${r.roomNumber} (${r.wing || 'Main Wing'})`)
        .join('; ');
      return `${greeting} Your published room allotment is ${roomDesc}.`;
    }
    return `${greeting} Your hotel room assignment is currently being finalized by our hospitality team and will be visible on your family portal shortly: ${params.portalUrl}`;
  }

  // Pickup / Driver query
  if (/(pickup|airport|driver|vehicle|shuttle|cab|car|train|arrival)\b/i.test(lower)) {
    if (params.pickupBatches.length > 0) {
      const b = params.pickupBatches[0];
      return `${greeting} Your pickup is scheduled in ${b.batchLabel} (${b.vehicleLabel}${b.driverName ? `, driver ${b.driverName}` : ''}) starting ${formatInTimezone(b.windowStart, tz)}.`;
    }
    return `${greeting} Our transport desk is coordinating pickup timings for your arrival. You can share your flight/train details on your portal: ${params.portalUrl}`;
  }

  // Specific ceremony query ONLY among visibleCeremonies
  const matchedCeremonies = params.visibleCeremonies.filter((c) => {
    const titleLower = String(c.title || '').toLowerCase();
    const phaseLower = String(c.phaseKey || '').toLowerCase();
    return (
      (titleLower && lower.includes(titleLower)) ||
      (phaseLower && phaseLower !== 'custom' && lower.includes(phaseLower))
    );
  });

  if (matchedCeremonies.length > 0) {
    const lines = matchedCeremonies.map((c) => {
      const venue = c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName;
      const delaySuffix = Number(c.delayMinutes || 0) > 0 ? ` (Updated +${c.delayMinutes} mins)` : '';
      return `• ${c.title}: ${formatInTimezone(c.startTime, tz)}${delaySuffix} at ${venue}${c.dressCode ? ` · Dress code: ${c.dressCode}` : ''}`;
    });
    return `${greeting} Here are the details for your invited celebration(s):\n${lines.join('\n')}`;
  }

  // If asking about a ceremony not in visibleCeremonies, share ONLY visibleCeremonies (never mention uninvited private events)
  const ceremonyLines = params.visibleCeremonies
    .slice(0, 5)
    .map((c) => `• ${c.title}: ${formatInTimezone(c.startTime, tz)} at ${c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName}`)
    .join('\n');

  return tone === 'hi'
    ? `${greeting} ${couple} के विवाह में आपका स्वागत है! आपके आमंत्रित कार्यक्रम:\n${ceremonyLines || 'विवरण शीघ्र उपलब्ध होंगे'}\nपरिवार पोर्टल: ${params.portalUrl}`
    : `${greeting} Warm welcome to ${couple}'s celebration! Here are your invited ceremonies:\n${ceremonyLines || 'Schedule details are on your portal.'}\nFamily portal: ${params.portalUrl}`;
}

async function generateGeminiConciergeReply(params: {
  wedding: any;
  household: any;
  visibleCeremonies: any[];
  publishedRooms: any[];
  pickupBatches: any[];
  portalUrl: string;
  rawText: string;
  rsvpSummary?: string;
}): Promise<string | null> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || process.env.WEDDING_FORCE_MOCK_PIPO === 'true') {
    return null;
  }
  const model = (process.env.WEDDING_PIPO_MODEL || 'gemini-3.1-flash-lite').trim();
  const tz = params.wedding.venueTimezone || 'Asia/Kolkata';
  const tone = (params.wedding?.pipoConfig?.culturalTone || 'warm_en') as WeddingCulturalTone;
  const couple = formatCoupleNames(params.wedding);

  const authorizedFacts = {
    coupleNames: couple,
    culturalTone: tone,
    householdName: params.household.householdName,
    salutation: params.household.salutation || '',
    rsvpStatus: params.household.rsvpStatus,
    guestPortalUrl: params.portalUrl,
    rsvpUpdateJustApplied: params.rsvpSummary || null,
    invitedCeremonies: params.visibleCeremonies.map((c) => ({
      title: c.title,
      startTimeLocal: formatInTimezone(c.startTime, tz),
      venue: c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName,
      dressCode: c.dressCode || '',
      delayMinutes: Number(c.delayMinutes || 0),
    })),
    publishedRooms:
      params.publishedRooms.length > 0
        ? params.publishedRooms.map((r) => ({
            hotelName: r.hotelName,
            wing: r.wing,
            roomNumber: r.roomNumber,
          }))
        : 'NOT_PUBLISHED_YET',
    pickupBatches: params.pickupBatches.map((b) => ({
      batchLabel: b.batchLabel,
      vehicleLabel: b.vehicleLabel,
      driverName: b.driverName,
      windowStartLocal: formatInTimezone(b.windowStart, tz),
    })),
  };

  try {
    const ai = new GoogleGenAI({ apiKey });
    const resp = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts: [{ text: params.rawText }] }],
      config: {
        systemInstruction: [
          `You are Pipo, the warm 24x7 WhatsApp Guest Concierge for ${couple}'s wedding.`,
          `Cultural tone preset: "${tone}" (use 'hi' Devanagari if tone==='hi'; warm English with fitting cultural greeting for Marwari/Jain/Gujarati/Punjabi).`,
          'STRICT FACTS ONLY: Answer ONLY from AUTHORIZED_FACTS JSON below. NEVER invent timings, venues, or rooms. NEVER mention any ceremony not listed in invitedCeremonies.',
          'If room is NOT_PUBLISHED_YET, say hospitality team is finalizing rooms. If off-topic (non-wedding question), decline politely in 1 sentence.',
          'Keep reply under 75 words, clear, respectful, no markdown clutter.',
          `AUTHORIZED_FACTS=${JSON.stringify(authorizedFacts)}`,
        ].join(' '),
        temperature: 0.2,
        maxOutputTokens: 250,
        thinkingConfig: { thinkingBudget: 0 },
      },
    });
    void recordWeddingAiUsage({
      agencyId: params.wedding?.agencyId ? String(params.wedding.agencyId) : null,
      weddingId: params.wedding?._id ? String(params.wedding._id) : null,
      feature: 'pipo_guest_concierge',
      model,
      usageMetadata: (resp as any)?.usageMetadata,
    });
    const text = String(resp.text || '').trim();
    return text || null;
  } catch {
    return null;
  }
}

/**
 * 24x7 Guest WhatsApp AI Concierge.
 * Strictly gated by:
 * 1. Text-only inbound (zero audio download/transcription)
 * 2. Opt-out / STOP detection
 * 3. `wedding.pipoConfig.conciergeEnabled === true`
 * 4. `household.pipoChatMode === 'pipo'` (100% manual Human silence, ZERO cooldown auto-resume)
 * 5. Instant Handoff triggers (human request, complaint, room change, +1, urgent/medical)
 * 6. Quiet Hours check in `wedding.venueTimezone`
 * 7. Private ceremony & hidden room privacy filters
 */
export async function handleWeddingGuestConciergeInbound(
  input: WeddingGuestConciergeInboundInput
): Promise<WeddingGuestConciergeOutcome> {
  if (input.replyType !== 'text') {
    return { handled: false, reason: 'NON_TEXT_MESSAGE' };
  }
  const cleanText = String(input.textBody || '').trim();
  if (!cleanText) {
    return { handled: false, reason: 'EMPTY_TEXT' };
  }

  const [wedding, household] = await Promise.all([
    getWeddingModelDef().findOne({ _id: input.weddingId, agencyId: input.agencyId }).lean(),
    getHouseholdModel().findOne({
      _id: input.householdId,
      agencyId: input.agencyId,
      weddingId: input.weddingId,
    }),
  ]);

  if (!wedding || !household) {
    return { handled: false, reason: 'NOT_FOUND' };
  }

  // Gate 1: STOP / WhatsApp opt-out -> instant opt-out + permanent Human mode + ZERO replies
  if (OPT_OUT_STOP_REGEX.test(cleanText) || household.whatsappOptOut) {
    if (!household.whatsappOptOut || household.pipoChatMode !== 'human') {
      household.whatsappOptOut = true;
      household.pipoChatMode = 'human';
      household.pipoHandedOffReason = 'Guest opted out (STOP)';
      household.pipoHandedOffAt = new Date();
      await household.save();
      await emitWeddingDomainEvent({
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        eventName: 'chat.pipo_mode_changed',
        audience: 'planner',
        data: {
          householdId: String(household._id),
          pipoChatMode: 'human',
          reason: household.pipoHandedOffReason,
        },
      }).catch(() => null);
    }
    return {
      handled: false,
      reason: 'OPT_OUT_STOP',
      handedOffToHuman: true,
    };
  }

  // Gate 2: Wedding Concierge Toggle
  if (!wedding.pipoConfig?.conciergeEnabled) {
    return { handled: false, reason: 'CONCIERGE_DISABLED' };
  }

  // Gate 3: 100% Manual Human Mode Suppression (NEVER auto-resumes regardless of elapsed time)
  if (household.pipoChatMode === 'human') {
    return { handled: false, reason: 'HUMAN_MODE_SILENT' };
  }

  // Gate 4: Instant Human Handoff Triggers
  if (EXPLICIT_HUMAN_HANDOFF_REGEX.test(cleanText) || URGENT_EXCEPTION_HANDOFF_REGEX.test(cleanText)) {
    const isUrgent = URGENT_EXCEPTION_HANDOFF_REGEX.test(cleanText);
    const reason = isUrgent
      ? 'Urgent hospitality / room change / +1 guest request'
      : 'Guest requested human planner assistance';
    await handOffHouseholdToHuman({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      householdId: input.householdId,
      reason,
      actorRole: 'system',
      urgentAlert: isUrgent,
    });

    const quietNow =
      Boolean(wedding.pipoConfig?.quietHoursEnabled) &&
      isWithinQuietHours(input.receivedAt || new Date(), wedding.venueTimezone, {
        enabled: true,
        startLocal: '22:00',
        endLocal: '07:00',
      });

    let handoffAckSent = false;
    const tone = wedding.pipoConfig?.culturalTone as WeddingCulturalTone | undefined;
    const ackText =
      tone === 'hi'
        ? `${getToneGreeting(tone, household.salutation || '', household.householdName)} मैंने आपका संदेश हमारी वेडिंग प्लानिंग टीम को भेज दिया है — टीम का सदस्य शीघ्र ही आपसे संपर्क करेगा।`
        : `${getToneGreeting(tone, household.salutation || '', household.householdName)} I've flagged this right away for our wedding hospitality team — a team member will respond personally here shortly.`;

    if (!quietNow) {
      handoffAckSent = await queueAndDispatchConciergeReply({
        wedding,
        household,
        fromPhoneE164: input.fromPhoneE164,
        wamid: input.wamid,
        replyText: ackText,
      });
    }

    return {
      handled: true,
      reason: 'HANDED_OFF_TO_HUMAN',
      handedOffToHuman: true,
      replyJobQueued: handoffAckSent,
      replyText: handoffAckSent ? ackText : undefined,
    };
  }

  // Gate 5: Venue-Timezone Quiet Hours Check
  if (
    wedding.pipoConfig?.quietHoursEnabled &&
    isWithinQuietHours(input.receivedAt || new Date(), wedding.venueTimezone, {
      enabled: true,
      startLocal: '22:00',
      endLocal: '07:00',
    })
  ) {
    return { handled: false, reason: 'QUIET_HOURS' };
  }

  // Gate 6: Strict Privacy-Scoped Context Load (invited ceremonies, published rooms, own pickups)
  const invitedSet = new Set<string>();
  for (const m of household.members || []) {
    for (const cid of m.invitedCeremonyIds || []) {
      invitedSet.add(String(cid));
    }
  }

  const [allCeremonies, publishedRooms, pickupBatches] = await Promise.all([
    getCeremonyModel()
      .find({ agencyId: input.agencyId, weddingId: input.weddingId })
      .sort({ sortOrder: 1, startTime: 1 })
      .lean(),
    getRoomModel()
      .find({
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        assignedHouseholdId: household._id,
        visibility: { $in: ['published', 'checked_in'] },
      })
      .select('hotelName wing floor roomNumber visibility')
      .lean(),
    getTravelBatchModel()
      .find({
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        'memberStops.householdId': household._id,
        status: { $ne: 'dropped' },
      })
      .select('batchLabel vehicleLabel driverName windowStart status')
      .lean(),
  ]);

  // NEVER expose `isPrivate: true` ceremonies not in household's invitedSet
  const visibleCeremonies = (allCeremonies as any[]).filter((c) => {
    const cid = String(c._id);
    if (invitedSet.has(cid)) return true;
    if (c.isPrivate) return false;
    return invitedSet.size === 0;
  });

  // Gate 7: Optional Bounded In-Chat RSVP / Dietary Update
  const rsvpResult = await tryApplyBoundedInChatRsvpUpdate({
    wedding,
    household,
    allCeremonies: allCeremonies as any[],
    visibleCeremonies,
    rawText: cleanText,
  });

  // Gate 8: Build Scoped Concierge Reply & Dispatch via 24h Service MessageJob
  const portalUrl = buildGuestPortalUrl(wedding, household.accessToken);
  const replyText =
    (await generateGeminiConciergeReply({
      wedding,
      household,
      visibleCeremonies,
      publishedRooms,
      pickupBatches,
      portalUrl,
      rawText: cleanText,
      rsvpSummary: rsvpResult.summaryText,
    })) ||
    buildDeterministicConciergeReply({
      wedding,
      household,
      visibleCeremonies,
      publishedRooms,
      pickupBatches,
      portalUrl,
      rawText: cleanText,
      rsvpSummary: rsvpResult.summaryText,
    });

  const queued = await queueAndDispatchConciergeReply({
    wedding,
    household,
    fromPhoneE164: input.fromPhoneE164,
    wamid: input.wamid,
    replyText,
  });

  await getActivityLogModel().create({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    actorRole: 'system',
    actorName: 'Pipo Guest Concierge',
    action: 'pipo.guest_concierge_replied',
    summary: `Pipo replied to ${household.householdName} on WhatsApp`,
    entityType: 'household',
    entityId: String(household._id),
    hostVisible: false,
  }).catch(() => null);

  return {
    handled: true,
    reason: rsvpResult.updated ? 'CONCIERGE_REPLIED_WITH_RSVP' : 'CONCIERGE_REPLIED',
    rsvpUpdated: rsvpResult.updated,
    replyJobQueued: queued,
    replyText,
  };
}
