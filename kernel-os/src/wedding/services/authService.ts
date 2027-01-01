import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose, { Types } from 'mongoose';
import getOtpChallengeModel, { OtpPurpose } from '../models/OtpChallenge';
import getWeddingUserModel, { WeddingUserRole } from '../models/WeddingUser';
import getWeddingAgencyModel from '../models/Agency';
import getHouseholdModel, {
  generateMomentsViewerCode,
  IHousehold,
  IHouseholdMember,
} from '../models/Household';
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
  getWeddingJwtSecret,
  normalizeWeddingUserPayload,
  PLANNER_COOKIE_NAME,
  getWeddingSessionCookieName,
  signWeddingUserJwt,
} from '../middleware/weddingAuth';
import { ensureDemoWeddingForAgency, isWeddingDemoModeAvailable } from './demoWeddingSeeder';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { syncAgencyToCoreTenant, syncWeddingUserToCoreMembership } from './coreBridgeService';
import { acquireLock, releaseLock } from '../../core/resilience/redisClient';

export const RESERVED_WEDDING_SLUGS = new Set([
  'planner',
  'planner-live',
  'host',
  'crew',
  'g',
  'weds',
  'caterer',
  'hotel',
  'moments',
  'upload',
  'api',
  'login',
  'logout',
  'auth',
  'hq',
  'admin',
  'settings',
  'demo',
  'assets',
  '_next',
  'static',
  'favicon',
  'manifest',
  'robots',
  'sitemap',
]);

const ASSET_EXTENSION_SLUG_RE =
  /\.(?:js|mjs|cjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|json|xml|txt|pdf|mp4|webm|mov|zip)$/i;

export function assertValidWeddingSlug(slug: string): string {
  const clean = String(slug || '').toLowerCase().trim();
  if (
    !clean ||
    clean.length < 2 ||
    clean.length > 80 ||
    !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(clean) ||
    ASSET_EXTENSION_SLUG_RE.test(clean) ||
    RESERVED_WEDDING_SLUGS.has(clean)
  ) {
    const err: any = new Error(
      'Invalid or reserved wedding slug. Use lowercase letters, numbers, hyphens, or single dots (e.g., rahul.priya).'
    );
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
let inFlightDevBootstrap: Promise<Awaited<ReturnType<typeof devBootstrapPlannerSessionInner>>> | null = null;

/**
 * Single-flight local dev planner bootstrap: coalesces concurrent unauthenticated cold-start
 * requests onto one execution so parallel `/planner/agency`, `/planner/weddings`, and
 * `/planner/notifications` calls never race creating duplicate agencies or half-seeded demos.
 */
export async function devBootstrapPlannerSession() {
  if (inFlightDevBootstrap) {
    return inFlightDevBootstrap;
  }
  inFlightDevBootstrap = devBootstrapPlannerSessionInner().finally(() => {
    inFlightDevBootstrap = null;
  });
  return inFlightDevBootstrap;
}

async function devBootstrapPlannerSessionInner() {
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
      agencyRole: 'super_admin',
      name: 'Riya Kapoor (Lead Planner)',
      phoneE164: devPhone,
      email: 'planner@tharoevents.dev',
      allowedWeddingIds: [],
      weddingPermissions: [],
      isActive: true,
    });
  } else {
    if (user.agencyRole !== 'super_admin') {
      user.agencyRole = 'super_admin';
      await user.save();
    }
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

  try {
    const bridgeAgency = await Agency.findById(user.agencyId);
    if (bridgeAgency) {
      await syncAgencyToCoreTenant(bridgeAgency);
      await syncWeddingUserToCoreMembership(user, bridgeAgency);
    }
  } catch (bridgeErr: any) {
    console.warn('[Wedding CoreBridge Warning]', bridgeErr?.message || bridgeErr);
  }

  const demoWedding = isWeddingDemoModeAvailable()
    ? await ensureDemoWeddingForAgency(String(user.agencyId))
    : null;
  const payload = {
    userId: String(user._id),
    agencyId: String(user.agencyId),
    role: 'planner' as const,
    agencyRole: (user.agencyRole === 'admin' ? 'admin' : 'super_admin') as 'super_admin' | 'admin',
    allowedWeddingIds: (user.allowedWeddingIds || []).map(String),
    weddingPermissions: (user.weddingPermissions || []).map((p) => ({
      weddingId: String(p.weddingId),
      access: (p.access === 'edit' ? 'edit' : 'view') as 'view' | 'edit',
    })),
    name: user.name,
  };
  const token = signWeddingUserJwt(payload);
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  return {
    user: payload,
    token,
    expiresAt,
    demoWeddingSlug: demoWedding?.subdomainSlug,
    demoWeddingId: demoWedding?._id ? String(demoWedding._id) : undefined,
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

  // Validate role & active account cleanly before issuing OTPs
  if (input.purpose === 'planner_auth') {
    const plannerUser = await WeddingUser.findOne({
      role: 'planner',
      ...(input.identifierType === 'phone' ? { phoneE164: normalizedId } : { email: normalizedId }),
    })
      .select('_id isActive')
      .lean();
    if (!plannerUser) {
      const err: any = new Error(
        'No Planner Studio account found for this contact. Please sign in with your Tharo Core account or ask your Super Admin to invite you.'
      );
      err.status = 403;
      err.code = 'PLANNER_NOT_FOUND';
      throw err;
    }
    if (plannerUser.isActive === false) {
      const err: any = new Error('This planner account is inactive or access has been revoked.');
      err.status = 403;
      err.code = 'PLANNER_INACTIVE';
      throw err;
    }
    userId = String(plannerUser._id);
  }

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
    const isKnownContact =
      input.identifierType === 'phone'
        ? hh.primaryPhoneE164 === normalizedId ||
          (hh.members || []).some((m) => m.phoneE164 === normalizedId)
        : hh.primaryEmail === normalizedId ||
          (hh.members || []).some((m) => m.email === normalizedId);
    if (!isKnownContact) {
      const err: any = new Error('This contact is not linked to this household.');
      err.status = 403;
      err.code = 'UNLISTED_HOUSEHOLD_CONTACT';
      throw err;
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
 * Consumes & verifies an OTP challenge with atomic single-use claim & brute-force locking (max 5 attempts).
 */
async function consumeOtpChallenge(params: {
  challengeId: string;
  code: string;
  expectedPurpose: OtpPurpose;
}) {
  const OtpChallenge = getOtpChallengeModel();
  const challenge = await OtpChallenge.findById(params.challengeId).lean();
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
  if (new Date(challenge.expiresAt).getTime() < Date.now()) {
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
    const updatedFail = await OtpChallenge.findOneAndUpdate(
      { _id: challenge._id, consumedAt: { $exists: false } },
      { $inc: { attempts: 1 } },
      { new: true }
    ).lean();
    const nextAttempts = updatedFail ? updatedFail.attempts : challenge.attempts + 1;
    const remaining = Math.max(0, challenge.maxAttempts - nextAttempts);
    const err: any = new Error(`Invalid OTP. ${remaining} attempt(s) remaining.`);
    err.status = 401;
    throw err;
  }

  const consumed = await OtpChallenge.findOneAndUpdate(
    {
      _id: challenge._id,
      purpose: params.expectedPurpose,
      consumedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
      $expr: { $lt: ['$attempts', '$maxAttempts'] },
    },
    { $set: { consumedAt: new Date() } },
    { new: true }
  );
  if (!consumed) {
    const err: any = new Error('OTP already used or expired. Request a new code.');
    err.status = 400;
    throw err;
  }
  return consumed;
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
    // Agency provisioning belongs strictly in onboarding / Founder HQ — never auto-create on OTP verify.
    const err: any = new Error(
      'Planner account not found. Agency provisioning must be completed through onboarding or Founder HQ.'
    );
    err.status = 403;
    err.code = 'PLANNER_NOT_FOUND';
    throw err;
  } else {
    if (user.isActive === false) {
      const err: any = new Error('This account is inactive or access has been revoked.');
      err.status = 403;
      err.code = 'ACCOUNT_INACTIVE';
      throw err;
    }
    user.lastLoginAt = new Date();
    await user.save();
    if (user.role === 'planner' && isWeddingDemoModeAvailable()) {
      await ensureDemoWeddingForAgency(String(user.agencyId));
    }
  }

  try {
    await syncWeddingUserToCoreMembership(user);
  } catch (bridgeErr: any) {
    console.warn('[Wedding CoreBridge Warning]', bridgeErr?.message || bridgeErr);
  }

  const jwtPayload = {
    userId: String(user._id),
    agencyId: String(user.agencyId),
    role: user.role,
    ...(user.role === 'planner'
      ? {
          agencyRole: (user.agencyRole === 'admin' ? 'admin' : 'super_admin') as 'super_admin' | 'admin',
          weddingPermissions: (user.weddingPermissions || []).map((p) => ({
            weddingId: String(p.weddingId),
            access: (p.access === 'edit' ? 'edit' : 'view') as 'view' | 'edit',
          })),
        }
      : {
          hostSide: (
            user.hostSide === 'bride' || user.hostSide === 'groom' ? user.hostSide : 'both'
          ) as 'bride' | 'groom' | 'both',
        }),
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

  const matchedMember = household.members.find((m) =>
    challenge.identifierType === 'phone'
      ? m.phoneE164 === challenge.identifier
      : m.email === challenge.identifier
  );

  await GuestSession.create({
    agencyId: wedding.agencyId,
    weddingId: wedding._id,
    role: 'GUEST',
    householdId: household._id,
    memberId: matchedMember?._id || household.members[0]?._id,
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

function getSlotClaimSecret(): string {
  const configured =
    process.env.WEDDING_JWT_SECRET ||
    process.env.JWT_ACCESS_SECRET ||
    process.env.JWT_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('WEDDING_JWT_SECRET or JWT_ACCESS_SECRET must be configured in production.');
  }
  return 'wedding_slot_claim_dev_secret';
}

interface SlotClaimTokenPayload {
  typ: 'slot_claim';
  jti: string;
  weddingId: string;
  householdId: string;
  identifier: string;
  identifierType: 'phone' | 'email';
  exp: number;
}

function signSlotClaimToken(payload: Omit<SlotClaimTokenPayload, 'typ' | 'exp' | 'jti'>): string {
  const full: SlotClaimTokenPayload = {
    typ: 'slot_claim',
    jti: crypto.randomUUID(),
    ...payload,
    exp: Math.floor(Date.now() / 1000) + 10 * 60,
  };
  const body = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSlotClaimSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifySlotClaimToken(token: string): SlotClaimTokenPayload | null {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto
    .createHmac('sha256', getSlotClaimSecret())
    .update(body)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SlotClaimTokenPayload;
    if (
      parsed.typ !== 'slot_claim' ||
      !parsed.jti ||
      !parsed.exp ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isMemberPrimaryInHousehold(
  hh: Pick<IHousehold, 'members'>,
  member: IHouseholdMember,
  idx: number
): boolean {
  if (member.isPrimary === true) return true;
  const anyExplicit = (hh.members || []).some((m) => m.isPrimary === true);
  return !anyExplicit && idx === 0;
}

export function isMemberSlotUnclaimed(
  hh: Pick<IHousehold, 'primaryPhoneE164' | 'members'>,
  member: IHouseholdMember,
  idx: number
): boolean {
  if (isMemberPrimaryInHousehold(hh, member, idx)) return false;
  const hasPhone = Boolean(member.phoneE164 && member.phoneE164.trim());
  const hasEmail = Boolean(member.email && member.email.trim());
  if (!hasPhone && !hasEmail) return true;
  if (hasPhone && member.phoneE164 === hh.primaryPhoneE164 && !member.claimedAt && idx > 0) {
    return true;
  }
  return false;
}

export function isMemberAttendingAnyCeremony(member: IHouseholdMember): boolean {
  return (
    Array.isArray(member.ceremonyRsvps) &&
    member.ceremonyRsvps.some((r) => r.status === 'attending')
  );
}

export function isMemberFullyDeclined(member: IHouseholdMember): boolean {
  return (
    Array.isArray(member.ceremonyRsvps) &&
    member.ceremonyRsvps.length > 0 &&
    member.ceremonyRsvps.every((r) => r.status === 'declined')
  );
}

export function computeEffectiveSeatState(hh: Pick<
  IHousehold,
  'invitedSeatCap' | 'maxMembersCap' | 'rsvpStatus' | 'inviteScope' | 'familyLinkLocked' | 'primaryPhoneE164' | 'members'
>) {
  const invitedSeatCap = hh.invitedSeatCap ?? hh.maxMembersCap ?? 6;
  const members = hh.members || [];
  const attendingMembers = members.filter((m) => isMemberAttendingAnyCeremony(m));
  const declinedMembers = members.filter((m) => isMemberFullyDeclined(m));

  let effectiveSeatCap = invitedSeatCap;
  if (hh.rsvpStatus === 'declined') {
    effectiveSeatCap = 0;
  } else if (hh.rsvpStatus === 'confirmed' || hh.rsvpStatus === 'partial') {
    effectiveSeatCap = Math.min(
      invitedSeatCap,
      Math.max(1, attendingMembers.length, invitedSeatCap - declinedMembers.length)
    );
  }

  const unclaimedSlots =
    hh.rsvpStatus === 'declined'
      ? []
      : members.filter((m, idx) => {
          if (!isMemberSlotUnclaimed(hh, m, idx)) return false;
          if (hh.rsvpStatus === 'confirmed' || hh.rsvpStatus === 'partial') {
            return isMemberAttendingAnyCeremony(m);
          }
          return true;
        });

  const claimedMembersCount = members.filter((m, idx) => !isMemberSlotUnclaimed(hh, m, idx)).length;

  return {
    invitedSeatCap,
    effectiveSeatCap,
    attendingCount: attendingMembers.length,
    claimedMembersCount,
    unclaimedSlots,
    isTightened:
      (hh.rsvpStatus === 'confirmed' || hh.rsvpStatus === 'partial') &&
      effectiveSeatCap < invitedSeatCap,
  };
}

function normalizeNameForMatch(value?: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Unified Slug OTP Request (`POST /api/wedding/:slug/auth/otp/request`):
 * Rejects unlisted phone/email with 404 BEFORE burning an OTP.
 * Supports forwarded single-link `/g/<accessToken>` family login + phoneless spouse slot claim.
 */
export async function requestUnifiedSlugOtp(input: {
  slug: string;
  identifier: string;
  identifierType: 'phone' | 'email';
  accessToken?: string;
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

  if ((wedding.isDemo || wedding.status === 'draft') && input.plannerPreviewAgencyId !== String(wedding.agencyId)) {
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
  let pendingAccessToken: string | undefined;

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
  } else if (!participant && input.accessToken) {
    const cleanToken = input.accessToken.trim();
    const hh = await getHouseholdModel()
      .findOne({ weddingId: wedding._id, accessToken: cleanToken })
      .lean();
    if (!hh) {
      const err: any = new Error('Invalid family invitation link.');
      err.status = 404;
      err.code = 'INVALID_ACCESS_TOKEN';
      throw err;
    }
    if (hh.familyLinkLocked) {
      const err: any = new Error(
        'This family invite link is currently locked. Ask the primary guest or planner to unlock it.'
      );
      err.status = 403;
      err.code = 'FAMILY_LINK_LOCKED';
      throw err;
    }
    if (hh.rsvpStatus === 'declined') {
      const err: any = new Error('This household has declined attendance for the celebration.');
      err.status = 403;
      err.code = 'HOUSEHOLD_DECLINED';
      err.canUseMomentsViewer = Boolean(
        wedding.rsvpConfig?.allowMomentsViewerSharing &&
          wedding.rsvpConfig?.allowDeclinedGuestMomentsAccess
      );
      throw err;
    }
    if (hh.inviteScope === 'individual') {
      const err: any = new Error(
        'This personal invitation is strictly reserved for 1 guest. Contact your Host or Planner to adjust seats.'
      );
      err.status = 403;
      err.code = 'INDIVIDUAL_INVITE_LOCKED';
      throw err;
    }

    const seatState = computeEffectiveSeatState(hh);
    const memberNameClean = String(input.memberName || '').trim();

    if (seatState.unclaimedSlots.length > 0) {
      // Pre-listed phoneless spouse/family slots can ALWAYS verify OTP and claim their own slot (even pre-RSVP or named_only)
      participant = {
        role: 'GUEST',
        linkedHouseholdId: hh._id as Types.ObjectId,
        linkedHouseholdToken: hh.accessToken,
      };
      pendingAccessToken = cleanToken;
      if (memberNameClean.length >= 2) pendingJoinMemberName = memberNameClean;
    } else if (hh.rsvpStatus === 'pending') {
      const err: any = new Error(
        'Please ask your family’s primary invitee to confirm RSVP before adding new family members on this link.'
      );
      err.status = 403;
      err.code = 'PRE_RSVP_NEW_MEMBER_BLOCKED';
      throw err;
    } else if (hh.inviteScope === 'named_only') {
      const err: any = new Error(
        'All named family slots on this invitation are already linked. Contact your Host or Planner for additional seats.'
      );
      err.status = 403;
      err.code = 'NAMED_ONLY_ALL_CLAIMED';
      throw err;
    } else if ((hh.members || []).length >= seatState.effectiveSeatCap) {
      const err: any = new Error(
        `All ${seatState.effectiveSeatCap} confirmed seat(s) for this family are filled. Contact your Host or Planner, or join as a Moments Viewer.`
      );
      err.status = 409;
      err.code = 'FAMILY_MEMBER_CAP_REACHED';
      err.canUseMomentsViewer = Boolean(wedding.rsvpConfig?.allowMomentsViewerSharing);
      throw err;
    } else {
      if (memberNameClean.length < 2) {
        const err: any = new Error('Please enter your full name to join this family invitation.');
        err.status = 400;
        err.code = 'MEMBER_NAME_REQUIRED';
        err.needsMemberName = true;
        throw err;
      }
      participant = {
        role: 'GUEST',
        linkedHouseholdId: hh._id as Types.ObjectId,
        linkedHouseholdToken: hh.accessToken,
      };
      pendingAccessToken = cleanToken;
      pendingJoinMemberName = memberNameClean;
    }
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

    if (hh.familyLinkLocked) {
      const err: any = new Error('This family invite code is locked by the primary guest or planner.');
      err.status = 403;
      err.code = 'FAMILY_LINK_LOCKED';
      throw err;
    }

    if (hh.rsvpStatus === 'declined') {
      const err: any = new Error('This household has declined attendance.');
      err.status = 403;
      err.code = 'HOUSEHOLD_DECLINED';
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

    const seatState = computeEffectiveSeatState(hh);
    if ((hh.members || []).length >= seatState.effectiveSeatCap) {
      const err: any = new Error(
        `All ${seatState.effectiveSeatCap} invited seat(s) for this family are filled. Contact your Host or Wedding Planner on WhatsApp to update your guest seats.`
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
    pendingAccessToken,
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

  return {
    challengeId: String(challenge._id),
    expiresAt,
    channel: dispatchResult.channel,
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
      agencyRole: (planner.agencyRole === 'admin' ? 'admin' : 'super_admin') as 'super_admin' | 'admin',
      allowedWeddingIds: (planner.allowedWeddingIds || []).map(String),
      weddingPermissions: (planner.weddingPermissions || []).map((p) => ({
        weddingId: String(p.weddingId),
        access: (p.access === 'edit' ? 'edit' : 'view') as 'view' | 'edit',
      })),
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

  // If joining via single-link `/g/<accessToken>` OR Family Invite Code, handle atomic slot claim or seat addition
  let joinedViaInviteCode = false;
  let joinedViaSlotClaim = false;
  let joinedAsMomentsViewer = role === 'MOMENTS_VIEWER';
  let boundMemberId: Types.ObjectId | undefined;

  if (role !== 'MOMENTS_VIEWER' && challenge.pendingAccessToken && challenge.householdId) {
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

    const existingMember = hh.members.find((m) =>
      challenge.identifierType === 'phone'
        ? m.phoneE164 === challenge.identifier
        : m.email === challenge.identifier
    );

    if (existingMember) {
      boundMemberId = existingMember._id;
    } else {
      if (hh.familyLinkLocked) {
        const err: any = new Error('This family invite link has been locked.');
        err.status = 403;
        err.code = 'FAMILY_LINK_LOCKED';
        throw err;
      }
      if (hh.rsvpStatus === 'declined') {
        const err: any = new Error('This household has declined attendance.');
        err.status = 403;
        err.code = 'HOUSEHOLD_DECLINED';
        throw err;
      }
      if (hh.inviteScope === 'individual') {
        const err: any = new Error('This personal invitation is strictly for 1 guest.');
        err.status = 403;
        err.code = 'INDIVIDUAL_INVITE_LOCKED';
        throw err;
      }

      const seatState = computeEffectiveSeatState(hh);
      if (seatState.unclaimedSlots.length > 0) {
        const normInput = normalizeNameForMatch(challenge.pendingJoinMemberName);
        const exactNameMatch = normInput
          ? seatState.unclaimedSlots.find((m) => normalizeNameForMatch(m.fullName) === normInput)
          : undefined;
        const autoTarget =
          seatState.unclaimedSlots.length === 1 ? seatState.unclaimedSlots[0] : exactNameMatch;

        if (autoTarget) {
          const claimed = await Household.findOneAndUpdate(
            {
              _id: hh._id,
              weddingId: wedding._id,
              familyLinkLocked: { $ne: true },
              members: {
                $elemMatch: {
                  _id: autoTarget._id,
                  isPrimary: { $ne: true },
                  $or: [
                    { phoneE164: { $in: [null, ''] }, email: { $in: [null, ''] } },
                    { phoneE164: { $exists: false }, email: { $exists: false } },
                    { phoneE164: hh.primaryPhoneE164, claimedAt: { $exists: false } },
                  ],
                },
              },
            },
            {
              $set: {
                ...(challenge.identifierType === 'phone'
                  ? { 'members.$.phoneE164': challenge.identifier }
                  : { 'members.$.email': challenge.identifier }),
                'members.$.joinSource': 'slot_claim',
                'members.$.claimedAt': new Date(),
              },
            },
            { new: true }
          );

          if (!claimed) {
            const err: any = new Error('This family member slot was just claimed by another phone.');
            err.status = 409;
            err.code = 'SLOT_ALREADY_CLAIMED';
            throw err;
          }

          boundMemberId = autoTarget._id;
          joinedViaSlotClaim = true;

          await emitWeddingDomainEvent({
            agencyId: String(wedding.agencyId),
            weddingId: String(wedding._id),
            eventName: 'family_slot_claimed',
            audience: 'host',
            data: {
              householdId: String(hh._id),
              householdName: hh.householdName,
              memberId: String(autoTarget._id),
              memberName: autoTarget.fullName,
              joinSource: 'slot_claim',
            },
            activity: {
              actorRole: 'guest',
              actorName: autoTarget.fullName,
              summary: `${autoTarget.fullName} linked their phone to ${hh.householdName} via shared family link`,
              entityType: 'household',
              entityId: String(hh._id),
              hostVisible: true,
            },
          });
        } else {
          // 2+ unclaimed pre-listed slots — ask guest to tap their name cleanly before issuing session
          const claimToken = signSlotClaimToken({
            weddingId: String(wedding._id),
            householdId: String(hh._id),
            identifier: challenge.identifier,
            identifierType: challenge.identifierType,
          });
          return {
            requiresSlotClaim: true as const,
            claimToken,
            weddingId: String(wedding._id),
            slug: wedding.subdomainSlug,
            householdId: String(hh._id),
            householdName: hh.householdName,
            claimableMembers: seatState.unclaimedSlots.map((m) => ({
              memberId: String(m._id),
              fullName: m.fullName,
              salutation: m.salutation,
              ageGroup: m.ageGroup,
            })),
          };
        }
      } else {
        if (hh.rsvpStatus === 'pending') {
          const err: any = new Error(
            'Please ask your family’s primary invitee to confirm RSVP before adding new family members.'
          );
          err.status = 403;
          err.code = 'PRE_RSVP_NEW_MEMBER_BLOCKED';
          throw err;
        }
        if (hh.inviteScope === 'named_only') {
          const err: any = new Error('All named family slots are already linked.');
          err.status = 403;
          err.code = 'NAMED_ONLY_ALL_CLAIMED';
          throw err;
        }
        if (hh.members.length >= seatState.effectiveSeatCap) {
          const err: any = new Error(
            `All ${seatState.effectiveSeatCap} confirmed seat(s) are already occupied.`
          );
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
          isPrimary: false,
          claimedAt: new Date(),
          ...(challenge.identifierType === 'phone'
            ? { phoneE164: challenge.identifier }
            : { email: challenge.identifier }),
          ageGroup: 'adult',
          joinSource: 'slot_claim',
          invitedCeremonyIds: inheritedCeremonyIds,
          ceremonyRsvps: inheritedCeremonyIds.map((cid) => ({
            ceremonyId: cid,
            status: 'attending' as const,
          })),
          dietaryTags: [defaultDietLabel],
          accessibilityTags: [],
          travelLegs: [],
        });
        await hh.save();
        boundMemberId = newMemberId;
        joinedViaSlotClaim = true;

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
            joinSource: 'slot_claim',
          },
          activity: {
            actorRole: 'guest',
            actorName: challenge.pendingJoinMemberName || 'Family Member',
            summary: `${challenge.pendingJoinMemberName || 'Family Member'} joined ${hh.householdName} via shared family link`,
            entityType: 'household',
            entityId: String(hh._id),
            hostVisible: true,
          },
        });
      }
    }
  } else if (role !== 'MOMENTS_VIEWER' && challenge.pendingJoinFamilyInviteCode && challenge.householdId) {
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

    if (hh.familyLinkLocked) {
      const err: any = new Error('This family invite code is locked.');
      err.status = 403;
      err.code = 'FAMILY_LINK_LOCKED';
      throw err;
    }

    if (hh.inviteScope === 'individual' || hh.inviteScope === 'named_only') {
      const err: any = new Error('This personal invitation does not allow self-adding members.');
      err.status = 403;
      err.code = 'INVITE_CODE_NOT_ALLOWED_FOR_SCOPE';
      throw err;
    }

    const alreadyListed = hh.members.find((m) =>
      challenge.identifierType === 'phone'
        ? m.phoneE164 === challenge.identifier
        : m.email === challenge.identifier
    );

    if (alreadyListed) {
      boundMemberId = alreadyListed._id;
    } else {
      const seatState = computeEffectiveSeatState(hh);
      if (hh.members.length >= seatState.effectiveSeatCap) {
        const err: any = new Error(
          `All ${seatState.effectiveSeatCap} invited seat(s) are already occupied. Contact Host/Planner.`
        );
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
        isPrimary: false,
        claimedAt: new Date(),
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
      const { computeCanonicalHouseholdRsvpStatus } = await import('../utils/weddingStatusCanonical');
      hh.rsvpStatus = computeCanonicalHouseholdRsvpStatus(hh);
      await hh.save();
      boundMemberId = newMemberId;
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
  } else if (role === 'GUEST' && challenge.householdId) {
    // Returning guest login: resolve memberId and block non-primary declined members from physical GUEST access
    const hh = await getHouseholdModel()
      .findOne({ _id: challenge.householdId, weddingId: wedding._id })
      .lean();
    if (hh) {
      const idx = (hh.members || []).findIndex((m) =>
        challenge.identifierType === 'phone'
          ? m.phoneE164 === challenge.identifier
          : m.email === challenge.identifier
      );
      const matched = idx >= 0 ? hh.members[idx] : hh.members[0];
      if (matched) {
        const isPrimary = isMemberPrimaryInHousehold(hh, matched, idx >= 0 ? idx : 0);
        if (
          !isPrimary &&
          (hh.rsvpStatus === 'declined' || hh.rsvpStatus === 'partial') &&
          isMemberFullyDeclined(matched)
        ) {
          const err: any = new Error(
            'Your seat is currently marked not attending. Ask the primary guest to update RSVP, or sign in as a Moments Viewer.'
          );
          err.status = 403;
          err.code = 'MEMBER_DECLINED';
          err.canUseMomentsViewer = Boolean(wedding.rsvpConfig?.allowMomentsViewerSharing);
          throw err;
        }
        boundMemberId = matched._id as Types.ObjectId;
      }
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
    memberId: boundMemberId,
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
    requiresSlotClaim: false as const,
    role,
    cookieName: getWeddingSessionCookieName(String(wedding._id)),
    cookieToken: rawSessionToken,
    expiresAt,
    weddingId: String(wedding._id),
    slug: wedding.subdomainSlug,
    defaultRoute: rbac.defaultRoute,
    allowedRoutes: rbac.allowedRoutes,
    linkedHouseholdId,
    memberId: boundMemberId ? String(boundMemberId) : null,
    joinedViaInviteCode,
    joinedViaSlotClaim,
    joinedAsMomentsViewer,
  };
}

/**
 * Atomic post-OTP Family Slot Claim (`POST /api/wedding/:slug/auth/claim-slot`):
 * Used when a household has 2+ pre-listed phoneless/unclaimed members and the guest taps their own name.
 */
export async function claimHouseholdMemberSlot(input: {
  slug: string;
  claimToken: string;
  memberId: string;
  userAgent?: string;
}) {
  const cleanSlug = assertValidWeddingSlug(input.slug);
  const payload = verifySlotClaimToken(input.claimToken);
  if (!payload) {
    const err: any = new Error('Slot claim token is invalid or expired. Please verify OTP again.');
    err.status = 401;
    err.code = 'INVALID_CLAIM_TOKEN';
    throw err;
  }

  const wedding = await getWeddingModelDef().findOne({
    _id: payload.weddingId,
    subdomainSlug: cleanSlug,
  }).lean();
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  if (!Types.ObjectId.isValid(input.memberId)) {
    const err: any = new Error('Invalid memberId.');
    err.status = 400;
    throw err;
  }

  const Household = getHouseholdModel();
  const hh = await Household.findOne({ _id: payload.householdId, weddingId: wedding._id }).lean();
  if (!hh) {
    const err: any = new Error('Household not found.');
    err.status = 404;
    throw err;
  }

  if (hh.familyLinkLocked) {
    const err: any = new Error('This family invite link has been locked.');
    err.status = 403;
    err.code = 'FAMILY_LINK_LOCKED';
    throw err;
  }
  if (hh.rsvpStatus === 'declined') {
    const err: any = new Error('This household has declined attendance.');
    err.status = 403;
    err.code = 'HOUSEHOLD_DECLINED';
    throw err;
  }
  if (hh.inviteScope === 'individual') {
    const err: any = new Error('This personal invitation is strictly reserved for 1 guest.');
    err.status = 403;
    err.code = 'INDIVIDUAL_INVITE_LOCKED';
    throw err;
  }

  const targetIdx = (hh.members || []).findIndex((m) => String(m._id) === input.memberId);
  if (targetIdx < 0) {
    const err: any = new Error('Selected family member was not found.');
    err.status = 404;
    throw err;
  }
  const targetMember = hh.members[targetIdx];
  if (isMemberPrimaryInHousehold(hh, targetMember, targetIdx)) {
    const err: any = new Error('Cannot claim the primary invitee slot.');
    err.status = 403;
    err.code = 'CANNOT_CLAIM_PRIMARY';
    throw err;
  }
  if (
    (hh.rsvpStatus === 'confirmed' || hh.rsvpStatus === 'partial') &&
    !isMemberAttendingAnyCeremony(targetMember)
  ) {
    const err: any = new Error('This member is currently marked not attending.');
    err.status = 409;
    err.code = 'MEMBER_SLOT_NOT_ATTENDING';
    throw err;
  }

  const targetObjId = new Types.ObjectId(input.memberId);
  const claimLockKey = `wed:slot_claim:used:${payload.jti}`;
  const claimLock = await acquireLock(claimLockKey, 600);
  if (!claimLock) {
    const err: any = new Error('Slot claim token has already been used. Please request a fresh OTP.');
    err.status = 409;
    err.code = 'SLOT_CLAIM_ALREADY_USED';
    throw err;
  }

  const updated = await Household.findOneAndUpdate(
    {
      _id: hh._id,
      weddingId: wedding._id,
      familyLinkLocked: { $ne: true },
      members: {
        $elemMatch: {
          _id: targetObjId,
          isPrimary: { $ne: true },
          $or: [
            { phoneE164: { $in: [null, ''] }, email: { $in: [null, ''] } },
            { phoneE164: { $exists: false }, email: { $exists: false } },
            { phoneE164: hh.primaryPhoneE164, claimedAt: { $exists: false } },
          ],
        },
      },
    },
    {
      $set: {
        ...(payload.identifierType === 'phone'
          ? { 'members.$.phoneE164': payload.identifier }
          : { 'members.$.email': payload.identifier }),
        'members.$.joinSource': 'slot_claim',
        'members.$.claimedAt': new Date(),
      },
    },
    { new: true }
  );

  if (!updated) {
    await releaseLock(claimLockKey, claimLock).catch(() => {});
    const err: any = new Error('This family member slot was already linked to another phone.');
    err.status = 409;
    err.code = 'SLOT_ALREADY_CLAIMED';
    throw err;
  }

  const rbac = buildRbacRoutesForRole(wedding.subdomainSlug, 'GUEST');
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const expiresAt = new Date(
    Math.max(Date.now() + thirtyDaysMs, new Date(wedding.endDate).getTime() + thirtyDaysMs)
  );
  const rawSessionToken = generateUrlToken(24);
  const deviceSessionId = `dev_${generateUrlToken(8)}`;

  await getGuestSessionModel().create({
    agencyId: wedding.agencyId,
    weddingId: wedding._id,
    role: 'GUEST',
    householdId: hh._id,
    memberId: targetObjId,
    allowedRoutes: rbac.allowedRoutes,
    deviceSessionId,
    tokenHash: hashWeddingSecret(rawSessionToken, 'guest_session_v1'),
    verifiedVia: payload.identifierType,
    verifiedIdentifier: payload.identifier,
    expiresAt,
    userAgent: input.userAgent,
  });

  await Household.updateOne(
    { _id: hh._id, inviteStatus: { $in: ['pending', 'sent'] } },
    { $set: { inviteStatus: 'opened' } }
  );

  await emitWeddingDomainEvent({
    agencyId: String(wedding.agencyId),
    weddingId: String(wedding._id),
    eventName: 'family_slot_claimed',
    audience: 'host',
    data: {
      householdId: String(hh._id),
      householdName: hh.householdName,
      memberId: String(targetObjId),
      memberName: targetMember.fullName,
      joinSource: 'slot_claim',
    },
    activity: {
      actorRole: 'guest',
      actorName: targetMember.fullName,
      summary: `${targetMember.fullName} linked their phone to ${hh.householdName} via shared family link`,
      entityType: 'household',
      entityId: String(hh._id),
      hostVisible: true,
    },
  });

  return {
    role: 'GUEST' as const,
    cookieName: getWeddingSessionCookieName(String(wedding._id)),
    cookieToken: rawSessionToken,
    expiresAt,
    weddingId: String(wedding._id),
    slug: wedding.subdomainSlug,
    defaultRoute: rbac.defaultRoute,
    allowedRoutes: rbac.allowedRoutes,
    linkedHouseholdId: String(hh._id),
    memberId: String(targetObjId),
    memberName: targetMember.fullName,
    joinedViaSlotClaim: true,
  };
}

/**
 * Unlinks a non-primary member's phone/email and immediately revokes all their active GuestSessions.
 */
export async function unlinkHouseholdMemberPhone(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  memberId: string;
  actorRole: 'planner' | 'host' | 'guest';
  actorName: string;
  actorId?: string;
}) {
  const Household = getHouseholdModel();
  const hh = await Household.findOne({ _id: input.householdId, weddingId: input.weddingId });
  if (!hh) {
    const err: any = new Error('Household not found.');
    err.status = 404;
    throw err;
  }

  const idx = hh.members.findIndex((m) => String(m._id) === input.memberId);
  if (idx < 0) {
    const err: any = new Error('Family member not found.');
    err.status = 404;
    throw err;
  }

  const member = hh.members[idx];
  if (isMemberPrimaryInHousehold(hh, member, idx)) {
    const err: any = new Error('Cannot unlink the primary invitee phone number.');
    err.status = 400;
    err.code = 'CANNOT_UNLINK_PRIMARY';
    throw err;
  }

  const prevPhone = member.phoneE164;
  const prevEmail = member.email;
  member.phoneE164 = undefined;
  member.email = undefined;
  member.claimedAt = undefined;
  await hh.save();

  const orClauses: any[] = [{ memberId: member._id }];
  if (prevPhone && prevPhone !== hh.primaryPhoneE164) {
    orClauses.push({ verifiedIdentifier: prevPhone });
  }
  if (prevEmail && prevEmail !== hh.primaryEmail) {
    orClauses.push({ verifiedIdentifier: prevEmail });
  }

  const revokeRes = await getGuestSessionModel().updateMany(
    {
      weddingId: hh.weddingId,
      householdId: hh._id,
      role: 'GUEST',
      revokedAt: { $exists: false },
      $or: orClauses,
    },
    { $set: { revokedAt: new Date() } }
  );

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'family_member_unlinked',
    audience: 'host',
    data: {
      householdId: String(hh._id),
      householdName: hh.householdName,
      memberId: String(member._id),
      memberName: member.fullName,
      revokedSessions: revokeRes.modifiedCount,
    },
    activity: {
      actorRole: input.actorRole,
      actorId: input.actorId,
      actorName: input.actorName,
      summary: `Unlinked phone for ${member.fullName} in ${hh.householdName} (${revokeRes.modifiedCount} session(s) revoked)`,
      entityType: 'household',
      entityId: String(hh._id),
      hostVisible: true,
    },
  });

  return {
    household: hh,
    memberId: String(member._id),
    revokedSessions: revokeRes.modifiedCount,
  };
}

/**
 * Toggles `familyLinkLocked` on a Household to pause/resume new phone claims via `/g/<accessToken>` or invite code.
 */
export async function toggleHouseholdFamilyLinkLock(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  locked: boolean;
  actorRole: 'planner' | 'host' | 'guest';
  actorName: string;
  actorId?: string;
}) {
  const Household = getHouseholdModel();
  const hh = await Household.findOne({ _id: input.householdId, weddingId: input.weddingId });
  if (!hh) {
    const err: any = new Error('Household not found.');
    err.status = 404;
    throw err;
  }

  hh.familyLinkLocked = Boolean(input.locked);
  await hh.save();

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'household.family_link_lock_changed',
    audience: 'host',
    data: {
      householdId: String(hh._id),
      householdName: hh.householdName,
      familyLinkLocked: hh.familyLinkLocked,
    },
    activity: {
      actorRole: input.actorRole,
      actorId: input.actorId,
      actorName: input.actorName,
      summary: `${hh.familyLinkLocked ? 'Locked' : 'Unlocked'} family invite link for ${hh.householdName}`,
      entityType: 'household',
      entityId: String(hh._id),
      hostVisible: true,
    },
  });

  return { household: hh, familyLinkLocked: hh.familyLinkLocked };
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
  hostSide?: 'bride' | 'groom' | 'both';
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

  const cleanHostSide: 'bride' | 'groom' | 'both' =
    input.hostSide === 'bride' || input.hostSide === 'groom' ? input.hostSide : 'both';

  if (!host) {
    host = await WeddingUser.create({
      agencyId: input.agencyId,
      role: 'host',
      hostSide: cleanHostSide,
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

  try {
    await syncWeddingUserToCoreMembership(host);
  } catch (bridgeErr: any) {
    console.warn('[Wedding CoreBridge Warning]', bridgeErr?.message || bridgeErr);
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

/**
 * Issues or rotates a revocable, short-lived signed Magic Link for a specific Wedding Host user.
 * Strictly bound to `role: 'host'` + `weddingId` + `hostSide` + `hostPermissions` (never escalates to Planner).
 */
export async function issueHostMagicLink(input: {
  agencyId: string;
  weddingId: string;
  hostUserId: string;
  ttlHours?: number;
}) {
  if (!Types.ObjectId.isValid(input.weddingId) || !Types.ObjectId.isValid(input.hostUserId)) {
    const err: any = new Error('Invalid weddingId or hostUserId.');
    err.status = 400;
    throw err;
  }

  const Wedding = getWeddingModelDef();
  const WeddingUser = getWeddingUserModel();
  const [wedding, hostUser] = await Promise.all([
    Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId }).lean(),
    WeddingUser.findOne({
      _id: input.hostUserId,
      agencyId: input.agencyId,
      role: 'host',
      isActive: { $ne: false },
    }),
  ]);
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }
  if (!hostUser) {
    const err: any = new Error('Active Host user not found.');
    err.status = 404;
    throw err;
  }
  const hasWedding = (hostUser.allowedWeddingIds || []).some(
    (id) => String(id) === String(wedding._id)
  );
  if (!hasWedding) {
    const err: any = new Error('Host user is not assigned to this wedding.');
    err.status = 403;
    throw err;
  }

  const ttlHours = Math.max(1, Math.min(24 * 14, Number(input.ttlHours || 72) || 72));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlHours * 3600 * 1000);
  const rawSecretToken = generateUrlToken(24);

  hostUser.hostMagicTokenHash = hashWeddingSecret(rawSecretToken, 'host_magic_v1');
  hostUser.hostMagicTokenWeddingId = wedding._id as Types.ObjectId;
  hostUser.hostMagicTokenIssuedAt = now;
  hostUser.hostMagicTokenExpiresAt = expiresAt;
  hostUser.hostMagicTokenRevokedAt = undefined;
  await hostUser.save();

  const magicToken = jwt.sign(
    {
      purpose: 'host_magic_link',
      uid: String(hostUser._id),
      wid: String(wedding._id),
      aid: String(wedding.agencyId),
      side: hostUser.hostSide === 'bride' || hostUser.hostSide === 'groom' ? hostUser.hostSide : 'both',
      tok: rawSecretToken,
    },
    getWeddingJwtSecret(),
    { expiresIn: Math.floor(ttlHours * 3600) }
  );

  return {
    magicToken,
    expiresAt,
    hostPath: `/${wedding.subdomainSlug}/host?magic=${encodeURIComponent(magicToken)}`,
    hostUser: {
      userId: String(hostUser._id),
      name: hostUser.name,
      hostSide: hostUser.hostSide || 'both',
      phoneE164: hostUser.phoneE164 || '',
      email: hostUser.email || '',
    },
  };
}

export async function revokeHostMagicLink(input: {
  agencyId: string;
  weddingId: string;
  hostUserId: string;
}) {
  if (!Types.ObjectId.isValid(input.hostUserId)) {
    const err: any = new Error('Invalid hostUserId.');
    err.status = 400;
    throw err;
  }
  const WeddingUser = getWeddingUserModel();
  const hostUser = await WeddingUser.findOne({
    _id: input.hostUserId,
    agencyId: input.agencyId,
    role: 'host',
  });
  if (!hostUser) {
    const err: any = new Error('Host user not found.');
    err.status = 404;
    throw err;
  }
  hostUser.hostMagicTokenHash = undefined;
  hostUser.hostMagicTokenRevokedAt = new Date();
  await hostUser.save();
  return { revoked: true, hostUserId: String(hostUser._id) };
}

export async function redeemHostMagicLink(input: {
  slug: string;
  magicToken: string;
  userAgent?: string;
}) {
  const cleanSlug = assertValidWeddingSlug(input.slug);
  let decoded: any;
  try {
    decoded = jwt.verify(String(input.magicToken || '').trim(), getWeddingJwtSecret());
  } catch {
    const err: any = new Error('This Host magic link has expired or is invalid. Verify via OTP instead.');
    err.status = 401;
    err.code = 'HOST_MAGIC_LINK_EXPIRED';
    throw err;
  }

  if (!decoded || decoded.purpose !== 'host_magic_link' || !decoded.uid || !decoded.wid || !decoded.tok) {
    const err: any = new Error('Invalid Host magic link token.');
    err.status = 401;
    err.code = 'HOST_MAGIC_LINK_EXPIRED';
    throw err;
  }

  const Wedding = getWeddingModelDef();
  const WeddingUser = getWeddingUserModel();
  const GuestSession = getGuestSessionModel();

  const wedding = await Wedding.findOne({ subdomainSlug: cleanSlug }).lean();
  if (!wedding || String(wedding._id) !== String(decoded.wid)) {
    const err: any = new Error('Magic link does not match this celebration.');
    err.status = 401;
    err.code = 'HOST_MAGIC_LINK_EXPIRED';
    throw err;
  }

  // Strict RBAC lock: query ONLY `role: 'host'` (never planner) & verify active revocation/rotation hash
  const hostUser = await WeddingUser.findOne({
    _id: decoded.uid,
    agencyId: wedding.agencyId,
    role: 'host',
    isActive: { $ne: false },
  });
  if (
    !hostUser ||
    hostUser.hostMagicTokenRevokedAt ||
    !hostUser.hostMagicTokenHash ||
    !hostUser.hostMagicTokenExpiresAt ||
    hostUser.hostMagicTokenExpiresAt.getTime() < Date.now() ||
    String(hostUser.hostMagicTokenWeddingId || '') !== String(wedding._id) ||
    !verifyWeddingSecret(String(decoded.tok), hostUser.hostMagicTokenHash, 'host_magic_v1')
  ) {
    const err: any = new Error('This Host magic link has expired or been rotated. Please sign in with OTP.');
    err.status = 401;
    err.code = 'HOST_MAGIC_LINK_EXPIRED';
    throw err;
  }

  if (!(hostUser.allowedWeddingIds || []).some((id) => String(id) === String(wedding._id))) {
    const err: any = new Error('Host access is no longer assigned to this wedding.');
    err.status = 403;
    throw err;
  }

  hostUser.lastLoginAt = new Date();
  await hostUser.save();

  const normalizedPayload = normalizeWeddingUserPayload(hostUser as any);
  const hostJwt = signWeddingUserJwt(normalizedPayload);

  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
  const expiresAt = new Date(
    Math.min(
      Date.now() + fourteenDaysMs,
      Math.max(Date.now() + 3600_000, hostUser.hostMagicTokenExpiresAt.getTime() + fourteenDaysMs)
    )
  );
  const rawSessionToken = generateUrlToken(24);
  const deviceSessionId = `dev_host_${generateUrlToken(8)}`;
  const verifiedVia: 'phone' | 'email' = hostUser.phoneE164 ? 'phone' : 'email';
  const verifiedIdentifier = hostUser.phoneE164 || hostUser.email || String(hostUser._id);

  await GuestSession.create({
    agencyId: wedding.agencyId,
    weddingId: wedding._id,
    role: 'HOST',
    userId: hostUser._id,
    allowedRoutes: buildRbacRoutesForRole(wedding.subdomainSlug, 'HOST').allowedRoutes,
    deviceSessionId,
    tokenHash: hashWeddingSecret(rawSessionToken, 'guest_session_v1'),
    verifiedVia,
    verifiedIdentifier,
    expiresAt,
    userAgent: input.userAgent,
  });

  return {
    user: normalizedPayload,
    hostJwt,
    sessionToken: rawSessionToken,
    expiresAt,
    weddingId: String(wedding._id),
    slug: wedding.subdomainSlug,
    hostSide: normalizedPayload.hostSide || 'both',
  };
}
