import mongoose, { Types } from 'mongoose';
import getOtpChallengeModel, { OtpPurpose } from '../models/OtpChallenge';
import getWeddingUserModel, { WeddingUserRole } from '../models/WeddingUser';
import getWeddingAgencyModel from '../models/Agency';
import getHouseholdModel, { generateMomentsViewerCode } from '../models/Household';
import getGuestSessionModel, { ScopedWeddingSessionRole } from '../models/GuestSession';
import getWeddingModelDef from '../models/Wedding';
import getCrewPassModel from '../models/CrewPass';
import { getOtpAdapter } from '../adapters';
import {
  generateSixDigitOtp,
  generateUrlToken,
  hashWeddingSecret,
  verifyWeddingSecret,
} from '../utils/cryptoUtils';
import { normalizeToE164 } from '../utils/phoneUtils';
import {
  PLANNER_COOKIE_NAME,
  getWeddingSessionCookieName,
  signWeddingUserJwt,
} from '../middleware/weddingAuth';
import { ensureDemoWeddingForAgency } from './demoWeddingSeeder';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';

export const RESERVED_WEDDING_SLUGS = new Set([
  'planner',
  'host',
  'crew',
  'api',
  'login',
  'auth',
  'admin',
  'demo',
  'assets',
  '_next',
]);

export function assertValidWeddingSlug(slug: string): string {
  const clean = String(slug || '').toLowerCase().trim();
  if (!clean || !/^[a-z0-9-]+$/.test(clean) || RESERVED_WEDDING_SLUGS.has(clean)) {
    const err: any = new Error('Reserved or invalid wedding slug.');
    err.status = 400;
    err.code = 'RESERVED_SLUG';
    throw err;
  }
  return clean;
}

/**
 * Local-Development-Only Planner Auto-Bootstrap:
 * Mirrors Salon/Clinic/Broker/Developer dev ergonomics inside Tharo Core's 4-Zone Tahoe Shell
 * by ensuring a dev Planner Agency + 40-household Demo Wedding + `wed_planner_sid` session exist.
 * Strictly blocked in production (`NODE_ENV === 'production'`).
 */
export async function devBootstrapPlannerSession() {
  if (process.env.NODE_ENV === 'production') {
    const err: any = new Error('Dev bootstrap is disabled in production.');
    err.status = 403;
    throw err;
  }

  const WeddingUser = getWeddingUserModel();
  const Agency = getWeddingAgencyModel();
  const devPhone = '+919820111222';

  let user = await WeddingUser.findOne({ role: 'planner', phoneE164: devPhone });
  if (!user) {
    const agency = await Agency.create({
      name: 'Tharo Royal Events — Dev Studio',
      slug: `tharo-royal-events-${generateUrlToken(3).toLowerCase()}`,
      entitlements: {
        planType: 'pro_agency',
        eventCreditsRemaining: 25,
        maxActiveWeddings: 100,
        maxGuestsPerWedding: 2500,
        enabledModules: ['bts', 'games', 'custom_domain', 'extra_wa_pack', 'crew_pwa'],
        whatsappCreditBalance: 5000,
        updatedAt: new Date(),
      },
    });
    user = await WeddingUser.create({
      agencyId: agency._id,
      role: 'planner',
      name: 'Riya Kapoor (Lead Planner)',
      phoneE164: devPhone,
      email: 'planner@tharoevents.dev',
      allowedWeddingIds: [],
      isActive: true,
    });
  } else {
    // Ensure pre-existing dev studios trapped on old schema typo fields get valid dev credits
    const existingAgency = await Agency.findById(user.agencyId);
    if (
      existingAgency &&
      existingAgency.entitlements?.planType === 'free_sandbox' &&
      (existingAgency.entitlements?.eventCreditsRemaining ?? 0) === 0
    ) {
      existingAgency.entitlements.planType = 'pro_agency';
      existingAgency.entitlements.eventCreditsRemaining = 25;
      existingAgency.entitlements.maxActiveWeddings = 100;
      existingAgency.entitlements.maxGuestsPerWedding = 2500;
      existingAgency.entitlements.enabledModules = [
        'bts',
        'games',
        'custom_domain',
        'extra_wa_pack',
        'crew_pwa',
      ];
      existingAgency.entitlements.updatedAt = new Date();
      await existingAgency.save();
    }
  }

  const demoWedding = await ensureDemoWeddingForAgency(String(user.agencyId));
  const payload = {
    userId: String(user._id),
    agencyId: String(user.agencyId),
    role: 'planner' as const,
    allowedWeddingIds: (user.allowedWeddingIds || []).map(String),
    name: user.name,
  };
  const token = signWeddingUserJwt(payload);
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  return {
    user: payload,
    token,
    expiresAt,
    demoWeddingSlug: demoWedding.subdomainSlug,
    demoWeddingId: String(demoWedding._id),
  };
}

export function buildRbacRoutesForRole(slug: string, role: ScopedWeddingSessionRole) {
  const base = `/${slug}`;
  if (role === 'PLANNER') {
    return {
      defaultRoute: `${base}/planner-live`,
      allowedRoutes: [
        base,
        `${base}/timetable`,
        `${base}/my-stay`,
        `${base}/moments`,
        `${base}/host`,
        `${base}/guestlist`,
        `${base}/logistics`,
        `${base}/crew`,
        `${base}/planner-live`,
        `${base}/planner`,
      ],
    };
  }
  if (role === 'HOST') {
    return {
      defaultRoute: `${base}/host`,
      allowedRoutes: [
        base,
        `${base}/timetable`,
        `${base}/my-stay`,
        `${base}/moments`,
        `${base}/host`,
        `${base}/guestlist`,
        `${base}/logistics`,
      ],
    };
  }
  if (role === 'CREW') {
    return {
      defaultRoute: `${base}/crew`,
      allowedRoutes: [base, `${base}/crew`, `${base}/logistics`],
    };
  }
  if (role === 'MOMENTS_VIEWER') {
    return {
      defaultRoute: `${base}/moments`,
      allowedRoutes: [base, `${base}/moments`],
    };
  }
  return {
    defaultRoute: `${base}/timetable`,
    allowedRoutes: [base, `${base}/timetable`, `${base}/my-stay`, `${base}/moments`],
  };
}

function normalizeIdentifier(rawIdentifier: string, type: 'phone' | 'email'): string {
  if (type === 'email') {
    const email = rawIdentifier.trim().toLowerCase();
    if (!email.includes('@')) {
      throw new Error('Invalid email address.');
    }
    return email;
  }
  const phoneE164 = normalizeToE164(rawIdentifier, 'IN');
  if (!phoneE164) {
    throw new Error('Invalid phone number. Use valid 10-digit Indian mobile or E.164 format.');
  }
  return phoneE164;
}

/**
 * Generates & stores a hashed 6-digit OTP challenge (5-min TTL, max 5 attempts).
 */
export async function requestWeddingOtp(input: {
  purpose: OtpPurpose;
  identifier: string;
  identifierType: 'phone' | 'email';
  weddingId?: string;
  householdId?: string;
}) {
  const normalizedId = normalizeIdentifier(input.identifier, input.identifierType);
  const OtpChallenge = getOtpChallengeModel();
  const WeddingUser = getWeddingUserModel();
  const Household = getHouseholdModel();

  let userId: string | undefined;
  let householdId = input.householdId;

  // Validate role existence cleanly before issuing Host/Guest OTPs
  if (input.purpose === 'host_auth') {
    const hostUser = await WeddingUser.findOne({
      role: 'host',
      isActive: true,
      ...(input.identifierType === 'phone' ? { phoneE164: normalizedId } : { email: normalizedId }),
    }).lean();
    if (!hostUser) {
      const err: any = new Error(
        'No Host invitation found for this contact. Ask your Wedding Planner to invite you first.'
      );
      err.status = 403;
      throw err;
    }
    userId = String(hostUser._id);
  }

  if (input.purpose === 'guest_rsvp') {
    if (!input.weddingId || !householdId) {
      throw new Error('weddingId and householdId are required for guest_rsvp OTP.');
    }
    const hh = await Household.findOne({ _id: householdId, weddingId: input.weddingId }).lean();
    if (!hh) {
      throw new Error('Household not found.');
    }
  }

  if (input.purpose === 'guest_lookup') {
    if (!input.weddingId) throw new Error('weddingId required for guest lookup.');
    const hh = await Household.findOne({
      weddingId: input.weddingId,
      ...(input.identifierType === 'phone'
        ? { $or: [{ primaryPhoneE164: normalizedId }, { 'members.phoneE164': normalizedId }] }
        : { $or: [{ primaryEmail: normalizedId }, { 'members.email': normalizedId }] }),
    }).lean();
    if (!hh) {
      const err: any = new Error('No household invitation matched this contact.');
      err.status = 404;
      throw err;
    }
    householdId = String(hh._id);
  }

  // Throttle: prevent spamming OTPs (<20s cooldown per identifier + purpose)
  const twentySecondsAgo = new Date(Date.now() - 20 * 1000);
  const recent = await OtpChallenge.findOne({
    purpose: input.purpose,
    identifier: normalizedId,
    createdAt: { $gt: twentySecondsAgo },
    consumedAt: { $exists: false },
  }).lean();
  if (recent) {
    const err: any = new Error('OTP recently sent. Please wait 20 seconds before requesting another.');
    err.status = 429;
    throw err;
  }

  const code = generateSixDigitOtp();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  const challenge = await OtpChallenge.create({
    purpose: input.purpose,
    identifier: normalizedId,
    identifierType: input.identifierType,
    weddingId: input.weddingId,
    householdId,
    userId,
    codeHash: hashWeddingSecret(code, `otp_${input.purpose}`),
    attempts: 0,
    maxAttempts: 5,
    expiresAt,
  });

  const dispatchResult = await getOtpAdapter().sendOtp({
    identifier: normalizedId,
    identifierType: input.identifierType,
    code,
    purpose: input.purpose,
  });

  return {
    challengeId: String(challenge._id),
    expiresAt,
    channel: dispatchResult.channel,
    ...(dispatchResult.devPreviewCode ? { devPreviewCode: dispatchResult.devPreviewCode } : {}),
  };
}

/**
 * Consumes & verifies an OTP challenge with brute-force attempt locking (max 5 attempts).
 */
async function consumeOtpChallenge(params: {
  challengeId: string;
  code: string;
  expectedPurpose: OtpPurpose;
}) {
  const OtpChallenge = getOtpChallengeModel();
  const challenge = await OtpChallenge.findById(params.challengeId);
  if (!challenge || challenge.purpose !== params.expectedPurpose) {
    const err: any = new Error('OTP challenge not found or invalid.');
    err.status = 400;
    throw err;
  }
  if (challenge.consumedAt) {
    const err: any = new Error('OTP already used. Request a new code.');
    err.status = 400;
    throw err;
  }
  if (challenge.expiresAt.getTime() < Date.now()) {
    const err: any = new Error('OTP expired. Request a new code.');
    err.status = 400;
    throw err;
  }
  if (challenge.attempts >= challenge.maxAttempts) {
    const err: any = new Error('Maximum verification attempts reached. Request a new OTP.');
    err.status = 429;
    throw err;
  }

  const matches = verifyWeddingSecret(
    params.code.trim(),
    challenge.codeHash,
    `otp_${challenge.purpose}`
  );
  if (!matches) {
    challenge.attempts += 1;
    await challenge.save();
    const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
    const err: any = new Error(`Invalid OTP. ${remaining} attempt(s) remaining.`);
    err.status = 401;
    throw err;
  }

  challenge.consumedAt = new Date();
  await challenge.save();
  return challenge;
}

/**
 * Verifies Planner or Host OTP and returns JWT + user profile.
 * First-time Planner signup provisions an Agency + auto-seeds interactive Demo Wedding.
 */
export async function verifyPlannerOrHostOtp(input: {
  role: WeddingUserRole;
  challengeId: string;
  code: string;
  agencyName?: string;
  name?: string;
}) {
  const purpose: OtpPurpose = input.role === 'planner' ? 'planner_auth' : 'host_auth';
  const challenge = await consumeOtpChallenge({
    challengeId: input.challengeId,
    code: input.code,
    expectedPurpose: purpose,
  });

  const WeddingUser = getWeddingUserModel();
  const Agency = getWeddingAgencyModel();

  const query =
    challenge.identifierType === 'phone'
      ? { role: input.role, phoneE164: challenge.identifier }
      : { role: input.role, email: challenge.identifier };

  let user = await WeddingUser.findOne(query);

  if (!user) {
    if (input.role === 'host') {
      const err: any = new Error('Host invitation not found.');
      err.status = 403;
      throw err;
    }

    // Auto-register new Planner agency with Demo Sandbox
    const agencyLabel = input.agencyName?.trim() || `${input.name?.trim() || 'Tharo'} Celebrations`;
    const slugBase = agencyLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'wedding-agency';
    const agency = await Agency.create({
      name: agencyLabel,
      slug: `${slugBase}-${generateUrlToken(3).toLowerCase()}`,
      entitlements: {
        planType: 'free_sandbox',
        eventCreditsRemaining: 0,
        maxActiveWeddings: 0,
        maxGuestsPerWedding: 250,
        enabledModules: ['bts', 'games', 'crew_pwa'],
        whatsappCreditBalance: 0,
        updatedAt: new Date(),
      },
    });

    user = await WeddingUser.create({
      agencyId: agency._id,
      role: 'planner',
      name: input.name?.trim() || 'Lead Wedding Planner',
      ...(challenge.identifierType === 'phone'
        ? { phoneE164: challenge.identifier }
        : { email: challenge.identifier }),
      allowedWeddingIds: [],
      lastLoginAt: new Date(),
    });

    await ensureDemoWeddingForAgency(String(agency._id));
  } else {
    user.lastLoginAt = new Date();
    await user.save();
    if (user.role === 'planner') {
      await ensureDemoWeddingForAgency(String(user.agencyId));
    }
  }

  const jwtPayload = {
    userId: String(user._id),
    agencyId: String(user.agencyId),
    role: user.role,
    allowedWeddingIds: (user.allowedWeddingIds || []).map(String),
    name: user.name,
  };
  const token = signWeddingUserJwt(jwtPayload);

  return {
    token,
    user: jwtPayload,
    expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
  };
}

/**
 * Verifies Guest "Yes, Attending" OTP (or bare subdomain lookup OTP) and issues a
 * long-lived first-party HttpOnly session valid through `weddingEndDate + 30 days`.
 */
export async function verifyGuestOtpAndIssueSession(input: {
  challengeId: string;
  code: string;
  expectedPurpose: 'guest_rsvp' | 'guest_lookup';
  userAgent?: string;
}) {
  const challenge = await consumeOtpChallenge({
    challengeId: input.challengeId,
    code: input.code,
    expectedPurpose: input.expectedPurpose,
  });

  if (!challenge.weddingId || !challenge.householdId) {
    throw new Error('OTP challenge missing wedding or household binding.');
  }

  const Wedding = getWeddingModelDef();
  const Household = getHouseholdModel();
  const GuestSession = getGuestSessionModel();

  const wedding = await Wedding.findById(challenge.weddingId).lean();
  if (!wedding) throw new Error('Wedding not found.');
  if (wedding.isDemo) {
    const err: any = new Error('Demo weddings do not issue external guest portal sessions.');
    err.status = 404;
    throw err;
  }

  const household = await Household.findOne({
    _id: challenge.householdId,
    weddingId: wedding._id,
  });
  if (!household) throw new Error('Household not found.');

  // Long-lived session valid through weddingEndDate + 30 days (zero repeated OTP friction)
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const expiresAt = new Date(Math.max(Date.now() + thirtyDaysMs, new Date(wedding.endDate).getTime() + thirtyDaysMs));

  const rawSessionToken = generateUrlToken(24);
  const deviceSessionId = `dev_${generateUrlToken(8)}`;

  await GuestSession.create({
    agencyId: wedding.agencyId,
    weddingId: wedding._id,
    role: 'GUEST',
    householdId: household._id,
    allowedRoutes: buildRbacRoutesForRole(wedding.subdomainSlug, 'GUEST').allowedRoutes,
    deviceSessionId,
    tokenHash: hashWeddingSecret(rawSessionToken, 'guest_session_v1'),
    verifiedVia: challenge.identifierType,
    verifiedIdentifier: challenge.identifier,
    expiresAt,
    userAgent: input.userAgent,
  });

  // Update household opened state if still pending
  if (household.inviteStatus === 'pending' || household.inviteStatus === 'sent') {
    household.inviteStatus = 'opened';
    await household.save();
  }

  return {
    cookieName: getWeddingSessionCookieName(String(wedding._id)),
    rawSessionToken,
    expiresAt,
    householdAccessToken: household.accessToken,
    householdId: String(household._id),
    weddingId: String(wedding._id),
  };
}

/**
 * Resolves participant RBAC in strict priority order:
 * PLANNER > HOST > CREW > GUEST
 * Also resolves `linkedHouseholdId` if a Planner/Host/Crew member is also listed as a wedding guest.
 */
async function resolveSlugParticipantRbac(params: {
  weddingId: Types.ObjectId | string;
  agencyId: Types.ObjectId | string;
  identifier: string;
  identifierType: 'phone' | 'email';
}): Promise<{
  role: ScopedWeddingSessionRole;
  userId?: Types.ObjectId;
  crewPassId?: Types.ObjectId;
  linkedHouseholdId?: Types.ObjectId;
  linkedHouseholdToken?: string;
} | null> {
  const WeddingUser = getWeddingUserModel();
  const CrewPass = getCrewPassModel();
  const Household = getHouseholdModel();

  const contactQuery =
    params.identifierType === 'phone'
      ? { phoneE164: params.identifier }
      : { email: params.identifier };

  // Always look up household membership in parallel so Planners/Hosts who are also family get `linkedHouseholdId`
  const hhQuery =
    params.identifierType === 'phone'
      ? {
          weddingId: params.weddingId,
          $or: [{ primaryPhoneE164: params.identifier }, { 'members.phoneE164': params.identifier }],
        }
      : {
          weddingId: params.weddingId,
          $or: [{ primaryEmail: params.identifier }, { 'members.email': params.identifier }],
        };

  const [plannerUser, hostUser, activeCrew, household] = await Promise.all([
    WeddingUser.findOne({
      agencyId: params.agencyId,
      role: 'planner',
      isActive: true,
      ...contactQuery,
    }).lean(),
    WeddingUser.findOne({
      agencyId: params.agencyId,
      role: 'host',
      isActive: true,
      allowedWeddingIds: params.weddingId,
      ...contactQuery,
    }).lean(),
    CrewPass.findOne({
      weddingId: params.weddingId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
      ...contactQuery,
    }).lean(),
    Household.findOne(hhQuery).select('_id accessToken').lean(),
  ]);

  const linkedHouseholdId = household ? (household._id as Types.ObjectId) : undefined;
  const linkedHouseholdToken = household?.accessToken;

  if (plannerUser) {
    return { role: 'PLANNER', userId: plannerUser._id as Types.ObjectId, linkedHouseholdId, linkedHouseholdToken };
  }
  if (hostUser) {
    return { role: 'HOST', userId: hostUser._id as Types.ObjectId, linkedHouseholdId, linkedHouseholdToken };
  }
  if (activeCrew) {
    return { role: 'CREW', crewPassId: activeCrew._id as Types.ObjectId, linkedHouseholdId, linkedHouseholdToken };
  }
  if (household) {
    return { role: 'GUEST', linkedHouseholdId, linkedHouseholdToken };
  }
  return null;
}

/**
 * Unified Slug OTP Request (`POST /api/wedding/:slug/auth/otp/request`):
 * Rejects unlisted phone/email with 404 BEFORE burning an OTP.
 */
export async function requestUnifiedSlugOtp(input: {
  slug: string;
  identifier: string;
  identifierType: 'phone' | 'email';
  familyInviteCode?: string;
  momentsViewerCode?: string;
  memberName?: string;
  plannerPreviewAgencyId?: string | null;
}) {
  const cleanSlug = assertValidWeddingSlug(input.slug);
  const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  if (wedding.isDemo && input.plannerPreviewAgencyId !== String(wedding.agencyId)) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  const normalizedId = normalizeIdentifier(input.identifier, input.identifierType);
  let participant = await resolveSlugParticipantRbac({
    weddingId: wedding._id as Types.ObjectId,
    agencyId: wedding.agencyId,
    identifier: normalizedId,
    identifierType: input.identifierType,
  });

  let pendingJoinFamilyInviteCode: string | undefined;
  let pendingJoinMomentsCode: string | undefined;
  let pendingJoinMemberName: string | undefined;

  if (input.momentsViewerCode) {
    if (!wedding.rsvpConfig?.allowMomentsViewerSharing) {
      const err: any = new Error('Moments Viewer sharing is disabled for this celebration.');
      err.status = 403;
      err.code = 'MOMENTS_SHARING_DISABLED';
      throw err;
    }

    const momentsCodeUpper = input.momentsViewerCode.trim().toUpperCase();
    const viewerNameClean = String(input.memberName || 'Guest Viewer').trim();
    const hh = await getHouseholdModel()
      .findOne({ weddingId: wedding._id, momentsViewerCode: momentsCodeUpper })
      .lean();
    if (!hh) {
      const err: any = new Error('Invalid Moments Viewer code for this wedding.');
      err.status = 404;
      err.code = 'INVALID_MOMENTS_VIEWER_CODE';
      throw err;
    }

    const viewerCap = Number(wedding.rsvpConfig?.momentsViewerCapPerHousehold || 10);
    const activeViewers = await getGuestSessionModel().countDocuments({
      weddingId: wedding._id,
      householdId: hh._id,
      role: 'MOMENTS_VIEWER',
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    });
    if (activeViewers >= viewerCap) {
      const err: any = new Error(`Moments Viewer share limit (${viewerCap}) reached for this family.`);
      err.status = 409;
      err.code = 'MOMENTS_VIEWER_CAP_REACHED';
      throw err;
    }

    participant = {
      role: 'MOMENTS_VIEWER',
      linkedHouseholdId: hh._id as Types.ObjectId,
      linkedHouseholdToken: hh.accessToken,
    };
    pendingJoinMomentsCode = momentsCodeUpper;
    pendingJoinMemberName = viewerNameClean;
  } else if (!participant && input.familyInviteCode) {
    const codeUpper = input.familyInviteCode.trim().toUpperCase();
    const memberNameClean = String(input.memberName || '').trim();
    if (memberNameClean.length < 2) {
      const err: any = new Error('Full name is required when joining with a Family Invite Code.');
      err.status = 400;
      err.code = 'MEMBER_NAME_REQUIRED';
      throw err;
    }

    const hh = await getHouseholdModel()
      .findOne({ weddingId: wedding._id, familyInviteCode: codeUpper })
      .lean();
    if (!hh) {
      const err: any = new Error('Invalid Family Invite Code for this wedding.');
      err.status = 404;
      err.code = 'INVALID_FAMILY_INVITE_CODE';
      throw err;
    }

    if (hh.inviteScope === 'individual' || hh.inviteScope === 'named_only') {
      const err: any = new Error(
        'This personal invitation is strictly reserved for the named guest(s). Contact your Host or Wedding Planner on WhatsApp to adjust your seats.'
      );
      err.status = 403;
      err.code = 'INVITE_CODE_NOT_ALLOWED_FOR_SCOPE';
      throw err;
    }

    const cap = hh.invitedSeatCap ?? hh.maxMembersCap ?? 6;
    if ((hh.members || []).length >= cap) {
      const err: any = new Error(
        `All ${cap} invited seat(s) for this family are filled. Contact your Host or Wedding Planner on WhatsApp to update your guest seats.`
      );
      err.status = 409;
      err.code = 'FAMILY_MEMBER_CAP_REACHED';
      throw err;
    }

    participant = {
      role: 'GUEST',
      linkedHouseholdId: hh._id as Types.ObjectId,
      linkedHouseholdToken: hh.accessToken,
    };
    pendingJoinFamilyInviteCode = codeUpper;
    pendingJoinMemberName = memberNameClean;
  }

  if (!participant) {
    const err: any = new Error('This contact is not listed in the wedding directory.');
    err.status = 404;
    err.code = 'UNLISTED_CONTACT';
    throw err;
  }

  const OtpChallenge = getOtpChallengeModel();
  const twentySecondsAgo = new Date(Date.now() - 20 * 1000);
  const recent = await OtpChallenge.findOne({
    purpose: 'slug_unified_auth',
    weddingId: wedding._id,
    identifier: normalizedId,
    createdAt: { $gt: twentySecondsAgo },
    consumedAt: { $exists: false },
  }).lean();
  if (recent) {
    const err: any = new Error('OTP recently sent. Please wait 20 seconds before requesting another.');
    err.status = 429;
    throw err;
  }

  const code = generateSixDigitOtp();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  const challenge = await OtpChallenge.create({
    purpose: 'slug_unified_auth',
    identifier: normalizedId,
    identifierType: input.identifierType,
    weddingId: wedding._id,
    householdId: participant.linkedHouseholdId,
    userId: participant.userId,
    crewPassId: participant.crewPassId,
    resolvedRbacRole: participant.role,
    pendingJoinFamilyInviteCode,
    pendingJoinMomentsCode,
    pendingJoinMemberName,
    codeHash: hashWeddingSecret(code, 'otp_slug_unified_auth'),
    attempts: 0,
    maxAttempts: 5,
    expiresAt,
  });

  const dispatchResult = await getOtpAdapter().sendOtp({
    identifier: normalizedId,
    identifierType: input.identifierType,
    code,
    purpose: 'slug_unified_auth',
    weddingTitle: wedding.title,
  });

  const rbac = buildRbacRoutesForRole(wedding.subdomainSlug, participant.role);
  return {
    challengeId: String(challenge._id),
    expiresAt,
    channel: dispatchResult.channel,
    rolePreview: participant.role,
    defaultRoute: rbac.defaultRoute,
    allowedRoutes: rbac.allowedRoutes,
    ...(dispatchResult.devPreviewCode ? { devPreviewCode: dispatchResult.devPreviewCode } : {}),
  };
}

/**
 * Unified Slug OTP Verify (`POST /api/wedding/:slug/auth/otp/verify`):
 * Returns `{ role, defaultRoute, allowedRoutes, linkedHouseholdId }` and cookie descriptor:
 * - PLANNER -> agency-wide `wed_planner_sid`
 * - HOST / CREW / GUEST -> namespaced `wed_sid_<weddingId>` (`endDate + 30d`)
 */
export async function verifyUnifiedSlugOtp(input: {
  slug: string;
  challengeId: string;
  code: string;
  userAgent?: string;
}) {
  const cleanSlug = assertValidWeddingSlug(input.slug);
  const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  const challenge = await consumeOtpChallenge({
    challengeId: input.challengeId,
    code: input.code,
    expectedPurpose: 'slug_unified_auth',
  });

  if (!challenge.weddingId || String(challenge.weddingId) !== String(wedding._id)) {
    const err: any = new Error('OTP challenge does not match this wedding.');
    err.status = 400;
    throw err;
  }

  const role: ScopedWeddingSessionRole = challenge.resolvedRbacRole || 'GUEST';
  const rbac = buildRbacRoutesForRole(wedding.subdomainSlug, role);
  const linkedHouseholdId = challenge.householdId ? String(challenge.householdId) : null;

  if (role === 'PLANNER') {
    const planner = await getWeddingUserModel().findById(challenge.userId);
    if (!planner || !planner.isActive) {
      throw new Error('Planner account unavailable.');
    }
    planner.lastLoginAt = new Date();
    await planner.save();

    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    const jwtPayload = {
      userId: String(planner._id),
      agencyId: String(planner.agencyId),
      role: 'planner' as const,
      allowedWeddingIds: (planner.allowedWeddingIds || []).map(String),
      name: planner.name,
    };
    return {
      role,
      cookieName: PLANNER_COOKIE_NAME,
      cookieToken: signWeddingUserJwt(jwtPayload),
      expiresAt,
      weddingId: String(wedding._id),
      slug: wedding.subdomainSlug,
      defaultRoute: rbac.defaultRoute,
      allowedRoutes: rbac.allowedRoutes,
      linkedHouseholdId,
    };
  }

  // If joining via Family Invite Code, verify strict invitedSeatCap & scope before appending member
  let joinedViaInviteCode = false;
  let joinedAsMomentsViewer = role === 'MOMENTS_VIEWER';
  if (role !== 'MOMENTS_VIEWER' && challenge.pendingJoinFamilyInviteCode && challenge.householdId) {
    const Household = getHouseholdModel();
    const hh = await Household.findOne({
      _id: challenge.householdId,
      weddingId: wedding._id,
    });
    if (!hh) {
      const err: any = new Error('Target household not found.');
      err.status = 404;
      throw err;
    }

    if (hh.inviteScope === 'individual' || hh.inviteScope === 'named_only') {
      const err: any = new Error('This personal invitation does not allow self-adding members.');
      err.status = 403;
      err.code = 'INVITE_CODE_NOT_ALLOWED_FOR_SCOPE';
      throw err;
    }

    const alreadyListed = hh.members.some((m) =>
      challenge.identifierType === 'phone'
        ? m.phoneE164 === challenge.identifier
        : m.email === challenge.identifier
    );

    if (!alreadyListed) {
      const cap = hh.invitedSeatCap ?? hh.maxMembersCap ?? 6;
      if (hh.members.length >= cap) {
        const err: any = new Error(`All ${cap} invited seat(s) are already occupied. Contact Host/Planner.`);
        err.status = 409;
        err.code = 'FAMILY_MEMBER_CAP_REACHED';
        throw err;
      }

      const inheritedSet = new Map<string, Types.ObjectId>();
      for (const m of hh.members) {
        for (const cid of m.invitedCeremonyIds || []) {
          inheritedSet.set(String(cid), cid);
        }
      }
      const inheritedCeremonyIds = Array.from(inheritedSet.values());
      const newMemberId = new Types.ObjectId();

      const defaultDietLabel =
        wedding.rsvpConfig?.dietaryOptions?.find((d: any) => d.enabled)?.label || 'Vegetarian';

      hh.members.push({
        _id: newMemberId,
        fullName: challenge.pendingJoinMemberName || 'Family Member',
        salutation: 'Ji',
        ...(challenge.identifierType === 'phone'
          ? { phoneE164: challenge.identifier }
          : { email: challenge.identifier }),
        ageGroup: 'adult',
        joinSource: 'invite_code',
        invitedCeremonyIds: inheritedCeremonyIds,
        ceremonyRsvps: inheritedCeremonyIds.map((cid) => ({
          ceremonyId: cid,
          status: 'attending' as const,
        })),
        dietaryTags: [defaultDietLabel],
        accessibilityTags: [],
        travelLegs: [],
      });
      if (!hh.momentsViewerCode) {
        hh.momentsViewerCode = generateMomentsViewerCode(hh.householdName);
      }
      if (hh.rsvpStatus === 'pending') {
        hh.rsvpStatus = 'confirmed';
      }
      await hh.save();
      joinedViaInviteCode = true;

      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        eventName: 'family_member_joined',
        audience: 'host',
        data: {
          householdId: String(hh._id),
          householdName: hh.householdName,
          memberId: String(newMemberId),
          memberName: challenge.pendingJoinMemberName || 'Family Member',
          joinSource: 'invite_code',
          familyInviteCode: hh.familyInviteCode,
        },
        activity: {
          actorRole: 'guest',
          actorName: challenge.pendingJoinMemberName || 'Family Member',
          summary: `${challenge.pendingJoinMemberName || 'Family Member'} joined ${hh.householdName} via Family Code (${hh.familyInviteCode})`,
          entityType: 'household',
          entityId: String(hh._id),
          hostVisible: true,
        },
      });
    }
  }

  // HOST / CREW / GUEST -> namespaced per-wedding `wed_sid_<weddingId>` valid through endDate + 30d
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const expiresAt = new Date(
    Math.max(Date.now() + thirtyDaysMs, new Date(wedding.endDate).getTime() + thirtyDaysMs)
  );
  const rawSessionToken = generateUrlToken(24);
  const deviceSessionId = `dev_${generateUrlToken(8)}`;

  await getGuestSessionModel().create({
    agencyId: wedding.agencyId,
    weddingId: wedding._id,
    role,
    userId: challenge.userId,
    crewPassId: challenge.crewPassId,
    householdId: challenge.householdId,
    allowedRoutes: rbac.allowedRoutes,
    deviceSessionId,
    tokenHash: hashWeddingSecret(rawSessionToken, 'guest_session_v1'),
    verifiedVia: challenge.identifierType,
    verifiedIdentifier: challenge.identifier,
    expiresAt,
    userAgent: input.userAgent,
  });

  if (role === 'GUEST' && challenge.householdId) {
    await getHouseholdModel().updateOne(
      { _id: challenge.householdId, inviteStatus: { $in: ['pending', 'sent'] } },
      { $set: { inviteStatus: 'opened' } }
    );
  }

  return {
    role,
    cookieName: getWeddingSessionCookieName(String(wedding._id)),
    cookieToken: rawSessionToken,
    expiresAt,
    weddingId: String(wedding._id),
    slug: wedding.subdomainSlug,
    defaultRoute: rbac.defaultRoute,
    allowedRoutes: rbac.allowedRoutes,
    linkedHouseholdId,
    joinedViaInviteCode,
    joinedAsMomentsViewer,
  };
}

/**
 * Invites / attaches a Host user (bride, groom, parent) strictly to specific wedding(s).
 */
export async function inviteHostToWedding(input: {
  agencyId: string;
  weddingId: string;
  invitedByUserId: string;
  name: string;
  phone?: string;
  email?: string;
}) {
  const phoneE164 = input.phone ? normalizeToE164(input.phone, 'IN') || undefined : undefined;
  const email = input.email ? input.email.trim().toLowerCase() : undefined;
  if (!phoneE164 && !email) {
    throw new Error('Either a valid phone number or email is required to invite a Host.');
  }

  const WeddingUser = getWeddingUserModel();
  const weddingObjId = new mongoose.Types.ObjectId(input.weddingId);

  let host = await WeddingUser.findOne({
    agencyId: input.agencyId,
    role: 'host',
    $or: [
      ...(phoneE164 ? [{ phoneE164 }] : []),
      ...(email ? [{ email }] : []),
    ],
  });

  if (!host) {
    host = await WeddingUser.create({
      agencyId: input.agencyId,
      role: 'host',
      name: input.name.trim(),
      phoneE164,
      email,
      allowedWeddingIds: [weddingObjId],
      invitedByUserId: input.invitedByUserId,
    });
  } else {
    const alreadyAllowed = host.allowedWeddingIds.some((id) => String(id) === input.weddingId);
    if (!alreadyAllowed) {
      host.allowedWeddingIds.push(weddingObjId);
      await host.save();
    }
  }

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'host.invited',
    audience: 'planner',
    data: { hostUserId: String(host._id), name: host.name },
    activity: {
      actorRole: 'planner',
      actorId: input.invitedByUserId,
      actorName: 'Planner',
      summary: `Invited Host "${host.name}"`,
      entityType: 'weddingUser',
      entityId: String(host._id),
      hostVisible: true,
    },
  });

  return host;
}
