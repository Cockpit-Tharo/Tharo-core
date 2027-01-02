import axios from 'axios';
import { Router, Request, Response } from 'express';
import {
  fetchWeddingChatMediaFromMeta,
  getWeddingMetaGraphBaseUrl,
} from '../adapters/messaging/MetaWhatsAppWeddingAdapter';
import { getStorageAdapter } from '../adapters';
import {
  assertValidWeddingStorageKey,
  buildWatermarkedIdAsset,
} from '../adapters/storage/PrivateR2WeddingAdapter';
import multer from 'multer';
import { Types } from 'mongoose';
import {
  buildFirstPartyCookieOptions,
  canUserAccessWedding,
  getUserWeddingAccessLevel,
  normalizeWeddingUserPayload,
  PLANNER_COOKIE_NAME,
  requireActiveWeddingBilling,
  requireWeddingPlanner,
  requireWeddingSuperAdmin,
  signWeddingPreviewToken,
  signWeddingUserJwt,
  WeddingUserJwtPayload,
} from '../middleware/weddingAuth';
import { weddingChatAiDraftLimiter } from '../middleware/weddingRateLimits';
import { decryptSecret, encryptSecret } from '../../core/security/secretCrypto';
import {
  assertWeddingPhoneNumberIdAvailable,
  revokeWeddingUserFromCoreMembership,
  syncAgencyToCoreTenant,
  syncWeddingUserToCoreMembership,
} from '../services/coreBridgeService';
import { connectEmbeddedSignupChannelToTenant } from '../../core/messaging/channelRouter';
import { normalizeEmbeddedSignupSessionMeta } from '../../core/messaging/coexOnboardingHelper';
import { createOrReplacePendingInvite, normalizeInviteEmail } from '../../core/auth/Invite';
import User from '../../core/auth/User';
import Membership from '../../core/auth/Membership';
import { resolveVerticalAppUrl } from '../../core/tenant/verticalConfig';
import getWeddingModelDef, {
  DEFAULT_HOST_PERMISSIONS,
  WeddingCommunity,
  WeddingVenueSetting,
} from '../models/Wedding';
import getAgencyModel from '../models/Agency';
import getEditAccessRequestModel from '../models/EditAccessRequest';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel, { generateFamilyInviteCode, generateMomentsViewerCode } from '../models/Household';
import getRoomModel from '../models/Room';
import getTravelBatchModel from '../models/TravelBatch';
import getGuestGroupModel from '../models/GuestGroup';
import getThemePresetModel from '../models/ThemePreset';
import getCommunityTonePackModel from '../models/CommunityTonePack';
import getWeddingGameModel from '../models/WeddingGame';
import getMediaPostModel from '../models/MediaPost';
import getInboundReplyModel from '../models/InboundReply';
import getCrewPassModel from '../models/CrewPass';
import getWeddingContactModel from '../models/WeddingContact';
import {
  getWeddingAutomationRuleModel,
  getWeddingAutomationRunLogModel,
  getWeddingWorkflowModel,
} from '../models';
import type {
  WeddingAutomationCategory,
  WeddingAutomationTriggerType,
} from '../models/WeddingAutomationRule';
import {
  computeNextRunAt,
  ensureWeddingAutomationRulesSeeded,
  previewWeddingAutomationAudience,
  runWeddingAutomationSweep,
  sendWeddingAutomationTestPreview,
  syncRuleChangesToWeddingConfig,
  syncWeddingConfigToAutomationRules,
} from '../services/weddingAutomationService';
import {
  commitAgencyContactsImport,
  promoteContactsToHouseholds,
  stageAgencyContactsImport,
} from '../services/contactImportService';
import getHostGuestRequestModel from '../models/HostGuestRequest';
import getWeddingUserModel from '../models/WeddingUser';
import getGuestSessionModel from '../models/GuestSession';
import getActivityLogModel from '../models/ActivityLog';
import getMessageJobModel from '../models/MessageJob';
import getWebhookSubscriptionModel from '../models/WebhookSubscription';
import getWeddingTemplateModel from '../models/WeddingTemplate';
import {
  assertCanCreateWedding,
  consumeCreditForWeddingCreation,
  getAgencyMaxAdminSeats,
  refundCreditForWeddingCreation,
  upgradeAgencyPlanOrCustomCredits,
} from '../services/entitlementService';
import {
  assertWeddingVisibleForRole,
  clearDemoWeddingForAgency,
  ensureDemoWeddingForAgency,
  ensureDemoContactsSeeded,
  ensureSystemPresetsSeeded,
  getAgencyDemoVisibility,
  isWeddingDemoModeAvailable,
  resetDemoWeddingForAgency,
} from '../services/demoWeddingSeeder';
import {
  inviteHostToWedding,
  issueHostMagicLink,
  revokeHostMagicLink,
  assertValidWeddingSlug,
  toggleHouseholdFamilyLinkLock,
  unlinkHouseholdMemberPhone,
} from '../services/authService';
import {
  applyPlannerCeremonyOverride,
  buildUtcDateFromVenueWallClock,
  resolvePortalCeremonyStateForHousehold,
} from '../services/ceremonyStateService';
import {
  commitStagedHouseholds,
  computeWeddingCateringSummary,
  generateHouseholdSampleSheet,
  generateSafeOperationalExport,
  recomputeHouseholdRsvpStatusFromMembers,
  resolveCountryIso2,
  stageHouseholdSpreadsheetImport,
  syncHouseholdRecipientsToContacts,
  WeddingExportType,
} from '../services/householdImportExportService';
import { runWeddingPipoCopilotChat } from '../../core/pipo/wedding/weddingPipoCopilotService';
import { confirmWeddingPipoAction } from '../../core/pipo/wedding/weddingPipoTools';
import {
  handOffHouseholdToHuman,
  WeddingCulturalTone,
} from '../../core/pipo/wedding/weddingGuestConciergeService';
import getWeddingGuestIssueModel from '../models/WeddingGuestIssue';
import { resolveInviteHeroForHousehold } from '../services/heroResolverService';
import {
  assignOrUnassignRoom,
  bulkGenerateHotelRooms,
  importRoomsFromCsv,
  importRoomsFromFileBuffer,
  swapAssignedRooms,
} from '../services/roomAllocatorService';
import {
  assignHouseholdsToTravelBatch,
  createManualTravelBatch,
  deleteTravelBatch,
  generateTravelBatchSampleCsv,
  getPickupQueuesForWedding,
  getUnifiedGuestTravelManifest,
  importTravelBatchesFromFileBuffer,
  updateHouseholdTravelByPlanner,
  updateTravelBatchStatus,
} from '../services/pickupClusterService';
import {
  cancelScheduledWeddingMessage,
  computeCoexHeartbeat,
  createWeddingChatSnippet,
  deleteWeddingChatSnippet,
  deleteWeddingTemplate,
  dispatchDueWeddingMessageJobs,
  fetchWeddingPortfolioMessagingLimit,
  forwardWeddingChatMessage,
  getCurrentUtcMonthKey,
  getMultiWeddingChatsOverview,
  getWeddingCampaignDetail,
  getWeddingChatTimeline,
  getWeddingReminderSummary,
  listScheduledWeddingMessages,
  listWeddingCampaigns,
  listWeddingChatSnippets,
  listWeddingTemplates,
  markWeddingHouseholdRepliesRead,
  markWeddingHouseholdUnread,
  parsePortfolioTierNumericLimit,
  previewCustomGroupDispatch,
  previewOrDispatchPickupWaba,
  queueCustomGroupDispatch,
  queueWeddingInviteCampaign,
  removeWeddingChatItem,
  resolveEffectiveWabaForWedding,
  resolveGroupHouseholds,
  sendWeddingChatReaction,
  sendWeddingDirectChatMessage,
  syncWeddingAutomatedReminders,
  syncWeddingTemplatesWithMeta,
  triggerVendorSnapshotDispatch,
  updateWeddingChatMeta,
  upsertWeddingTemplate,
} from '../services/messagingOrchestrator';
import {
  generateWeddingChatAiDraft,
  WeddingChatAiDraftMode,
} from '../services/weddingChatAiDraftService';
import { invalidateWeddingPhoneCache } from '../services/inboundReplyService';
import {
  applyInboundReplyToOfficialRsvp,
  getPlannerReplyTriage,
} from '../services/inboundReplyService';
import {
  computeRetentionSchedule,
  issuePresignedUploadUrl,
  markPendingUploadsAttached,
  purgeMemberIdDocument,
  streamHotelReadyIdZip,
  streamPlannerHotelCheckInPackZip,
  updateWeddingRetentionPolicy,
} from '../services/mediaAndArchiveService';
import {
  confirmOcrReviewItem,
  discardOcrReviewItem,
  getWeddingOcrEngineStatus,
  hydrateHouseholdIdFieldsForPlanner,
  hydrateOcrReviewItemForPlanner,
  processPlannerHouseholdDocumentBatch,
  runPlannerMemberIdMaskAndOcr,
  runPlannerTicketAttachmentOcr,
  safeDecryptWeddingIdNumber,
  undoAutoAppliedOcrItem,
} from '../services/weddingOcrService';
import {
  buildDefaultRoyalHaveliEtiquette,
  resolveSignedCeremonyMediaMap,
  resolveSignedCoupleStory,
  resolveSignedRoyalHaveliMedia,
  sanitizeHospQuestionsInput,
  sanitizeRoyalHaveliEtiquetteInput,
  sanitizeRoyalHaveliMediaInput,
  uploadAndOptimizeStoryPhoto,
  validateAndBuildUpdatedCoupleStory,
} from '../services/coupleStoryService';
import {
  buildRsvpDietaryConfigFromLabels,
  computeInclusiveWeddingDays,
  deleteWeddingCascade,
  fetchAgencyWeddingsLiveStats,
  inferLegacyDietaryPresetEnum,
  normalizeDietaryPresetsInput,
  normalizeEstimatedInt,
  normalizeSplitParentsInput,
  normalizeWeddingHashtag,
} from '../services/weddingPortfolioService';
import {
  applyContactFuzzyCleaning,
  previewContactFuzzyCleaning,
} from '../services/contactFuzzyCleanerService';
import {
  createWeddingCheckoutOrder,
  getWeddingBillingCatalogForAgency,
  getWeddingOrderInvoiceDownloadUrl,
  verifyWeddingOrderWithCashfree,
} from '../billing/weddingBillingService';
import { getIndianGstStateName, normalizeStateCode } from '../billing/gstCalculator';
import {
  createWeddingWorkflow,
  deleteWeddingWorkflow,
  executeWeddingWorkflow,
  listWeddingWorkflowRuns,
  listWeddingWorkflows,
  updateWeddingWorkflow,
  validateWeddingWorkflowGraph,
} from '../services/weddingWorkflowService';
import { hashWeddingSecret } from '../utils/cryptoUtils';
import {
  emitWeddingDomainEvent,
  replayWeddingSseEvents,
  subscribeWeddingSse,
} from '../adapters/events/WeddingEventBus';
import { cacheDel } from '../../core/resilience/redisClient';
import { generateUrlToken } from '../utils/cryptoUtils';
import { normalizeToE164 } from '../utils/phoneUtils';
import {
  buildDefaultRsvpConfig,
  buildStarterFunctionGroupsFromCeremonies,
  CEREMONY_TEMPLATES_BY_COMMUNITY,
  CONTINGENCY_SUGGESTION_PRESETS,
  resolveEffectiveRsvpConfigForWedding,
  resolveGuestSectionOrder,
  resolvePlannerCanvasOrder,
  resolveSectionNotes,
  RSVP_SUGGESTION_PRESETS,
  SECTION_NOTE_KEYS,
} from '../data/rsvpSuggestionRegistry';
import {
  findWeddingFunctionGroupById,
  isFunctionGroupHeroOverride,
  normalizeGuestOriginInput,
  readAgencyDefaultFunctionGroups,
  readHouseholdFunctionGroupId,
  readSuggestedFunctionGroupId,
  readWeddingFunctionGroups,
  sanitizeHeroOverrideTargetType,
} from '../utils/functionGroups';
import {
  HospitalityRowScope,
  resolveEffectiveHospitalityConfig,
  sanitizeHospitalityConfig,
  VALID_HOSPITALITY_ROW_SCOPES,
} from '../utils/hospitalityConfig';

const BASIC_DRESS_COLOR_MAP: Record<string, { label: string; hex: string }> = {
  maroon: { label: 'Maroon', hex: '#7F1D1D' },
  crimson: { label: 'Crimson', hex: '#BE123C' },
  red: { label: 'Red', hex: '#DC2626' },
  pink: { label: 'Pink', hex: '#EC4899' },
  coral: { label: 'Coral', hex: '#FB7185' },
  peach: { label: 'Peach', hex: '#FDBA74' },
  orange: { label: 'Orange', hex: '#F97316' },
  yellow: { label: 'Yellow', hex: '#FACC15' },
  cream: { label: 'Cream', hex: '#F6EFE2' },
  mint: { label: 'Mint', hex: '#86EFAC' },
  green: { label: 'Green', hex: '#15803D' },
  olive: { label: 'Olive', hex: '#5A6E2A' },
  teal: { label: 'Teal', hex: '#0F766E' },
  'sky blue': { label: 'Sky Blue', hex: '#38BDF8' },
  blue: { label: 'Blue', hex: '#2563EB' },
  'navy blue': { label: 'Navy Blue', hex: '#1E3A8A' },
  navy: { label: 'Navy Blue', hex: '#1E3A8A' },
  lavender: { label: 'Lavender', hex: '#C4B5FD' },
  purple: { label: 'Purple', hex: '#7E22CE' },
  white: { label: 'White', hex: '#FFFFFF' },
  grey: { label: 'Grey', hex: '#6B7280' },
  gray: { label: 'Grey', hex: '#6B7280' },
  black: { label: 'Black', hex: '#171717' },
  brown: { label: 'Brown', hex: '#78350F' },
  gold: { label: 'Gold', hex: '#D4AF37' },
  silver: { label: 'Silver', hex: '#C0C5CE' },
  'rose gold': { label: 'Rose Gold', hex: '#D89A8E' },
  bronze: { label: 'Bronze', hex: '#8E5E30' },
  copper: { label: 'Copper', hex: '#A85330' },
};

function getDefaultPhaseDressSwatches(phaseKey?: string): Array<{ label: string; hex: string }> {
  const phase = String(phaseKey || '').toLowerCase();
  if (phase === 'haldi') {
    return [BASIC_DRESS_COLOR_MAP.yellow, BASIC_DRESS_COLOR_MAP.orange, BASIC_DRESS_COLOR_MAP.cream];
  }
  if (phase === 'mehendi') {
    return [BASIC_DRESS_COLOR_MAP.green, BASIC_DRESS_COLOR_MAP.mint, BASIC_DRESS_COLOR_MAP.gold];
  }
  if (phase === 'sangeet') {
    return [BASIC_DRESS_COLOR_MAP['navy blue'], BASIC_DRESS_COLOR_MAP.gold, BASIC_DRESS_COLOR_MAP.maroon];
  }
  if (phase === 'pheras') {
    return [BASIC_DRESS_COLOR_MAP.crimson, BASIC_DRESS_COLOR_MAP.gold, BASIC_DRESS_COLOR_MAP.cream];
  }
  if (phase === 'reception') {
    return [BASIC_DRESS_COLOR_MAP.black, BASIC_DRESS_COLOR_MAP.gold, BASIC_DRESS_COLOR_MAP.white];
  }
  return [BASIC_DRESS_COLOR_MAP.maroon, BASIC_DRESS_COLOR_MAP.gold, BASIC_DRESS_COLOR_MAP.cream];
}

function normalizeDressColorSwatches(raw: unknown[]): Array<{ label: string; hex: string }> {
  return raw
    .slice(0, 6)
    .map((s: any, idx: number) => {
      if (typeof s === 'string') {
        const clean = s.trim();
        if (!clean) return null;
        const byName = BASIC_DRESS_COLOR_MAP[clean.toLowerCase()];
        if (byName) return byName;
        return { label: `Shade ${idx + 1}`, hex: clean };
      }
      if (s && typeof s === 'object') {
        const label = String(s.label || s.name || '').trim();
        const hex = String(s.hex || '').trim();
        const byName = label ? BASIC_DRESS_COLOR_MAP[label.toLowerCase()] : undefined;
        if (hex) {
          return { label: label || byName?.label || `Shade ${idx + 1}`, hex };
        }
        if (byName) return byName;
        if (label) return { label, hex: '#D4AF37' };
      }
      return null;
    })
    .filter(Boolean) as Array<{ label: string; hex: string }>;
}

function normalizeHospitalityDirectoryInput(raw: any) {
  if (!raw || typeof raw !== 'object') return undefined;
  const norm = (v: any) =>
    v !== undefined && v !== null && String(v).trim()
      ? normalizeToE164(String(v).trim(), 'IN') || undefined
      : undefined;
  return {
    hotelDeskPhone: norm(raw.hotelDeskPhone),
    transportDeskPhone: norm(raw.transportDeskPhone),
    medicalDeskPhone: norm(raw.medicalDeskPhone),
    plannerConciergePhone: norm(raw.plannerConciergePhone),
  };
}

const VALID_PER_EVENT_ROLES = new Set([
  'lead_planner',
  'co_planner',
  'hospitality_desk',
  'transport_head',
  'view_only',
  'coordinator',
]);

function normalizeAdminWeddingPermissions(permsInput: any, grantedByUserId: string) {
  if (!Array.isArray(permsInput)) return [];
  return permsInput
    .filter((p: any) => p?.weddingId && Types.ObjectId.isValid(String(p.weddingId)))
    .map((p: any) => {
      const weddingRole = VALID_PER_EVENT_ROLES.has(String(p.weddingRole || ''))
        ? (String(p.weddingRole) as
            | 'lead_planner'
            | 'co_planner'
            | 'hospitality_desk'
            | 'transport_head'
            | 'view_only'
            | 'coordinator')
        : 'co_planner';
      const access: 'view' | 'edit' =
        weddingRole === 'view_only' ? 'view' : p.access === 'edit' ? 'edit' : 'view';
      const rawMods = p.modules && typeof p.modules === 'object' ? p.modules : null;
      const defaultVault = weddingRole === 'lead_planner' || weddingRole === 'hospitality_desk';
      const defaultExport = weddingRole === 'lead_planner';
      const defaultDelete = weddingRole === 'lead_planner';
      return {
        weddingId: new Types.ObjectId(String(p.weddingId)),
        access,
        weddingRole,
        modules: {
          idVault: rawMods ? Boolean(rawMods.idVault) : defaultVault,
          roomVisibility: rawMods ? rawMods.roomVisibility !== false : weddingRole !== 'transport_head',
          liveBroadcasts: rawMods ? rawMods.liveBroadcasts !== false : weddingRole !== 'view_only',
          csvExport: rawMods ? Boolean(rawMods.csvExport) : defaultExport,
          canDelete: rawMods ? Boolean(rawMods.canDelete) : defaultDelete,
        },
        grantedAt: new Date(),
        grantedByUserId: new Types.ObjectId(grantedByUserId),
      };
    });
}

async function computeAgencyLaunchpadState(agency: any) {
  if (!agency) {
    return {
      hasConfiguredWaba: false,
      hasRealWedding: false,
      hasImportedContacts: false,
      launchpadDismissed: false,
    };
  }
  const hasPoolWaba = Array.isArray(agency.wabaPool) && agency.wabaPool.some((p: any) => Boolean(p?.phoneNumberId));
  const hasPrimaryWaba = agency.wabaConfig?.mode === 'agency_waba' && Boolean(agency.wabaConfig?.phoneNumberId);
  const [hasRealWedding, hasImportedContacts] = await Promise.all([
    getWeddingModelDef()
      .exists({ agencyId: agency._id, isDemo: { $ne: true } })
      .then(Boolean)
      .catch(() => false),
    getWeddingContactModel()
      .exists({ agencyId: agency._id })
      .then(Boolean)
      .catch(() => false),
  ]);
  return {
    hasConfiguredWaba: Boolean(hasPrimaryWaba || hasPoolWaba),
    hasRealWedding,
    hasImportedContacts,
    launchpadDismissed: Boolean(agency.launchpadDismissed),
  };
}

async function serializeAgencyForClient(agency: any) {
  if (!agency) return null;
  const obj = typeof agency.toObject === 'function' ? agency.toObject() : { ...agency };
  let brandLogoSignedUrl = '';
  if (obj.brandLogoStorageKey) {
    brandLogoSignedUrl = await getStorageAdapter()
      .createPresignedDownloadUrl(String(obj.brandLogoStorageKey), 3600)
      .catch(() => '');
  }
  const currentMonth = getCurrentUtcMonthKey();
  const resolveMonthly = (m?: string, c?: number) => (m === currentMonth ? Number(c || 0) : 0);
  const safeWabaConfig = obj.wabaConfig
    ? {
        mode: obj.wabaConfig.mode,
        brandName: obj.wabaConfig.brandName,
        wabaId: obj.wabaConfig.wabaId,
        phoneNumberId: obj.wabaConfig.phoneNumberId,
        displayPhoneNumber: obj.wabaConfig.displayPhoneNumber,
        coExEnabled: obj.wabaConfig.coExEnabled,
        hasToken: Boolean(obj.wabaConfig.accessToken),
        portfolioMessagingLimit: obj.wabaConfig.portfolioMessagingLimit || 'TIER_250',
        verifiedName: obj.wabaConfig.verifiedName || null,
        nameStatus: obj.wabaConfig.nameStatus || null,
        newNameStatus: obj.wabaConfig.newNameStatus || null,
        connectionStatus: obj.wabaConfig.connectionStatus || 'connected',
        offboardedAt: obj.wabaConfig.offboardedAt || null,
        lastCoexActivityAt: obj.wabaConfig.lastCoexActivityAt || null,
        ...(obj.wabaConfig.coExEnabled !== false
          ? computeCoexHeartbeat(obj.wabaConfig.lastCoexActivityAt, obj.updatedAt)
          : { coexDaysSinceActivity: null, coexHeartbeatLevel: 'ok' as const }),
        monthlyServiceReplyMonth: currentMonth,
        monthlyServiceReplyCount: resolveMonthly(
          obj.wabaConfig.monthlyServiceReplyMonth,
          obj.wabaConfig.monthlyServiceReplyCount
        ),
        monthlyFreeServiceLimit: 1000,
      }
    : undefined;
  const safeWabaPool = Array.isArray(obj.wabaPool)
    ? obj.wabaPool.map((p: any) => ({
        entryId: p.entryId,
        label: p.label,
        brandName: p.brandName,
        wabaId: p.wabaId,
        phoneNumberId: p.phoneNumberId,
        displayPhoneNumber: p.displayPhoneNumber,
        coExEnabled: p.coExEnabled,
        senderMode: p.senderMode || (p.coExEnabled === false ? 'dedicated_cloud_api' : 'host_coex'),
        portfolioMessagingLimit: p.portfolioMessagingLimit || 'TIER_250',
        verifiedName: p.verifiedName || null,
        pendingDisplayName: p.pendingDisplayName || null,
        nameStatus: p.nameStatus || null,
        newNameStatus: p.newNameStatus || null,
        connectionStatus: p.connectionStatus || 'connected',
        offboardedAt: p.offboardedAt || null,
        lastCoexActivityAt: p.lastCoexActivityAt || null,
        ...(p.coExEnabled !== false
          ? computeCoexHeartbeat(p.lastCoexActivityAt, p.connectedAt)
          : { coexDaysSinceActivity: null, coexHeartbeatLevel: 'ok' as const }),
        monthlyServiceReplyMonth: currentMonth,
        monthlyServiceReplyCount: resolveMonthly(p.monthlyServiceReplyMonth, p.monthlyServiceReplyCount),
        monthlyFreeServiceLimit: 1000,
        businessProfile: p.businessProfile || null,
        isDefault: p.isDefault,
        connectedAt: p.connectedAt,
        hasToken: Boolean(p.accessToken),
      }))
    : [];
  const safeCatalogs = obj.catalogs
    ? {
        dietaryOptions: Array.isArray(obj.catalogs.dietaryOptions) ? obj.catalogs.dietaryOptions : [],
        beverageOptions: Array.isArray(obj.catalogs.beverageOptions) ? obj.catalogs.beverageOptions : [],
        defaultFunctionGroups: readAgencyDefaultFunctionGroups(obj),
        rsvpQuestionPresets: Array.isArray(obj.catalogs.rsvpQuestionPresets)
          ? obj.catalogs.rsvpQuestionPresets
          : [],
      }
    : undefined;
  return {
    ...obj,
    ...(safeCatalogs ? { catalogs: safeCatalogs } : {}),
    wabaConfig: safeWabaConfig,
    wabaPool: safeWabaPool,
    ...(brandLogoSignedUrl ? { brandLogoSignedUrl } : {}),
  };
}

function buildHelpdeskContactsFromDirectory(
  dir: ReturnType<typeof normalizeHospitalityDirectoryInput>,
  venueName?: string,
  leadPartnerName?: string
) {
  if (!dir) return [];
  const contacts: any[] = [];
  if (dir.hotelDeskPhone) {
    contacts.push({
      contactId: 'hd_hotel_desk',
      category: 'hotel_desk',
      label: 'Hotel Check-In & Hospitality Desk',
      contactName: venueName ? `${venueName} Lobby Desk` : 'Hotel Hospitality Desk',
      phoneE164: dir.hotelDeskPhone,
    });
  }
  if (dir.transportDeskPhone) {
    contacts.push({
      contactId: 'hd_transport',
      category: 'transport',
      label: 'Transport & Airport Shuttles',
      contactName: 'Transport Coordinator',
      phoneE164: dir.transportDeskPhone,
    });
  }
  if (dir.medicalDeskPhone) {
    contacts.push({
      contactId: 'hd_medical',
      category: 'medical_wheelchair',
      label: 'Medical & Elder Care Desk',
      contactName: '24x7 Medical Assist',
      phoneE164: dir.medicalDeskPhone,
    });
  }
  if (dir.plannerConciergePhone) {
    contacts.push({
      contactId: 'hd_planner',
      category: 'planner_desk',
      label: 'Planner Concierge Desk',
      contactName: leadPartnerName || 'Lead Wedding Planner',
      phoneE164: dir.plannerConciergePhone,
    });
  }
  return contacts;
}

async function generateUniqueWeddingSlug(partner1: string, partner2: string, startDate?: string | Date) {
  const cleanPart = (s: string) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 12);
  const p1 = cleanPart(partner1) || 'bride';
  const p2 = cleanPart(partner2) || 'groom';
  const parsed = startDate ? new Date(startDate) : new Date();
  const yr = !Number.isNaN(parsed.getTime()) ? parsed.getFullYear() : new Date().getFullYear();
  let candidate = `${p1}-${p2}-${yr}`;
  if (candidate.length < 5) candidate = `${candidate}-weds`;
  const Wedding = getWeddingModelDef();
  if (await Wedding.exists({ subdomainSlug: candidate })) {
    candidate = `${candidate}-${generateUrlToken(2).toLowerCase()}`;
  }
  return assertValidWeddingSlug(candidate);
}

function buildScopedWeddingMongoQuery(
  user: WeddingUserJwtPayload,
  opts: { includeDemo?: boolean; demoOnly?: boolean } = {}
): Record<string, any> {
  const query: Record<string, any> = { agencyId: user.agencyId };
  if (opts.demoOnly) {
    query.isDemo = true;
  } else if (!opts.includeDemo) {
    query.isDemo = { $ne: true };
  }
  const isSuperAdmin = (user.agencyRole || 'super_admin') === 'super_admin';
  if (!isSuperAdmin) {
    const scopedIds = Array.from(
      new Set([
        ...(user.allowedWeddingIds || []),
        ...((user.weddingPermissions || []).map((p) => p.weddingId)),
      ])
    )
      .filter((id) => Types.ObjectId.isValid(String(id)))
      .map((id) => new Types.ObjectId(String(id)));
    query._id = { $in: scopedIds };
  }
  return query;
}

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.use(requireWeddingPlanner);
router.use(requireActiveWeddingBilling);

// Registered before `router.use('/weddings/:weddingId', ...)` so `'by-slug'` is never captured as `:weddingId`.
router.get('/weddings/by-slug/:slug', async (req: Request, res: Response) => {
  try {
    const wedding = await getWeddingModelDef().findOne({
      subdomainSlug: String(req.params.slug).toLowerCase().trim(),
      agencyId: req.weddingUser!.agencyId,
    });
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });
    await assertWeddingVisibleForRole(wedding, 'planner');
    const access = getUserWeddingAccessLevel(
      req.weddingUser!,
      String(wedding.agencyId),
      String(wedding._id)
    );
    if (access === 'none') {
      return res.status(403).json({
        code: 'WEDDING_ACCESS_DENIED',
        error: 'You are not assigned to this wedding.',
      });
    }
    return res.json({
      weddingId: String(wedding._id),
      slug: wedding.subdomainSlug,
      myAccess: access,
      wedding,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// Centralized per-wedding access & view/edit RBAC enforcement for all `/weddings/:weddingId/*` endpoints.
router.use('/weddings/:weddingId', async (req: Request, res: Response, next) => {
  try {
    const weddingId = String(req.params.weddingId || '');
    if (weddingId === 'by-slug') {
      return next();
    }
    if (!Types.ObjectId.isValid(weddingId)) {
      return res.status(404).json({ error: 'Wedding not found.' });
    }
    const wedding = await getWeddingModelDef()
      .findOne({ _id: weddingId, agencyId: req.weddingUser!.agencyId })
      .select('_id agencyId')
      .lean();
    if (!wedding) {
      return res.status(404).json({ error: 'Wedding not found.' });
    }
    const access = getUserWeddingAccessLevel(
      req.weddingUser!,
      String(wedding.agencyId),
      String(wedding._id)
    );
    if (access === 'none') {
      return res.status(403).json({
        code: 'WEDDING_ACCESS_DENIED',
        error: 'You do not have access to this wedding.',
      });
    }
    const isReadOnlyMethod =
      req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS';
    const isEditRequestRoute = req.path === '/request-edit-access' && req.method === 'POST';
    const isPipoReadCapableChat = req.path === '/pipo/chat' && req.method === 'POST';
    if (!isReadOnlyMethod && !isEditRequestRoute && !isPipoReadCapableChat && access !== 'edit') {
      return res.status(403).json({
        code: 'WEDDING_EDIT_ACCESS_REQUIRED',
        error:
          'You currently have view-only access to this wedding. Request edit access from your Super Admin.',
      });
    }
    return next();
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Invalid wedding scope.' });
  }
});

router.get('/weddings/:weddingId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const access = getUserWeddingAccessLevel(
      req.weddingUser!,
      String(wedding.agencyId),
      String(wedding._id)
    );
    return res.json({
      wedding: {
        ...wedding.toObject(),
        functionGroups: readWeddingFunctionGroups(wedding),
        myAccess: access,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// Live Event Control sub-router retired in Phase 1 (backup: backup/moments-future-scope).
// Walk-in & Caterer Link moved directly into plannerRoutes below; ceremony override stays at /ceremonies/override.

router.get('/agency', async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const isDevMode = process.env.NODE_ENV !== 'production';
    let agency = await getAgencyModel().findById(agencyId);

    // Ensure Dev Studio agencies never remain stuck at 0 credits from legacy defaults
    if (
      isDevMode &&
      agency &&
      (agency.slug?.startsWith('tharo-royal-events') || agency.name?.includes('Dev Studio')) &&
      agency.entitlements?.planType === 'free_sandbox' &&
      (agency.entitlements?.eventCreditsRemaining ?? 0) === 0
    ) {
      agency.entitlements.planType = 'pro_agency';
      agency.entitlements.eventCreditsRemaining = 25;
      agency.entitlements.maxActiveWeddings = 100;
      agency.entitlements.maxAdminSeats = 10;
      agency.entitlements.maxGuestsPerWedding = 2500;
      agency.entitlements.updatedAt = new Date();
      await agency.save();
    }

    const isSuperAdmin = (req.weddingUser!.agencyRole || 'super_admin') === 'super_admin';
    const [demoVis, pendingEditRequestsCount, launchpad] = await Promise.all([
      getAgencyDemoVisibility(agencyId),
      isSuperAdmin
        ? getEditAccessRequestModel().countDocuments({ agencyId, status: 'pending' })
        : Promise.resolve(0),
      computeAgencyLaunchpadState(agency),
    ]);
    return res.json({
      agency: await serializeAgencyForClient(agency),
      user: req.weddingUser,
      demoModeAvailable: demoVis.demoModeAvailable,
      demoVisibility: demoVis,
      isDevMode,
      maxAdminSeats: getAgencyMaxAdminSeats(agency?.entitlements),
      pendingEditRequestsCount,
      launchpad,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/agency/logo/upload-url', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const mimeType = String(req.body?.mimeType || 'image/webp').trim().toLowerCase();
    if (!['image/webp', 'image/png', 'image/jpeg', 'image/jpg'].includes(mimeType)) {
      return res.status(400).json({ error: 'Only WEBP, PNG, or JPG letterhead logos are supported.' });
    }
    const fileName = String(req.body?.fileName || 'agency-logo.webp').trim();
    const fileSizeBytes =
      req.body?.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined;
    const upload = await issuePresignedUploadUrl({
      agencyId,
      category: 'agency_logo',
      fileName,
      mimeType,
      fileSizeBytes,
    });
    return res.json(upload);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.patch('/agency', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const agency = await getAgencyModel().findById(agencyId);
    if (!agency) return res.status(404).json({ error: 'Agency not found.' });

    const body = req.body || {};
    let syncCoreName = false;
    if (body.name !== undefined) {
      const nextName = String(body.name || '').trim().slice(0, 120);
      if (!nextName) return res.status(400).json({ error: 'Agency display name cannot be empty.' });
      if (nextName !== agency.name) syncCoreName = true;
      agency.name = nextName;
    }
    if (body.legalName !== undefined) {
      agency.legalName = String(body.legalName || '').trim().slice(0, 160) || undefined;
    }
    if (body.gstin !== undefined) {
      const cleanGst = String(body.gstin || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
      agency.gstin = cleanGst || undefined;
    }
    if (body.billingStateCode !== undefined) {
      const rawCode = String(body.billingStateCode || '').trim();
      if (!rawCode) {
        agency.billingStateCode = undefined;
        agency.billingStateName = undefined;
      } else {
        const normCode = normalizeStateCode(rawCode);
        if (!normCode) {
          return res.status(400).json({ error: 'Select a valid 2-digit Indian GST state code.' });
        }
        agency.billingStateCode = normCode;
        agency.billingStateName = getIndianGstStateName(normCode);
      }
    }
    if (body.billingStateName !== undefined && body.billingStateCode === undefined) {
      agency.billingStateName = String(body.billingStateName || '').trim().slice(0, 80) || undefined;
    }
    if (body.billingAddress !== undefined) {
      agency.billingAddress = String(body.billingAddress || '').trim().slice(0, 300) || undefined;
    }
    if (body.brandAccentHex !== undefined) {
      const hex = String(body.brandAccentHex || '').trim();
      if (!/^#[0-9a-fA-F]{3,8}$/.test(hex)) {
        return res.status(400).json({ error: 'Brand accent must be a valid hex color (e.g. #B45309).' });
      }
      agency.brandAccentHex = hex;
    }
    if (body.brandLogoStorageKey !== undefined) {
      const rawKey = String(body.brandLogoStorageKey || '').trim();
      if (!rawKey) {
        agency.brandLogoStorageKey = undefined;
        agency.brandLogoUrl = undefined;
      } else {
        const cleanKey = assertValidWeddingStorageKey(rawKey, { agencyId });
        agency.brandLogoStorageKey = cleanKey;
        await markPendingUploadsAttached([cleanKey]).catch(() => null);
      }
    }
    if (body.brandLogoUrl !== undefined) {
      const rawUrl = String(body.brandLogoUrl || '').trim().slice(0, 400);
      if (!rawUrl) {
        agency.brandLogoUrl = undefined;
      } else if (/^https?:\/\//i.test(rawUrl)) {
        agency.brandLogoUrl = rawUrl;
      } else {
        return res.status(400).json({ error: 'Brand logo URL must start with http:// or https://.' });
      }
    }
    if (body.defaultWhatsappFooter !== undefined) {
      agency.defaultWhatsappFooter = String(body.defaultWhatsappFooter || '').trim().slice(0, 180) || undefined;
    }
    if (body.customDomain !== undefined) {
      const stripped = String(body.customDomain || '')
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .split('/')[0]
        .split(':')[0]
        .trim();
      if (!stripped) {
        agency.customDomain = undefined;
        agency.customDomainStatus = 'unconfigured';
      } else if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(stripped)) {
        return res.status(400).json({ error: 'Enter a valid custom hostname (e.g. weds.youragency.com).' });
      } else {
        if (agency.customDomain !== stripped || !agency.customDomainStatus || agency.customDomainStatus === 'unconfigured') {
          agency.customDomainStatus = 'pending_dns';
        }
        agency.customDomain = stripped;
      }
    }
    if (body.defaultCountry !== undefined) {
      agency.defaultCountry = String(body.defaultCountry || 'IN').trim().toUpperCase().slice(0, 4) || 'IN';
    }
    if (body.defaultTimezone !== undefined) {
      agency.defaultTimezone = String(body.defaultTimezone || 'Asia/Kolkata').trim().slice(0, 64) || 'Asia/Kolkata';
    }
    if (body.launchpadDismissed !== undefined) {
      agency.launchpadDismissed = Boolean(body.launchpadDismissed);
    }

    if (body.governanceDefaults && typeof body.governanceDefaults === 'object') {
      const cur = agency.governanceDefaults || {
        defaultIdRetentionDays: 10,
        defaultGalleryRetentionDays: 45,
        whatsappQuietHoursEnabled: true,
        whatsappQuietHoursStart: '22:00',
        whatsappQuietHoursEnd: '07:00',
        requireHostESignBeforeBroadcast: false,
        requireCoPlannerConfirmForHighRisk: false,
        defaultHostPermissions: { ...DEFAULT_HOST_PERMISSIONS },
      };
      const g = body.governanceDefaults;
      const clampDays = (v: any, fallback: number) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.max(1, Math.min(365, Math.floor(n))) : fallback;
      };
      const hhmm = (v: any, fallback: string) => {
        const s = String(v || '').trim();
        return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : fallback;
      };
      const nextHostPerms = {
        ...DEFAULT_HOST_PERMISSIONS,
        ...(cur.defaultHostPermissions || {}),
        ...(g.defaultHostPermissions && typeof g.defaultHostPermissions === 'object'
          ? {
              ...(g.defaultHostPermissions.canOverrideCeremonies !== undefined
                ? { canOverrideCeremonies: Boolean(g.defaultHostPermissions.canOverrideCeremonies) }
                : {}),
              ...(g.defaultHostPermissions.canSendBroadcasts !== undefined
                ? { canSendBroadcasts: Boolean(g.defaultHostPermissions.canSendBroadcasts) }
                : {}),
              ...(g.defaultHostPermissions.canApproveThemes !== undefined
                ? { canApproveThemes: Boolean(g.defaultHostPermissions.canApproveThemes) }
                : {}),
              ...(g.defaultHostPermissions.canModerateMoments !== undefined
                ? { canModerateMoments: Boolean(g.defaultHostPermissions.canModerateMoments) }
                : {}),
              ...(g.defaultHostPermissions.canManageGuestRequests !== undefined
                ? { canManageGuestRequests: Boolean(g.defaultHostPermissions.canManageGuestRequests) }
                : {}),
            }
          : {}),
      };
      agency.governanceDefaults = {
        defaultIdRetentionDays:
          g.defaultIdRetentionDays !== undefined
            ? clampDays(g.defaultIdRetentionDays, cur.defaultIdRetentionDays)
            : cur.defaultIdRetentionDays,
        defaultGalleryRetentionDays:
          g.defaultGalleryRetentionDays !== undefined
            ? clampDays(g.defaultGalleryRetentionDays, cur.defaultGalleryRetentionDays)
            : cur.defaultGalleryRetentionDays,
        whatsappQuietHoursEnabled:
          g.whatsappQuietHoursEnabled !== undefined
            ? Boolean(g.whatsappQuietHoursEnabled)
            : cur.whatsappQuietHoursEnabled,
        whatsappQuietHoursStart:
          g.whatsappQuietHoursStart !== undefined
            ? hhmm(g.whatsappQuietHoursStart, cur.whatsappQuietHoursStart)
            : cur.whatsappQuietHoursStart,
        whatsappQuietHoursEnd:
          g.whatsappQuietHoursEnd !== undefined
            ? hhmm(g.whatsappQuietHoursEnd, cur.whatsappQuietHoursEnd)
            : cur.whatsappQuietHoursEnd,
        requireHostESignBeforeBroadcast:
          g.requireHostESignBeforeBroadcast !== undefined
            ? Boolean(g.requireHostESignBeforeBroadcast)
            : cur.requireHostESignBeforeBroadcast,
        requireCoPlannerConfirmForHighRisk:
          g.requireCoPlannerConfirmForHighRisk !== undefined
            ? Boolean(g.requireCoPlannerConfirmForHighRisk)
            : cur.requireCoPlannerConfirmForHighRisk,
        defaultHostPermissions: nextHostPerms,
      };
      agency.markModified('governanceDefaults');
    }

    if (body.wabaCompliance && typeof body.wabaCompliance === 'object') {
      const cur = agency.wabaCompliance || {
        sharedWabaCollisionPolicy: 'tag_unassigned' as const,
        defaultFallbackTemplateLocale: 'en',
        maxRetryAttempts: 3,
        retryBackoffMinutes: 5,
      };
      const wc = body.wabaCompliance;
      const validPolicies = new Set(['tag_unassigned', 'route_latest_active', 'route_first_match']);
      agency.wabaCompliance = {
        sharedWabaCollisionPolicy: validPolicies.has(String(wc.sharedWabaCollisionPolicy || ''))
          ? wc.sharedWabaCollisionPolicy
          : cur.sharedWabaCollisionPolicy,
        defaultFallbackTemplateLocale:
          wc.defaultFallbackTemplateLocale !== undefined
            ? String(wc.defaultFallbackTemplateLocale || 'en').trim().slice(0, 10) || 'en'
            : cur.defaultFallbackTemplateLocale,
        maxRetryAttempts:
          wc.maxRetryAttempts !== undefined && Number.isFinite(Number(wc.maxRetryAttempts))
            ? Math.max(1, Math.min(5, Math.floor(Number(wc.maxRetryAttempts))))
            : cur.maxRetryAttempts,
        retryBackoffMinutes:
          wc.retryBackoffMinutes !== undefined && Number.isFinite(Number(wc.retryBackoffMinutes))
            ? Math.max(1, Math.min(60, Math.floor(Number(wc.retryBackoffMinutes))))
            : cur.retryBackoffMinutes,
      };
      agency.markModified('wabaCompliance');
    }

    if (body.catalogs && typeof body.catalogs === 'object') {
      const cur = agency.catalogs || {
        dietaryOptions: [],
        beverageOptions: [],
        defaultFunctionGroups: [],
        rsvpQuestionPresets: [],
      };
      const currentDefaultGroups = readAgencyDefaultFunctionGroups(agency);
      const cat = body.catalogs;
      const slugKey = (label: string, idx: number) =>
        label
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 40) || `item_${idx + 1}`;
      const validScopes = new Set(['individual', 'couple', 'sahparivar', 'named_only']);
      const rawDefaultGroups = Array.isArray(cat.defaultFunctionGroups)
        ? cat.defaultFunctionGroups
        : Array.isArray(cat.defaultInviteTiers)
        ? cat.defaultInviteTiers
        : null;
      agency.catalogs = {
        dietaryOptions: Array.isArray(cat.dietaryOptions)
          ? cat.dietaryOptions
              .slice(0, 30)
              .map((d: any, idx: number) => {
                const label = String(d?.label || '').trim().slice(0, 80);
                if (!label) return null;
                return {
                  key: String(d?.key || '').trim() || slugKey(label, idx),
                  label,
                  enabled: d?.enabled !== false,
                  isNonVeg: Boolean(d?.isNonVeg),
                  isChauviharEarlyMeal: Boolean(d?.isChauviharEarlyMeal),
                };
              })
              .filter(Boolean)
          : cur.dietaryOptions,
        beverageOptions: Array.isArray(cat.beverageOptions)
          ? cat.beverageOptions
              .slice(0, 30)
              .map((b: any, idx: number) => {
                const label = String(b?.label || '').trim().slice(0, 80);
                if (!label) return null;
                return {
                  key: String(b?.key || '').trim() || slugKey(label, idx),
                  label,
                  enabled: b?.enabled !== false,
                };
              })
              .filter(Boolean)
          : cur.beverageOptions,
        defaultFunctionGroups: rawDefaultGroups
          ? rawDefaultGroups
              .slice(0, 20)
              .map((t: any, idx: number) => {
                const label = String(t?.label || '').trim().slice(0, 80);
                if (!label) return null;
                const scope = validScopes.has(String(t?.defaultInviteScope || ''))
                  ? String(t.defaultInviteScope)
                  : 'sahparivar';
                return {
                  groupId: String(t?.groupId || t?.tierId || '').trim() || `fg_${slugKey(label, idx)}`,
                  label,
                  description: t?.description ? String(t.description).trim().slice(0, 180) : undefined,
                  defaultInviteScope: scope as any,
                  defaultSeatCap:
                    scope === 'individual'
                      ? 1
                      : scope === 'couple'
                      ? 2
                      : Math.max(1, Math.min(30, Math.floor(Number(t?.defaultSeatCap || 4)))),
                };
              })
              .filter(Boolean)
          : currentDefaultGroups,
        defaultInviteTiers: undefined,
        rsvpQuestionPresets: Array.isArray(cat.rsvpQuestionPresets)
          ? cat.rsvpQuestionPresets
              .slice(0, 25)
              .map((q: any, idx: number) => {
                const label = String(q?.label || '').trim().slice(0, 120);
                if (!label) return null;
                return {
                  key: String(q?.key || '').trim() || slugKey(label, idx),
                  label,
                  enabled: q?.enabled !== false,
                };
              })
              .filter(Boolean)
          : cur.rsvpQuestionPresets,
      };
      agency.markModified('catalogs');
    }

    await agency.save();
    if (syncCoreName) {
      await syncAgencyToCoreTenant(agency).catch(() => null);
    }
    return res.json({ agency: await serializeAgencyForClient(agency) });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/agency/billing-ledger', async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const agency = await getAgencyModel().findById(agencyId).lean();
    if (!agency) return res.status(404).json({ error: 'Agency not found.' });

    const [weddings, jobAgg] = await Promise.all([
      getWeddingModelDef()
        .find({ agencyId })
        .select('_id title subdomainSlug status isDemo createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      getMessageJobModel().aggregate([
        { $match: { agencyId: agency._id } },
        {
          $group: {
            _id: {
              weddingId: '$weddingId',
              templateCategory: '$templateCategory',
              autoStage: '$autoStage',
              status: '$status',
            },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const spendByWedding = new Map<
      string,
      {
        weddingId: string;
        weddingTitle: string;
        status: string;
        isDemo: boolean;
        marketingSent: number;
        utilitySent: number;
        authSent: number;
        serviceSent: number;
        failedCount: number;
        estimatedMetaInr: number;
      }
    >();

    for (const w of weddings) {
      spendByWedding.set(String(w._id), {
        weddingId: String(w._id),
        weddingTitle: String(w.title || 'Untitled Wedding'),
        status: String(w.status || 'draft'),
        isDemo: Boolean(w.isDemo),
        marketingSent: 0,
        utilitySent: 0,
        authSent: 0,
        serviceSent: 0,
        failedCount: 0,
        estimatedMetaInr: 0,
      });
    }

    for (const row of jobAgg) {
      const wid = String(row?._id?.weddingId || '');
      if (!wid) continue;
      const bucket = spendByWedding.get(wid) || {
        weddingId: wid,
        weddingTitle: 'Archived Wedding',
        status: 'archived',
        isDemo: false,
        marketingSent: 0,
        utilitySent: 0,
        authSent: 0,
        serviceSent: 0,
        failedCount: 0,
        estimatedMetaInr: 0,
      };
      const count = Number(row.count || 0);
      const st = String(row?._id?.status || '');
      if (st === 'failed') {
        bucket.failedCount += count;
      } else if (st === 'sent') {
        const cat = String(row?._id?.templateCategory || 'utility_template');
        const stage = String(row?._id?.autoStage || '');
        if (cat === 'service_24h') {
          bucket.serviceSent += count;
          const freeLimit = 1000;
          const billableService = Math.max(0, bucket.serviceSent - freeLimit);
          const prevBillable = Math.max(0, bucket.serviceSent - count - freeLimit);
          bucket.estimatedMetaInr += Math.max(0, billableService - prevBillable) * 0.12;
        } else if (cat === 'auth_template' || cat === 'authentication') {
          bucket.authSent += count;
          bucket.estimatedMetaInr += count * 0.12;
        } else if (cat === 'marketing_template' || cat === 'marketing' || stage === 'invite' || stage === 'custom_group') {
          bucket.marketingSent += count;
          bucket.estimatedMetaInr += count * 0.88;
        } else {
          bucket.utilitySent += count;
          bucket.estimatedMetaInr += count * 0.12;
        }
      }
      spendByWedding.set(wid, bucket);
    }

    const perWeddingMetaSpend = Array.from(spendByWedding.values()).map((item) => ({
      ...item,
      estimatedMetaInr: Number(item.estimatedMetaInr.toFixed(2)),
    }));
    const activeWeddingsCount = weddings.filter(
      (w) => !w.isDemo && ['draft', 'active', 'live'].includes(String(w.status))
    ).length;
    const totals = perWeddingMetaSpend.reduce(
      (acc, cur) => ({
        marketingSent: acc.marketingSent + cur.marketingSent,
        utilitySent: acc.utilitySent + cur.utilitySent,
        authSent: acc.authSent + cur.authSent,
        serviceSent: acc.serviceSent + cur.serviceSent,
        failedCount: acc.failedCount + cur.failedCount,
        estimatedMetaInr: Number((acc.estimatedMetaInr + cur.estimatedMetaInr).toFixed(2)),
      }),
      { marketingSent: 0, utilitySent: 0, authSent: 0, serviceSent: 0, failedCount: 0, estimatedMetaInr: 0 }
    );

    const serialized = await serializeAgencyForClient(agency);
    return res.json({
      entitlements: serialized?.entitlements || agency.entitlements,
      maxAdminSeats: getAgencyMaxAdminSeats(agency.entitlements),
      activeWeddingsCount,
      creditLedger: [...(agency.creditLedger || [])].reverse(),
      perWeddingMetaSpend,
      totals,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/agency/compliance-status', async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const agency = await getAgencyModel().findById(agencyId).lean();
    if (!agency) return res.status(404).json({ error: 'Agency not found.' });

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [webhooks, deliveryStatsRaw, optOuts, weddings] = await Promise.all([
      getWebhookSubscriptionModel()
        .find({ agencyId: agency._id })
        .select('_id name targetUrl events isActive lastDeliveredAt failureCount createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      getMessageJobModel().aggregate([
        { $match: { agencyId: agency._id, createdAt: { $gte: sevenDaysAgo } } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            retriedCount: { $sum: { $cond: [{ $gt: ['$attempts', 1] }, 1, 0] } },
          },
        },
      ]),
      getHouseholdModel()
        .find({ agencyId: agency._id, whatsappOptOut: true })
        .select('_id weddingId householdName primaryPhoneE164 updatedAt')
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean(),
      getWeddingModelDef()
        .find({ agencyId: agency._id })
        .select('_id title subdomainSlug')
        .lean(),
    ]);

    const weddingTitleMap = new Map(weddings.map((w) => [String(w._id), String(w.title || 'Wedding')]));
    const deliveryHealth7d = {
      queued: 0,
      processing: 0,
      paused_sender_offboarded: 0,
      sent: 0,
      failed: 0,
      cancelled: 0,
      simulated: 0,
      retriedCount: 0,
    };
    for (const row of deliveryStatsRaw) {
      const st = String(row?._id || '');
      const count = Number(row.count || 0);
      if (st in deliveryHealth7d) {
        (deliveryHealth7d as any)[st] = count;
      }
      deliveryHealth7d.retriedCount += Number(row.retriedCount || 0);
    }

    const serialized = await serializeAgencyForClient(agency);
    return res.json({
      wabaConfig: serialized?.wabaConfig || null,
      wabaPool: serialized?.wabaPool || [],
      wabaCompliance: agency.wabaCompliance || {
        sharedWabaCollisionPolicy: 'tag_unassigned',
        defaultFallbackTemplateLocale: 'en',
        maxRetryAttempts: 3,
        retryBackoffMinutes: 5,
      },
      webhooks: webhooks.map((wh) => ({
        _id: String(wh._id),
        name: wh.name,
        targetUrl: wh.targetUrl,
        events: wh.events || ['*'],
        isActive: wh.isActive !== false,
        lastDeliveredAt: wh.lastDeliveredAt || null,
        failureCount: Number(wh.failureCount || 0),
      })),
      deliveryHealth7d,
      optOutRegistry: optOuts.map((hh) => ({
        householdId: String(hh._id),
        weddingId: String(hh.weddingId),
        weddingTitle: weddingTitleMap.get(String(hh.weddingId)) || 'Wedding',
        householdName: hh.householdName,
        phoneE164: hh.primaryPhoneE164 || '',
        updatedAt: hh.updatedAt,
      })),
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/agency/plan', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({
        code: 'PROD_PAYMENT_VERIFICATION_REQUIRED',
        error: 'Direct plan upgrades are disabled in production. Please complete verified Cashfree checkout.',
      });
    }
    const agencyId = req.weddingUser!.agencyId;
    const { action, planType, customEventsCount, maxGuestsPerWedding } = req.body || {};
    const agency = await upgradeAgencyPlanOrCustomCredits(agencyId, {
      action: action || 'select_plan',
      planType,
      customEventsCount,
      maxGuestsPerWedding,
    });
    return res.json({ agency: await serializeAgencyForClient(agency) });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Authoritative Wedding Billing Catalog, GST Preview, Orders & Ledger (`GET /api/wedding/planner/billing/catalog`).
 */
router.get('/billing/catalog', async (req: Request, res: Response) => {
  try {
    const data = await getWeddingBillingCatalogForAgency(req.weddingUser!.agencyId);
    return res.json(data);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Create Server-Priced Cashfree v2026-01-01 Checkout Order (`POST /api/wedding/planner/billing/checkout`).
 */
router.post('/billing/checkout', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const { skuCode, quantity, weddingId, returnUrl } = req.body || {};
    const result = await createWeddingCheckoutOrder({
      agencyId: req.weddingUser!.agencyId,
      userId: req.weddingUser!.userId,
      userName: req.weddingUser!.name,
      skuCode,
      quantity,
      weddingId,
      returnUrl,
    });
    return res.status(201).json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Return-URL Order Reconciliation (`GET /api/wedding/planner/billing/orders/:orderId/verify`).
 */
router.get('/billing/orders/:orderId/verify', async (req: Request, res: Response) => {
  try {
    const order = await verifyWeddingOrderWithCashfree({
      agencyId: req.weddingUser!.agencyId,
      orderId: String(req.params.orderId || '').trim(),
    });
    return res.json({ order });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Agency-Scoped Presigned GST Tax Invoice PDF Download (`GET /api/wedding/planner/billing/invoices/:orderId/pdf`).
 */
router.get('/billing/invoices/:orderId/pdf', async (req: Request, res: Response) => {
  try {
    const out = await getWeddingOrderInvoiceDownloadUrl({
      agencyId: req.weddingUser!.agencyId,
      orderId: String(req.params.orderId || '').trim(),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.get('/presets', async (req: Request, res: Response) => {
  try {
    await ensureSystemPresetsSeeded();
    const [themes, tonePacks] = await Promise.all([
      getThemePresetModel().find({ isActive: { $ne: false } }).sort({ isSystem: -1, createdAt: 1 }).lean(),
      getCommunityTonePackModel()
        .find({ $or: [{ scope: 'system' }, { agencyId: req.weddingUser!.agencyId }] })
        .lean(),
    ]);
    return res.json({ themes, tonePacks });
  } catch (err: any) {
    return res.status(err?.status || 500).json({ error: err?.message || 'Failed to load theme presets.' });
  }
});

router.get('/weddings', async (req: Request, res: Response) => {
  try {
    const user = req.weddingUser!;
    const agencyId = user.agencyId;
    const isSuperAdmin = (user.agencyRole || 'super_admin') === 'super_admin';
    const demoVis = await getAgencyDemoVisibility(agencyId);
    const includeDemo = req.query.includeDemo === '1' && demoVis.demoModeAvailable;

    const query = buildScopedWeddingMongoQuery(user, { includeDemo });
    const rawWeddings = await getWeddingModelDef().find(query).sort({ createdAt: -1 }).lean();
    const weddingIds = rawWeddings.map((w) => w._id as Types.ObjectId);
    const statsByWeddingId = await fetchAgencyWeddingsLiveStats(String(agencyId), weddingIds);

    const weddings = rawWeddings.map((w) => ({
      ...w,
      wabaAddonUnlocked: Boolean(w.wabaAddonUnlocked),
      guestCapBoost: Number(w.guestCapBoost || 0),
      daysCount: computeInclusiveWeddingDays(w.startDate, w.endDate),
      stats: statsByWeddingId[String(w._id)] || {
        ceremoniesCount: 0,
        householdsCount: 0,
        confirmedGuests: 0,
        pendingGuests: 0,
        declinedGuests: 0,
        totalGuests: 0,
        roomsAssigned: 0,
        roomsTotal: 0,
        pickupsTotal: 0,
      },
      myAccess: getUserWeddingAccessLevel(user, String(w.agencyId), String(w._id)),
    }));

    let demoWedding: any = null;
    if (isSuperAdmin && demoVis.demoModeAvailable) {
      const demoDoc = await getWeddingModelDef()
        .findOne({ agencyId, isDemo: true })
        .sort({ createdAt: -1 })
        .lean();
      if (demoDoc) {
        demoWedding = {
          ...demoDoc,
          myAccess: 'edit' as const,
        };
      }
    }

    const agencyDocForLaunchpad = await getAgencyModel().findById(agencyId).lean();
    const launchpad = await computeAgencyLaunchpadState(agencyDocForLaunchpad);

    return res.json({ weddings, demoWedding, demoVisibility: demoVis, launchpad });
  } catch (err: any) {
    return res.status(err?.status || 500).json({ error: err?.message || 'Failed to load weddings.' });
  }
});

router.get('/demo', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const demoVis = await getAgencyDemoVisibility(agencyId);
    if (!demoVis.demoModeAvailable) {
      return res.status(403).json({
        code: 'DEMO_DISABLED_IN_PRODUCTION',
        demoModeAvailable: false,
        demoVisibility: demoVis,
        error: 'Pre-Sale Demo Mode is disabled in production.',
      });
    }
    const readonly = req.query.readonly === '1';
    const demoWedding = readonly
      ? await getWeddingModelDef().findOne({ agencyId, isDemo: true })
      : await ensureDemoWeddingForAgency(agencyId);
    return res.json({
      wedding: demoWedding
        ? {
            ...demoWedding.toObject(),
            myAccess: 'edit' as const,
          }
        : null,
      demoModeAvailable: demoVis.demoModeAvailable,
      demoVisibility: demoVis,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/chats/overview', async (req: Request, res: Response) => {
  try {
    const user = req.weddingUser!;
    const agencyId = user.agencyId;
    const demoVis = await getAgencyDemoVisibility(agencyId);
    const includeDemo = req.query.includeDemo === '1' && demoVis.demoModeAvailable;
    const query = buildScopedWeddingMongoQuery(user, { includeDemo });
    const accessibleWeddings = await getWeddingModelDef().find(query).sort({ createdAt: -1 }).lean();
    const out = await getMultiWeddingChatsOverview({
      agencyId,
      accessibleWeddings,
      weddingId: req.query.weddingId ? String(req.query.weddingId) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/demo/load', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const demoVis = await getAgencyDemoVisibility(agencyId);
    if (!demoVis.demoModeAvailable) {
      return res.status(403).json({
        code: 'DEMO_DISABLED_IN_PRODUCTION',
        demoModeAvailable: false,
        demoVisibility: demoVis,
        error: 'Demo Data sandbox is disabled in production.',
      });
    }
    const demoWedding = await ensureDemoWeddingForAgency(agencyId);
    return res.json({
      wedding: {
        ...demoWedding.toObject(),
        myAccess: 'edit' as const,
      },
      demoModeAvailable: demoVis.demoModeAvailable,
      demoVisibility: demoVis,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/demo/reset', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const wedding = await resetDemoWeddingForAgency(req.weddingUser!.agencyId);
    return res.json({
      wedding: {
        ...wedding.toObject(),
        myAccess: 'edit' as const,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
  }
});

router.delete('/demo', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const out = await clearDemoWeddingForAgency(req.weddingUser!.agencyId);
    return res.json({ cleared: true, ...out });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  const agencyId = req.weddingUser!.agencyId;
  const {
    title,
    partner1,
    partner2,
    coupleRoles,
    parentsNames,
    hashtag,
    estimatedGuests,
    estimatedRoomBlocks,
    subdomainSlug,
    startDate,
    endDate,
    venueCity,
    venueName,
    venueMapUrl,
    venueSetting = 'city_banquet',
    weddingMode = 'destination',
    community = 'hindu',
    customCommunityLabel,
    dietaryPreset = 'custom',
    dietaryPresets,
    venueCountry,
    venueTimezone,
    sacredCrest,
    themePresetKey = 'royal_haveli',
    tonePackKey = 'pack_modern_en',
    enabledLocales = ['en', 'hi'],
    defaultLocale = 'en',
    idRetentionDays,
    galleryRetentionDays,
    hostPermissions,
    leadPartnerName,
    leadPartnerPhone,
    leadPartnerPhoneE164,
    hospitalityDirectory,
    autoSeedCeremonies = true,
  } = req.body || {};

  let creditConsumed = false;
  const createAsDevDemo =
    Boolean(req.body?.isDemo) && process.env.NODE_ENV !== 'production';
  try {
    const rawSlug = String(subdomainSlug || '').trim();
    const cleanSlug =
      !rawSlug || rawSlug === 'auto'
        ? await generateUniqueWeddingSlug(partner1, partner2, startDate)
        : assertValidWeddingSlug(rawSlug);
    if (await getWeddingModelDef().exists({ subdomainSlug: cleanSlug })) {
      return res.status(409).json({
        code: 'SLUG_ALREADY_TAKEN',
        error: 'This URL slug is already in use by another wedding.',
      });
    }
    await assertCanCreateWedding(agencyId, createAsDevDemo);
    await ensureSystemPresetsSeeded();

    const normalizedThemeKey =
      themePresetKey === 'classic_nikah_anand' ? 'classic_nikah' : String(themePresetKey).toLowerCase().trim();
    const [preset, tonePack] = await Promise.all([
      getThemePresetModel().findOne({ presetKey: normalizedThemeKey, isActive: { $ne: false } }).lean(),
      getCommunityTonePackModel().findOne({ packKey: tonePackKey }).lean(),
    ]);
    if (!preset) return res.status(400).json({ error: 'ThemePreset not found or inactive.' });

    // Atomically claim 1 event credit BEFORE creating the Wedding so concurrent double-clicks
    // cannot bypass zero credits or double-spend. Refunded in catch if creation fails.
    const creditResult = await consumeCreditForWeddingCreation(agencyId, createAsDevDemo);
    creditConsumed = creditResult.consumedCredit;

    const validSettings: WeddingVenueSetting[] = [
      'palace_fort',
      'beach_resort',
      'hills_garden',
      'temple_heritage',
      'city_banquet',
    ];
    const cleanSetting: WeddingVenueSetting = validSettings.includes(venueSetting)
      ? venueSetting
      : 'city_banquet';
    const cleanMode = weddingMode === 'local' ? 'local' : 'destination';
    const validCommunities: WeddingCommunity[] = [
      'hindu',
      'jain',
      'sikh',
      'muslim',
      'christian',
      'interfaith',
      'other',
    ];
    const cleanCommunity: WeddingCommunity = validCommunities.includes(community)
      ? community
      : 'hindu';

    const start = new Date(startDate);
    const end = new Date(endDate);
    const agencyDocForDefaults = await getAgencyModel().findById(agencyId).lean();
    const gov = agencyDocForDefaults?.governanceDefaults;
    const effectiveIdRetentionDays =
      idRetentionDays !== undefined
        ? Number(idRetentionDays)
        : Number(gov?.defaultIdRetentionDays || 10);
    const effectiveGalleryRetentionDays =
      galleryRetentionDays !== undefined
        ? Number(galleryRetentionDays)
        : Number(gov?.defaultGalleryRetentionDays || 45);
    const retSchedule = computeRetentionSchedule(
      end,
      effectiveIdRetentionDays || 10,
      effectiveGalleryRetentionDays || 45
    );

    const cleanLeadPartnerName = leadPartnerName ? String(leadPartnerName).trim().slice(0, 100) : undefined;
    const rawLeadPhone = leadPartnerPhoneE164 || leadPartnerPhone;
    const cleanLeadPartnerPhone = rawLeadPhone
      ? normalizeToE164(String(rawLeadPhone), 'IN') || undefined
      : undefined;
    const cleanDir = normalizeHospitalityDirectoryInput(hospitalityDirectory);
    const syncedContacts = buildHelpdeskContactsFromDirectory(cleanDir, venueName, cleanLeadPartnerName);

    const effectiveCountrySource =
      venueCountry !== undefined ? venueCountry : agencyDocForDefaults?.defaultCountry || 'IN';
    const cleanCountry = String(effectiveCountrySource || 'IN').trim().toUpperCase().slice(0, 4) || 'IN';
    const effectiveTimezone =
      venueTimezone !== undefined
        ? String(venueTimezone || '').trim()
        : String(agencyDocForDefaults?.defaultTimezone || 'Asia/Kolkata');
    const hasDietaryArrayInput = Array.isArray(dietaryPresets);
    const cleanDietaryPresets: string[] = hasDietaryArrayInput
      ? normalizeDietaryPresetsInput(dietaryPresets) || []
      : dietaryPreset === 'pure_veg'
      ? ['Pure Veg']
      : dietaryPreset === 'jain'
      ? ['Jain']
      : dietaryPreset === 'non_veg_bar'
      ? ['Non-Veg + Bar']
      : [];
    const cleanDietaryPreset: 'pure_veg' | 'jain' | 'non_veg_bar' | 'custom' = hasDietaryArrayInput
      ? cleanDietaryPresets.length > 0
        ? inferLegacyDietaryPresetEnum(cleanDietaryPresets)
        : 'custom'
      : dietaryPreset === 'pure_veg' || dietaryPreset === 'jain' || dietaryPreset === 'non_veg_bar'
      ? dietaryPreset
      : 'custom';
    const baseRsvp = buildDefaultRsvpConfig(tonePackKey);
    if (hasDietaryArrayInput && cleanDietaryPresets.length > 0) {
      const derived = buildRsvpDietaryConfigFromLabels(cleanDietaryPresets);
      baseRsvp.dietaryOptions = derived.dietaryOptions;
      baseRsvp.beverageConfig = {
        ...(baseRsvp.beverageConfig || { label: 'Bar & Beverages', options: [] }),
        enabled: derived.beverageEnabled,
      };
    } else if (!hasDietaryArrayInput && cleanDietaryPreset === 'custom' && agencyDocForDefaults?.catalogs) {
      const cat = agencyDocForDefaults.catalogs;
      if (Array.isArray(cat.dietaryOptions) && cat.dietaryOptions.length > 0) {
        baseRsvp.dietaryOptions = cat.dietaryOptions.map((d: any, idx: number) => ({
          key: String(d.key),
          label: String(d.label),
          enabled: d.enabled !== false,
          ...(d.isNonVeg ? { isNonVeg: true } : {}),
          ...(d.isChauviharEarlyMeal ? { isChauviharEarlyMeal: true } : {}),
          sortOrder: idx + 1,
        }));
      }
      if (Array.isArray(cat.beverageOptions) && cat.beverageOptions.length > 0) {
        baseRsvp.beverageConfig = {
          ...(baseRsvp.beverageConfig || { enabled: false, label: 'Bar & Beverages', options: [] }),
          options: cat.beverageOptions.map((b: any) => ({
            key: String(b.key),
            label: String(b.label),
            enabled: b.enabled !== false,
          })),
        };
      }
      if (Array.isArray(cat.rsvpQuestionPresets) && cat.rsvpQuestionPresets.length > 0 && Array.isArray(baseRsvp.questions)) {
        const presetMap = new Map(cat.rsvpQuestionPresets.map((q: any) => [String(q.key), q]));
        baseRsvp.questions = baseRsvp.questions.map((q: any) => {
          const hit = presetMap.get(String(q.key));
          return hit ? { ...q, enabled: hit.enabled !== false, label: hit.label || q.label } : q;
        });
      }
    }
    const effectiveHostPerms = {
      ...DEFAULT_HOST_PERMISSIONS,
      ...(gov?.defaultHostPermissions || {}),
      ...(hostPermissions && typeof hostPermissions === 'object' ? hostPermissions : {}),
    };
    if (!hasDietaryArrayInput) {
      if (cleanDietaryPreset === 'pure_veg') {
        baseRsvp.dietaryOptions = [
          { key: 'veg', label: 'Pure Veg', enabled: true, sortOrder: 1 },
          { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 2 },
        ];
        baseRsvp.beverageConfig = { ...(baseRsvp.beverageConfig || { label: 'Drinks & Bar Preference', options: [] }), enabled: false };
      } else if (cleanDietaryPreset === 'jain') {
        baseRsvp.dietaryOptions = [
          { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 1 },
          { key: 'veg', label: 'Regular Veg', enabled: true, sortOrder: 2 },
        ];
        baseRsvp.beverageConfig = { ...(baseRsvp.beverageConfig || { label: 'Drinks & Bar Preference', options: [] }), enabled: false };
      } else if (cleanDietaryPreset === 'non_veg_bar') {
        baseRsvp.dietaryOptions = [
          { key: 'veg', label: 'Vegetarian', enabled: true, sortOrder: 1 },
          { key: 'non_veg', label: 'Non-Vegetarian', enabled: true, isNonVeg: true, sortOrder: 2 },
          { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 3 },
        ];
        baseRsvp.beverageConfig = { ...(baseRsvp.beverageConfig || { label: 'Drinks & Bar Preference', options: [] }), enabled: true };
      }
    }

    const normalizedParents = normalizeSplitParentsInput(parentsNames);
    const cleanHashtag = normalizeWeddingHashtag(hashtag);
    const cleanEstimatedGuests = normalizeEstimatedInt(estimatedGuests, 50000);
    const cleanEstimatedRoomBlocks = normalizeEstimatedInt(estimatedRoomBlocks, 10000);
    const validRoles = new Set(['bride', 'groom', 'partner']);
    const p1Role = validRoles.has(coupleRoles?.partner1Role) ? coupleRoles.partner1Role : 'bride';
    const p2Role = validRoles.has(coupleRoles?.partner2Role) ? coupleRoles.partner2Role : 'groom';

    const wedding = await getWeddingModelDef().create({
      agencyId,
      title: String(title || `${partner1} & ${partner2} Wedding`).trim(),
      coupleNames: {
        partner1: String(partner1),
        partner2: String(partner2),
        partner1Role: p1Role,
        partner2Role: p2Role,
      },
      ...(normalizedParents ? { parentsNames: normalizedParents } : {}),
      ...(cleanHashtag ? { hashtag: cleanHashtag } : {}),
      ...(cleanEstimatedGuests !== undefined ? { estimatedGuests: cleanEstimatedGuests } : {}),
      ...(cleanEstimatedRoomBlocks !== undefined ? { estimatedRoomBlocks: cleanEstimatedRoomBlocks } : {}),
      weddingMode: cleanMode,
      community: cleanCommunity,
      ...(customCommunityLabel ? { customCommunityLabel: String(customCommunityLabel).trim().slice(0, 80) } : {}),
      dietaryPreset: cleanDietaryPreset,
      dietaryPresets: cleanDietaryPresets,
      venueCountry: cleanCountry,
      ...(effectiveTimezone ? { venueTimezone: String(effectiveTimezone).trim().slice(0, 64) } : {}),
      venueName: venueName ? String(venueName).trim().slice(0, 160) : undefined,
      venueMapUrl: venueMapUrl && /^https?:\/\//i.test(String(venueMapUrl).trim()) ? String(venueMapUrl).trim() : undefined,
      subdomainSlug: cleanSlug,
      startDate: start,
      endDate: end,
      venueCity: String(venueCity || 'Jaipur').trim(),
      venueSetting: cleanSetting,
      sacredCrest:
        sacredCrest !== undefined
          ? String(sacredCrest).slice(0, 140)
          : tonePack?.recommendedSacredCrest || tonePack?.phrases?.blessingHeader || '',
      ...(cleanDir ? { hospitalityDirectory: cleanDir } : {}),
      ...(syncedContacts.length > 0 ? { helpdeskContacts: syncedContacts } : {}),
      ...(cleanDir?.hotelDeskPhone || cleanDir?.plannerConciergePhone
        ? { hospitalityDeskPhoneE164: cleanDir.hotelDeskPhone || cleanDir.plannerConciergePhone }
        : {}),
      ...(cleanLeadPartnerName ? { leadPartnerName: cleanLeadPartnerName } : {}),
      ...(cleanLeadPartnerPhone ? { leadPartnerPhoneE164: cleanLeadPartnerPhone } : {}),
      hostPermissions: effectiveHostPerms,
      isDemo: Boolean(req.body?.isDemo) && process.env.NODE_ENV !== 'production',
      status: 'active',
      themePresetKey: preset.presetKey,
      royalHaveliEtiquette: buildDefaultRoyalHaveliEtiquette({
        partner1: String(partner1),
        partner2: String(partner2),
        brideFather: normalizedParents?.brideFather,
        brideMother: normalizedParents?.brideMother,
        groomFather: normalizedParents?.groomFather,
        groomMother: normalizedParents?.groomMother,
        brideParents: normalizedParents?.brideParents,
        groomParents: normalizedParents?.groomParents,
        venueCity: String(venueCity || 'Udaipur').trim(),
        sacredCrest:
          sacredCrest !== undefined
            ? String(sacredCrest).slice(0, 140)
            : tonePack?.recommendedSacredCrest || tonePack?.phrases?.blessingHeader || '|| श्री गणेशाय नमः ||',
      }),
      baseThemeTokens: preset.ceremonySkins.pre_wedding,
      postWeddingThemeTokens: preset.ceremonySkins.post_wedding,
      defaultLocale,
      enabledLocales,
      tonePackKey,
      rsvpConfig: baseRsvp,
      toneCopy: {
        default: tonePack?.phrases || {
          blessingHeader: '',
          greeting: 'Namaste, {salutation} {householdName}!',
          welcomeLine: 'You are warmly invited.',
          rsvpPrompt: 'Please RSVP below.',
          thankYou: 'Thank you for blessing us!',
          whatsappClosing: 'Warm regards',
          arrivalWelcome: 'Welcome!',
        },
        locales: {},
      },
      idRetentionDays: retSchedule.idRetentionDays,
      galleryRetentionDays: retSchedule.galleryRetentionDays,
      retentionState: {
        idReminderScheduledFor: retSchedule.idReminderScheduledFor,
        idPurgeScheduledFor: retSchedule.idPurgeScheduledFor,
        galleryReminderScheduledFor: retSchedule.galleryReminderScheduledFor,
        galleryPurgeScheduledFor: retSchedule.galleryPurgeScheduledFor,
      },
    });

    const communityTemplates =
      autoSeedCeremonies && CEREMONY_TEMPLATES_BY_COMMUNITY[cleanCommunity]
        ? CEREMONY_TEMPLATES_BY_COMMUNITY[cleanCommunity]
        : null;
    const starterList = autoSeedCeremonies
      ? communityTemplates || tonePack?.defaultCeremonies || []
      : [];
    if (starterList.length > 0) {
      const targetTimeZone = effectiveTimezone || 'Asia/Kolkata';
      const insertedCeremonies = await getCeremonyModel().insertMany(
        starterList.map((dc: any, idx: number) => {
          const cerSkin =
            preset.ceremonySkins[dc.phaseKey as keyof typeof preset.ceremonySkins] ||
            preset.ceremonySkins.pre_wedding;
          const dayOffset = Number.isFinite(Number(dc.dayOffset))
            ? Number(dc.dayOffset)
            : Math.floor(idx / 2);
          const startHour = Number.isFinite(Number(dc.startHour))
            ? Number(dc.startHour)
            : idx % 2 === 0
              ? 10
              : 19;
          const startMinute = Number.isFinite(Number(dc.startMinute)) ? Number(dc.startMinute) : 30;
          const durationHours = Number.isFinite(Number(dc.durationHours))
            ? Number(dc.durationHours)
            : 3;
          const cerStart = buildUtcDateFromVenueWallClock(
            startDate || start,
            dayOffset,
            startHour,
            startMinute,
            targetTimeZone
          );
          const cerEnd = new Date(cerStart.getTime() + durationHours * 3600 * 1000);
          const cerServesBar =
            Boolean(baseRsvp.beverageConfig?.enabled) &&
            (dc.phaseKey === 'sangeet' || dc.phaseKey === 'reception');
          return {
            agencyId,
            weddingId: wedding._id,
            title: dc.title,
            phaseKey: dc.phaseKey,
            sortOrder: idx + 1,
            startTime: cerStart,
            endTime: cerEnd,
            servesFood: true,
            servesBar: cerServesBar,
            rsvpOverrides: {
              pureVegOnly: false,
              barDisabled: !cerServesBar,
              skipRsvp: false,
            },
            isPrivate: Boolean(dc.isPrivate ?? dc.isPrivateByDefault),
            isSolemnRitual: Boolean(dc.isSolemnRitual),
            venueName: venueName ? String(venueName).trim() : `${venueCity || 'Wedding'} Main Venue`,
            venueMode: cleanMode === 'local' ? 'external_map' : 'in_property',
            dressCode: dc.dressCode || 'Festive Traditional',
            dressColorSwatches: getDefaultPhaseDressSwatches(dc.phaseKey),
            themeTokens: cerSkin,
          };
        })
      );
      const rawAgencyGroups = Array.isArray(agencyDocForDefaults?.catalogs?.defaultFunctionGroups) &&
        agencyDocForDefaults.catalogs.defaultFunctionGroups.length > 0
          ? agencyDocForDefaults.catalogs.defaultFunctionGroups
          : Array.isArray(agencyDocForDefaults?.catalogs?.defaultInviteTiers)
            ? agencyDocForDefaults.catalogs.defaultInviteTiers
            : [];
      const insertedCerIds = (insertedCeremonies as any[]).map((c) => c._id);
      const starterGroups =
        rawAgencyGroups.length > 0
          ? rawAgencyGroups.slice(0, 12).map((g: any, idx: number) => {
              const scopeRaw = String(g?.defaultInviteScope || 'sahparivar');
              const defaultInviteScope = ['individual', 'couple', 'sahparivar', 'named_only'].includes(scopeRaw)
                ? scopeRaw
                : 'sahparivar';
              const rawCap = Number(g?.defaultSeatCap ?? (defaultInviteScope === 'individual' ? 1 : defaultInviteScope === 'couple' ? 2 : 6));
              return {
                groupId: String(g?.groupId || g?.tierId || `fg_${idx + 1}`).trim(),
                label: String(g?.label || `Group ${idx + 1}`).trim().slice(0, 80),
                ...(g?.description ? { description: String(g.description).trim().slice(0, 200) } : {}),
                ceremonyIds: insertedCerIds,
                defaultInviteScope,
                defaultSeatCap:
                  defaultInviteScope === 'individual'
                    ? 1
                    : defaultInviteScope === 'couple'
                      ? 2
                      : Math.max(1, Math.min(30, Number.isFinite(rawCap) ? Math.floor(rawCap) : 6)),
                questionVisibility: {
                  showStayNeeded: g?.questionVisibility?.showStayNeeded !== false,
                  showTravelArrival: g?.questionVisibility?.showTravelArrival !== false,
                  showAccessibility: g?.questionVisibility?.showAccessibility !== false,
                },
                sortOrder: idx + 1,
              };
            })
          : buildStarterFunctionGroupsFromCeremonies(insertedCeremonies as any[]);
      await getWeddingModelDef().updateOne({ _id: wedding._id }, { $set: { functionGroups: starterGroups } });
    }

    if (cleanLeadPartnerPhone || cleanLeadPartnerName) {
      const WeddingUser = getWeddingUserModel();
      let partnerUser = cleanLeadPartnerPhone
        ? await WeddingUser.findOne({ agencyId, role: 'planner', phoneE164: cleanLeadPartnerPhone })
        : null;
      if (!partnerUser && cleanLeadPartnerPhone) {
        const agencyDoc = await getAgencyModel().findById(agencyId).lean();
        const maxAdminSeats = getAgencyMaxAdminSeats(agencyDoc?.entitlements);
        const activeAdmins = await WeddingUser.countDocuments({
          agencyId,
          role: 'planner',
          agencyRole: 'admin',
          isActive: { $ne: false },
        });
        if (activeAdmins < maxAdminSeats) {
          partnerUser = await WeddingUser.create({
            agencyId,
            role: 'planner',
            agencyRole: 'admin',
            name: cleanLeadPartnerName || 'Lead Partner',
            phoneE164: cleanLeadPartnerPhone,
            allowedWeddingIds: [wedding._id],
            weddingPermissions: [
              {
                weddingId: wedding._id as Types.ObjectId,
                access: 'edit',
                weddingRole: 'lead_planner',
                grantedAt: new Date(),
                grantedByUserId: new Types.ObjectId(req.weddingUser!.userId),
              },
            ],
            invitedByUserId: new Types.ObjectId(req.weddingUser!.userId),
            isActive: true,
          });
        }
      } else if (partnerUser) {
        const currentPerms = partnerUser.weddingPermissions || [];
        const existingIdx = currentPerms.findIndex((p) => String(p.weddingId) === String(wedding._id));
        if (existingIdx >= 0) {
          currentPerms[existingIdx].access = 'edit';
          currentPerms[existingIdx].weddingRole = 'lead_planner';
        } else {
          currentPerms.push({
            weddingId: wedding._id as Types.ObjectId,
            access: 'edit',
            weddingRole: 'lead_planner',
            grantedAt: new Date(),
            grantedByUserId: new Types.ObjectId(req.weddingUser!.userId),
          });
        }
        partnerUser.weddingPermissions = currentPerms;
        if (!partnerUser.allowedWeddingIds.some((id) => String(id) === String(wedding._id))) {
          partnerUser.allowedWeddingIds.push(wedding._id as Types.ObjectId);
        }
        await partnerUser.save();
      }
      if (partnerUser) {
        wedding.leadPartnerUserId = partnerUser._id as Types.ObjectId;
        await wedding.save();
        await syncWeddingUserToCoreMembership(partnerUser).catch(() => null);
      }
    }

    return res.status(201).json({ wedding });
  } catch (err: any) {
    if (creditConsumed) {
      await refundCreditForWeddingCreation(agencyId, true).catch(() => null);
    }
    if (err?.code === 11000) {
      return res.status(409).json({
        code: 'SLUG_ALREADY_TAKEN',
        error: 'This URL slug is already in use by another wedding.',
      });
    }
    return res.status(err.status || 400).json({
      ...(err?.code ? { code: err.code } : {}),
      error: err.message,
    });
  }
});

/**
 * Update Wedding Details, Dates, Status & Lead Partner Assignment (`PATCH /weddings/:weddingId`).
 */
const HOST_SUPPORT_PHONE_RE = /^\+?[0-9\s\-()]{7,20}$/;

/**
 * Applies Host Portal configuration fields (`hostPermissions`, isolation/OTP/privacy toggles,
 * and `hostSupportDirectory`) onto a scoped Wedding document. Shared by `PATCH /weddings/:weddingId`
 * and `PATCH /weddings/:weddingId/host-portal/publish`.
 */
function applyHostPortalConfigPatch(
  wedding: any,
  body: Record<string, any> = {},
  opts: { strictDirectoryPhone?: boolean } = {}
) {
  const {
    hostPermissions,
    hostSideIsolation,
    hostSideIsolationEnabled,
    hostPortalEnabled,
    hostOtpRequired,
    hidePendingGuestNames,
    hostSupportDirectory,
  } = body;

  if (hostPermissions && typeof hostPermissions === 'object') {
    const currentPerms: Record<string, any> = {
      ...DEFAULT_HOST_PERMISSIONS,
      ...(wedding.hostPermissions || {}),
    };
    for (const key of Object.keys(DEFAULT_HOST_PERMISSIONS)) {
      if (hostPermissions[key] !== undefined) {
        currentPerms[key] = Boolean(hostPermissions[key]);
      }
    }
    wedding.hostPermissions = currentPerms as any;
    wedding.markModified('hostPermissions');
  }

  if (hostSideIsolation !== undefined || hostSideIsolationEnabled !== undefined) {
    const nextIso = Boolean(
      hostSideIsolationEnabled !== undefined ? hostSideIsolationEnabled : hostSideIsolation
    );
    wedding.hostSideIsolation = nextIso;
    wedding.hostSideIsolationEnabled = nextIso;
  }

  if (hostPortalEnabled !== undefined) {
    wedding.hostPortalEnabled = Boolean(hostPortalEnabled);
  }
  if (hostOtpRequired !== undefined) {
    wedding.hostOtpRequired = Boolean(hostOtpRequired);
  }
  if (hidePendingGuestNames !== undefined) {
    wedding.hidePendingGuestNames = Boolean(hidePendingGuestNames);
  }

  if (Array.isArray(hostSupportDirectory)) {
    const cleanedDirectory: any[] = [];
    for (let idx = 0; idx < Math.min(20, hostSupportDirectory.length); idx += 1) {
      const entry = hostSupportDirectory[idx];
      const name = String(entry?.name || '').trim().slice(0, 80);
      const phoneE164 = String(entry?.phoneE164 || '').trim().slice(0, 24);
      if (opts.strictDirectoryPhone) {
        if (!name && !phoneE164) continue;
        if (!name) {
          const err: any = new Error('Please enter a contact name for every support directory row.');
          err.status = 400;
          throw err;
        }
        if (!HOST_SUPPORT_PHONE_RE.test(phoneE164)) {
          const err: any = new Error(
            `Enter a valid phone number for ${name} (e.g. +91 98200 11223).`
          );
          err.status = 400;
          throw err;
        }
      } else if (!name) {
        continue;
      }
      cleanedDirectory.push({
        id: String(entry?.id || `dir-${idx + 1}`).trim().slice(0, 64),
        name,
        responsibilityTag: String(entry?.responsibilityTag || 'Support').trim().slice(0, 80),
        ...(entry?.propertyScope
          ? { propertyScope: String(entry.propertyScope).trim().slice(0, 80) }
          : {}),
        phoneE164,
      });
    }
    wedding.hostSupportDirectory = cleanedDirectory;
    wedding.markModified('hostSupportDirectory');
  }
}

router.patch('/weddings/:weddingId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const previousSlug = String(wedding.subdomainSlug || '');
    const {
      title,
      partner1,
      partner2,
      coupleRoles,
      parentsNames,
      hashtag,
      estimatedGuests,
      estimatedRoomBlocks,
      subdomainSlug,
      startDate,
      endDate,
      venueCity,
      venueName,
      venueMapUrl,
      venueSetting,
      weddingMode,
      community,
      customCommunityLabel,
      dietaryPreset,
      dietaryPresets,
      venueCountry,
      venueTimezone,
      setupChecklistDismissed,
      sacredCrest,
      status,
      leadPartnerName,
      leadPartnerPhone,
      leadPartnerPhoneE164,
      hospitalityDirectory,
      officialAlbumUrl,
      officialAlbumLabel,
      themeConfirmedByHost,
      hostPermissions,
      hostSideIsolation,
      hostSideIsolationEnabled,
      hostPortalEnabled,
      hostOtpRequired,
      hidePendingGuestNames,
      hostSupportDirectory,
      idRetentionDays,
      tableQrEnabled,
    } = req.body || {};

    if (title !== undefined && String(title).trim()) wedding.title = String(title).trim();
    if (partner1 !== undefined && String(partner1).trim()) {
      wedding.coupleNames.partner1 = String(partner1).trim();
    }
    if (partner2 !== undefined && String(partner2).trim()) {
      wedding.coupleNames.partner2 = String(partner2).trim();
    }
    if (coupleRoles && typeof coupleRoles === 'object') {
      const validRoles = new Set(['bride', 'groom', 'partner']);
      if (validRoles.has(coupleRoles.partner1Role)) {
        wedding.coupleNames.partner1Role = coupleRoles.partner1Role;
      }
      if (validRoles.has(coupleRoles.partner2Role)) {
        wedding.coupleNames.partner2Role = coupleRoles.partner2Role;
      }
    }
    if (parentsNames && typeof parentsNames === 'object') {
      const nextParents = normalizeSplitParentsInput(parentsNames, wedding.parentsNames);
      wedding.parentsNames = nextParents || {};
      wedding.markModified('parentsNames');
    }
    if (hashtag !== undefined) {
      wedding.hashtag = normalizeWeddingHashtag(hashtag);
    }
    if (estimatedGuests !== undefined) {
      wedding.estimatedGuests = normalizeEstimatedInt(estimatedGuests, 50000);
    }
    if (estimatedRoomBlocks !== undefined) {
      wedding.estimatedRoomBlocks = normalizeEstimatedInt(estimatedRoomBlocks, 10000);
    }
    if (subdomainSlug !== undefined) {
      const rawSlug = String(subdomainSlug || '').trim();
      if (!rawSlug) {
        return res.status(400).json({
          code: 'INVALID_SLUG',
          error: 'Custom URL slug cannot be blank.',
        });
      }
      if (rawSlug.toLowerCase() !== previousSlug.toLowerCase()) {
        const cleanSlug = assertValidWeddingSlug(rawSlug);
        const duplicate = await getWeddingModelDef().exists({
          subdomainSlug: cleanSlug,
          _id: { $ne: wedding._id },
        });
        if (duplicate) {
          return res.status(409).json({
            code: 'SLUG_ALREADY_TAKEN',
            error: 'This URL slug is already in use by another wedding.',
          });
        }
        wedding.subdomainSlug = cleanSlug;
      }
    }
    if (weddingMode === 'local' || weddingMode === 'destination') {
      wedding.weddingMode = weddingMode;
    }
    if (community && ['hindu', 'jain', 'sikh', 'muslim', 'christian', 'interfaith', 'other'].includes(community)) {
      wedding.community = community;
    }
    if (venueName !== undefined) {
      wedding.venueName = String(venueName || '').trim().slice(0, 160) || undefined;
    }
    if (venueMapUrl !== undefined) {
      const trimmedMap = String(venueMapUrl || '').trim();
      wedding.venueMapUrl = trimmedMap && /^https?:\/\//i.test(trimmedMap) ? trimmedMap : undefined;
    }
    if (hospitalityDirectory !== undefined) {
      const cleanDir = normalizeHospitalityDirectoryInput(hospitalityDirectory);
      wedding.hospitalityDirectory = cleanDir;
      const synced = buildHelpdeskContactsFromDirectory(cleanDir, wedding.venueName, wedding.leadPartnerName);
      if (synced.length > 0) wedding.helpdeskContacts = synced as any;
      if (cleanDir?.hotelDeskPhone || cleanDir?.plannerConciergePhone) {
        wedding.hospitalityDeskPhoneE164 = cleanDir.hotelDeskPhone || cleanDir.plannerConciergePhone;
      }
    }
    if (officialAlbumUrl !== undefined) {
      const trimmed = String(officialAlbumUrl || '').trim();
      if (!trimmed) {
        wedding.officialAlbumUrl = undefined;
      } else if (!/^https:\/\//i.test(trimmed)) {
        return res.status(400).json({ error: 'Official Photographer Album URL must start with https://' });
      } else {
        wedding.officialAlbumUrl = trimmed;
      }
    }
    if (officialAlbumLabel !== undefined) {
      wedding.officialAlbumLabel = String(officialAlbumLabel || '').trim() || undefined;
    }
    if (themeConfirmedByHost !== undefined) {
      wedding.themeConfirmedByHost = Boolean(themeConfirmedByHost);
      wedding.themeConfirmedAt = wedding.themeConfirmedByHost ? new Date() : undefined;
    }
    applyHostPortalConfigPatch(wedding, {
      hostPermissions,
      hostSideIsolation,
      hostSideIsolationEnabled,
      hostPortalEnabled,
      hostOtpRequired,
      hidePendingGuestNames,
      hostSupportDirectory,
    });
    if (startDate) {
      const d = new Date(startDate);
      if (!Number.isNaN(d.getTime())) wedding.startDate = d;
    }
    if (endDate) {
      const d = new Date(endDate);
      if (!Number.isNaN(d.getTime())) {
        wedding.endDate = d < wedding.startDate ? wedding.startDate : d;
      }
    }
    if (venueCity !== undefined && String(venueCity).trim()) {
      wedding.venueCity = String(venueCity).trim();
    }
    if (venueCountry !== undefined && String(venueCountry).trim()) {
      wedding.venueCountry = String(venueCountry).trim().toUpperCase().slice(0, 4);
    }
    if (venueTimezone !== undefined && String(venueTimezone).trim()) {
      wedding.venueTimezone = String(venueTimezone).trim().slice(0, 64);
    }
    if (customCommunityLabel !== undefined) {
      wedding.customCommunityLabel = String(customCommunityLabel || '').trim().slice(0, 80) || undefined;
    }
    if (dietaryPresets !== undefined) {
      const cleanDietary = normalizeDietaryPresetsInput(dietaryPresets) || [];
      wedding.dietaryPresets = cleanDietary;
      wedding.markModified('dietaryPresets');
      wedding.dietaryPreset =
        cleanDietary.length > 0 ? inferLegacyDietaryPresetEnum(cleanDietary) : 'custom';
      const derived = buildRsvpDietaryConfigFromLabels(cleanDietary);
      const existingRsvp =
        wedding.rsvpConfig && typeof wedding.rsvpConfig === 'object'
          ? { ...(wedding.rsvpConfig as any) }
          : buildDefaultRsvpConfig(wedding.tonePackKey);
      existingRsvp.dietaryOptions = derived.dietaryOptions;
      existingRsvp.mealTags = derived.dietaryOptions
        .filter((d: any) => d.enabled !== false)
        .map((d: any) => String(d.label));
      existingRsvp.beverageConfig = {
        ...(existingRsvp.beverageConfig || { label: 'Drinks & Bar Preference', options: [] }),
        enabled: derived.beverageEnabled,
      };
      wedding.rsvpConfig = existingRsvp;
      wedding.markModified('rsvpConfig');
    } else if (
      dietaryPreset &&
      ['pure_veg', 'jain', 'non_veg_bar', 'custom'].includes(dietaryPreset)
    ) {
      wedding.dietaryPreset = dietaryPreset;
    }
    if (setupChecklistDismissed !== undefined) {
      wedding.setupChecklistDismissed = Boolean(setupChecklistDismissed);
    }
    if (idRetentionDays !== undefined && Number.isFinite(Number(idRetentionDays))) {
      wedding.idRetentionDays = Math.max(1, Math.min(90, Math.round(Number(idRetentionDays))));
    }
    if (tableQrEnabled !== undefined) {
      wedding.tableQrEnabled = Boolean(tableQrEnabled);
    }
    if (
      venueSetting &&
      ['palace_fort', 'beach_resort', 'hills_garden', 'temple_heritage', 'city_banquet'].includes(
        venueSetting
      )
    ) {
      wedding.venueSetting = venueSetting;
    }
    if (sacredCrest !== undefined) {
      wedding.sacredCrest = String(sacredCrest).trim().slice(0, 140);
    }
    if (status && ['draft', 'active', 'live', 'upcoming', 'completed', 'post_wedding', 'archived'].includes(status)) {
      if (status === 'upcoming') {
        wedding.status = 'active';
        wedding.lifecycleStatus = 'active';
        wedding.completedAt = null;
      } else if (status === 'completed' || status === 'post_wedding' || status === 'archived') {
        wedding.status = status === 'completed' ? 'post_wedding' : status;
        wedding.lifecycleStatus = 'completed';
        if (!wedding.completedAt) wedding.completedAt = new Date();
      } else {
        wedding.status = status;
        wedding.lifecycleStatus = 'active';
        wedding.completedAt = null;
      }
    }
    if (leadPartnerName !== undefined) {
      wedding.leadPartnerName = String(leadPartnerName).trim().slice(0, 100) || undefined;
    }
    const rawLeadPhone = leadPartnerPhoneE164 !== undefined ? leadPartnerPhoneE164 : leadPartnerPhone;
    if (rawLeadPhone !== undefined) {
      const normalized = rawLeadPhone ? normalizeToE164(String(rawLeadPhone), 'IN') || undefined : undefined;
      wedding.leadPartnerPhoneE164 = normalized;
      if (normalized) {
        const WeddingUser = getWeddingUserModel();
        const prevLeadId = wedding.leadPartnerUserId ? String(wedding.leadPartnerUserId) : null;
        let partnerUser = await WeddingUser.findOne({
          agencyId: wedding.agencyId,
          role: 'planner',
          phoneE164: normalized,
        });
        if (!partnerUser) {
          const agencyDoc = await getAgencyModel().findById(wedding.agencyId).lean();
          const maxAdminSeats = getAgencyMaxAdminSeats(agencyDoc?.entitlements);
          const activeAdmins = await WeddingUser.countDocuments({
            agencyId: wedding.agencyId,
            role: 'planner',
            agencyRole: 'admin',
            isActive: { $ne: false },
          });
          if (activeAdmins >= maxAdminSeats) {
            return res.status(403).json({
              error: `Agency planner seat limit reached (${activeAdmins}/${maxAdminSeats}). Assign an existing team member or upgrade your plan.`,
              code: 'ADMIN_SEAT_LIMIT_REACHED',
            });
          }
          partnerUser = await WeddingUser.create({
            agencyId: wedding.agencyId,
            role: 'planner',
            agencyRole: 'admin',
            name: wedding.leadPartnerName || 'Lead Partner',
            phoneE164: normalized,
            allowedWeddingIds: [wedding._id],
            weddingPermissions: [
              {
                weddingId: wedding._id as Types.ObjectId,
                access: 'edit',
                weddingRole: 'lead_planner',
                grantedAt: new Date(),
                grantedByUserId: new Types.ObjectId(req.weddingUser!.userId),
              },
            ],
            invitedByUserId: new Types.ObjectId(req.weddingUser!.userId),
            isActive: true,
          });
        } else {
          const curPerms = partnerUser.weddingPermissions || [];
          const existingIdx = curPerms.findIndex((p) => String(p.weddingId) === String(wedding._id));
          if (existingIdx >= 0) {
            curPerms[existingIdx].access = 'edit';
            curPerms[existingIdx].weddingRole = 'lead_planner';
          } else {
            curPerms.push({
              weddingId: wedding._id as Types.ObjectId,
              access: 'edit',
              weddingRole: 'lead_planner',
              grantedAt: new Date(),
              grantedByUserId: new Types.ObjectId(req.weddingUser!.userId),
            });
          }
          partnerUser.weddingPermissions = curPerms;
          if (!partnerUser.allowedWeddingIds.some((id) => String(id) === String(wedding._id))) {
            partnerUser.allowedWeddingIds.push(wedding._id as Types.ObjectId);
          }
          await partnerUser.save();
        }
        if (prevLeadId && prevLeadId !== String(partnerUser._id)) {
          const prevLead = await WeddingUser.findOne({ _id: prevLeadId, agencyId: wedding.agencyId, role: 'planner' });
          if (prevLead && Array.isArray(prevLead.weddingPermissions)) {
            const pIdx = prevLead.weddingPermissions.findIndex((p) => String(p.weddingId) === String(wedding._id));
            if (pIdx >= 0 && prevLead.weddingPermissions[pIdx].weddingRole === 'lead_planner') {
              prevLead.weddingPermissions[pIdx].weddingRole = 'co_planner';
              await prevLead.save();
            }
          }
        }
        wedding.leadPartnerUserId = partnerUser._id as Types.ObjectId;
        await syncWeddingUserToCoreMembership(partnerUser).catch(() => null);
      } else {
        wedding.leadPartnerUserId = null;
      }
    }

    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`);
    if (previousSlug && previousSlug !== wedding.subdomainSlug) {
      await cacheDel(`wed:slug:${previousSlug}`);
    }
    return res.json({ wedding });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(409).json({
        code: 'SLUG_ALREADY_TAKEN',
        error: 'This URL slug is already in use by another wedding.',
      });
    }
    return res.status(err.status || 400).json({
      ...(err?.code ? { code: err.code } : {}),
      error: err.message,
    });
  }
});

/**
 * Super-Admin Scoped Cascade Delete (`DELETE /weddings/:weddingId`).
 * Removes all operational child entities & R2 assets; refunds 1 credit only if unused & unpublished.
 */
router.delete('/weddings/:weddingId', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const out = await deleteWeddingCascade({
      agencyId: String(req.weddingUser!.agencyId),
      weddingId: String(req.params.weddingId),
      actorName: req.weddingUser?.name || undefined,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err?.status || 400).json({ error: err?.message || 'Unable to delete wedding.' });
  }
});

async function loadPlannerScopedWedding(req: Request) {
  const wedding = await getWeddingModelDef().findOne({
    _id: req.params.weddingId,
    agencyId: req.weddingUser!.agencyId,
  });
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }
  await assertWeddingVisibleForRole(wedding, 'planner');
  return wedding;
}

router.get('/weddings/:weddingId/overview', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const [catering, ceremonies, households, rooms, batches, triage, mediaAgg, msgAgg, approvedTemplatesCount] = await Promise.all([
      computeWeddingCateringSummary(String(wedding._id)),
      getCeremonyModel().find({ weddingId: wedding._id }).sort({ sortOrder: 1 }).lean(),
      getHouseholdModel()
        .find({ weddingId: wedding._id })
        .select('householdName rsvpStatus members roomIds guestOrigin needsRoom needsPickup whatsappOptOut ticketAttachments')
        .lean(),
      getRoomModel().find({ weddingId: wedding._id }).select('visibility assignedHouseholdId').lean(),
      getTravelBatchModel().find({ weddingId: wedding._id }).select('status direction').lean(),
      getPlannerReplyTriage({ agencyId: String(wedding.agencyId), weddingId: String(wedding._id) }),
      getMediaPostModel().aggregate([
        { $match: { weddingId: wedding._id } },
        { $group: { _id: '$moderationStatus', count: { $sum: 1 } } },
      ]),
      getMessageJobModel().aggregate([
        { $match: { weddingId: wedding._id } },
        {
          $group: {
            _id: null,
            sentToday: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$status', 'sent'] },
                      { $gte: [{ $ifNull: ['$sentAt', '$updatedAt'] }, new Date(Date.now() - 24 * 3600 * 1000)] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            scheduled24h: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$status', 'queued'] },
                      { $lte: ['$scheduledFor', new Date(Date.now() + 24 * 3600 * 1000)] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            failedCount: {
              $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] },
            },
          },
        },
      ]),
      getWeddingTemplateModel().countDocuments({ agencyId: wedding.agencyId, status: 'APPROVED' }),
    ]);

    const { doesHouseholdNeedRoomCanonical, doesHouseholdNeedPickupCanonical } = await import(
      '../utils/weddingStatusCanonical'
    );
    const confirmedWithoutRooms = households.filter((h: any) => {
      if (h.roomIds && h.roomIds.length > 0) return false;
      return doesHouseholdNeedRoomCanonical(h, { onlyConfirmed: true });
    }).length;
    const confirmedMissingTravel = households.filter((h: any) => {
      if (h.members.some((m: any) => m.travelLegs && m.travelLegs.length > 0)) return false;
      return doesHouseholdNeedPickupCanonical(h, { onlyConfirmed: true });
    }).length;
    const draftAssignedRoomsCount = 0;

    // Lightweight live pickup summary for Dashboard Bento card (zero extra DB query)
    let readyToClusterCount = 0;
    let pendingFlightCount = 0;
    let nextArrival: {
      householdName: string;
      carrierCode?: string;
      scheduledTime: string;
      terminalOrStation?: string;
    } | null = null;
    for (const h of households as any[]) {
      if (h.needsPickup === 'self_arranged' || h.needsPickup === 'not_needed') continue;
      let hasArrivalLeg = false;
      for (const m of h.members || []) {
        for (const leg of m.travelLegs || []) {
          if ((leg.direction || 'arrival') !== 'arrival') continue;
          const ts = leg.arrivalTime || leg.departureTime;
          if (!ts) continue;
          hasArrivalLeg = true;
          if (!leg.batchId) {
            readyToClusterCount += 1;
          }
          const iso = new Date(ts).toISOString();
          if (!nextArrival || new Date(iso).getTime() < new Date(nextArrival.scheduledTime).getTime()) {
            nextArrival = {
              householdName: h.householdName || 'Guest Family',
              carrierCode: leg.carrierCode || undefined,
              scheduledTime: iso,
              terminalOrStation: leg.terminalOrStation || undefined,
            };
          }
        }
      }
      if (h.needsPickup === 'yes' && !hasArrivalLeg) {
        pendingFlightCount += 1;
      }
    }
    const pickupSummary = {
      activeVehicles: batches.length,
      readyToClusterCount,
      pendingFlightCount,
      nextArrival,
    };

    // Top 2 unread/unreviewed WhatsApp replies for Dashboard WhatsApp Inbox preview
    const inboxPreview = [
      ...(triage.audioReplies || []).map((m: any) => ({
        id: String(m._id || m.id || ''),
        householdName: m.householdName || m.senderProfileName || m.fromPhoneE164 || 'Guest',
        type: 'audio' as const,
        snippet: 'Voice note awaiting review',
        receivedAt: m.receivedAt || m.createdAt || null,
      })),
      ...(triage.textReplies || []).map((m: any) => ({
        id: String(m._id || m.id || ''),
        householdName: m.householdName || m.senderProfileName || m.fromPhoneE164 || 'Guest',
        type: 'text' as const,
        snippet: String(m.textBody || 'Text reply').slice(0, 72),
        receivedAt: m.receivedAt || m.createdAt || null,
      })),
    ]
      .sort(
        (a, b) =>
          (b.receivedAt ? new Date(b.receivedAt).getTime() : 0) -
          (a.receivedAt ? new Date(a.receivedAt).getTime() : 0)
      )
      .slice(0, 2);

    const readinessRadar = {
      confirmedWithoutRooms,
      confirmedMissingTravel,
      draftAssignedRoomsCount,
      unreviewedRepliesCount:
        (triage.counts as any).unreviewed_total ??
        triage.changedFollowUp.length + triage.counts.unlinked_numbers,
      hostESignApproved: Boolean(wedding.eSignApproval?.approved),
      inviteMediaStatus: wedding.customInviteMedia?.status || 'none',
      pendingHostDesignRequest: wedding.hostDesignRequest?.status === 'pending',
    };

    const effectiveRsvpConfig = resolveEffectiveRsvpConfigForWedding(wedding);
    const existingFunctionGroups = readWeddingFunctionGroups(wedding);
    const hasConfiguredFunctionGroups = Boolean((wedding as any).rsvpConfig?.functionGroupsConfigured);
    const effectiveFunctionGroups =
      existingFunctionGroups.length > 0 || hasConfiguredFunctionGroups
        ? existingFunctionGroups
        : buildStarterFunctionGroupsFromCeremonies(ceremonies);
    const [signedThemeArtwork, signedCoupleStory, signedRoyalHaveliMedia, ceremonyMediaMap] =
      await Promise.all([
        resolveSignedThemeArtworkUrls(wedding),
        resolveSignedCoupleStory(wedding),
        resolveSignedRoyalHaveliMedia(wedding),
        resolveSignedCeremonyMediaMap(ceremonies as any[]),
      ]);

    const mediaCountsMap = new Map<string, number>();
    for (const row of mediaAgg as any[]) {
      mediaCountsMap.set(String(row._id || ''), Number(row.count || 0));
    }
    const pendingMoments = mediaCountsMap.get('pending_review') || 0;
    const approvedMoments = mediaCountsMap.get('published') || 0;
    const hiddenMoments = mediaCountsMap.get('hidden') || 0;
    const galleryWindowDays = Number(wedding.galleryRetentionDays || 45);
    const purgeAtRaw = wedding.retentionState?.galleryPurgeScheduledFor
      ? new Date(wedding.retentionState.galleryPurgeScheduledFor).getTime()
      : wedding.endDate
      ? new Date(wedding.endDate).getTime() + galleryWindowDays * 86400000
      : null;
    const daysToArchiveLock =
      purgeAtRaw && Number.isFinite(purgeAtRaw)
        ? Math.max(0, Math.ceil((purgeAtRaw - Date.now()) / 86400000))
        : galleryWindowDays;
    const momentsSummary = {
      pendingCount: pendingMoments,
      approvedCount: approvedMoments,
      hiddenCount: hiddenMoments,
      totalCount: pendingMoments + approvedMoments + hiddenMoments,
      tableQrEnabled: wedding.tableQrEnabled !== false,
      daysToArchiveLock,
    };

    const msgStats = (msgAgg as any[])[0] || {};
    const optOutCount = (households as any[]).filter((h) => Boolean(h.whatsappOptOut)).length;
    const whatsappHealth = {
      sentToday: Number(msgStats.sentToday || 0),
      scheduled24h: Number(msgStats.scheduled24h || 0),
      failedCount: Number(msgStats.failedCount || 0),
      optOutCount,
      approvedTemplatesCount: Number(approvedTemplatesCount || 0),
    };

    return res.json({
      wedding: {
        ...(typeof (wedding as any).toObject === 'function' ? (wedding as any).toObject() : wedding),
        wabaAddonUnlocked: Boolean((wedding as any).wabaAddonUnlocked),
        guestCapBoost: Number((wedding as any).guestCapBoost || 0),
        rsvpConfig: effectiveRsvpConfig,
        functionGroups: effectiveFunctionGroups,
        ...signedThemeArtwork,
        coupleStory: signedCoupleStory,
        royalHaveliMedia: signedRoyalHaveliMedia,
      },
      catering,
      ceremonies: (ceremonies as any[]).map((c) => ({
        ...c,
        mediaUrls: ceremonyMediaMap[String(c._id)] || [],
      })),
      roomsSummary: { total: rooms.length, draftAssigned: draftAssignedRoomsCount },
      batchesCount: batches.length,
      pickupSummary,
      inboxPreview,
      triageCounts: triage.counts,
      readinessRadar,
      momentsSummary,
      whatsappHealth,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/widgets-telemetry', async (req: Request, res: Response) => {
  try {
    const user = req.weddingUser!;
    const agencyId = user.agencyId;
    const requestedId = String(req.query.weddingId || '').trim();
    const timeScope = String(req.query.timeScope || 'week');

    let wedding: any = null;
    if (requestedId && Types.ObjectId.isValid(requestedId)) {
      const candidate = await getWeddingModelDef().findById(requestedId).lean();
      if (candidate && canUserAccessWedding(user, String(candidate.agencyId), String(candidate._id))) {
        wedding = candidate;
      }
    }
    if (!wedding) {
      const scopedQuery = buildScopedWeddingMongoQuery(user, { includeDemo: false });
      wedding = await getWeddingModelDef().findOne(scopedQuery).sort({ createdAt: -1 }).lean();
      if (!wedding && (user.agencyRole || 'super_admin') === 'super_admin') {
        wedding = await getWeddingModelDef().findOne({ agencyId, isDemo: true }).sort({ createdAt: -1 }).lean();
      }
    }

    if (!wedding) {
      return res.json({
        success: true,
        weddingId: null,
        telemetry: {
          wedding_confirmed_guests: { formatted: '0 Guests', status: 'No active wedding yet', percentage: 0, confirmedHh: 0, partialHh: 0, maybeHh: 0, pendingHh: 0, declinedHh: 0, items: [] },
          wedding_room_readiness: { formatted: '0/0', status: '0 visible to guests', percentage: 0, totalRooms: 0, publishedRooms: 0, draftRooms: 0, availableRooms: 0, maintenanceRooms: 0, items: [] },
          wedding_reply_triage: { formatted: 'All Caught Up', status: '0 voice · 0 text', totalPending: 0, audioReplies: 0, textReplies: 0, followUps: 0, unlinkedNums: 0, noReplyCount: 0, items: [] },
          wedding_ceremony_pulse: { formatted: 'No Ceremonies Yet', status: '0 ceremonies', isLiveNow: false, items: [] },
          wedding_readiness_radar: { formatted: '0 Blockers', status: 'Create a wedding to start', blockersCount: 0, items: [] },
          wedding_catering_dietary: { formatted: '0 Plates', status: 'No confirmed plates yet', dietaryEntries: [], maybePax: 0, kidsCount: 0, items: [] },
          wedding_pickup_batches: { formatted: '0 Vehicles', status: '0 active crew passes', activePasses: 0, batchesCount: 0, completedBatches: 0, items: [] },
          wedding_host_approvals: { formatted: '0 Pending', status: 'All approvals clear', pendingCount: 0, totalGates: 3, items: [] },
          wedding_id_and_tickets_tracker: { formatted: '0 / 0 IDs', status: 'No outstation guests yet', idUploaded: 0, idMissing: 0, outstationMembers: 0, ticketsUploaded: 0, ticketsPending: 0, items: [] },
          wedding_ground_crew_roster: { formatted: '0 Active Crew', status: '0 Free · 0 Busy · 0 Break', freeCount: 0, busyCount: 0, breakCount: 0, activeCount: 0, waitingArrivals: 0, items: [] },
          wedding_moments_and_table_qr: { formatted: '0 Approved', status: '0 awaiting review · Table QR Active', pendingCount: 0, approvedCount: 0, hiddenCount: 0, tableQrEnabled: true, daysToArchiveLock: 45, items: [] },
          wedding_whatsapp_delivery_health: { formatted: '0 Sent Today', status: '0 scheduled · 0 failed', sentToday: 0, scheduled24h: 0, failedCount: 0, optOutCount: 0, approvedTemplatesCount: 0, items: [] },
        },
      });
    }

    const wid = String(wedding._id);
    const nowMs = Date.now();
    const todayEndMs = nowMs + 24 * 60 * 60 * 1000;
    const weekEndMs = nowMs + 7 * 24 * 60 * 60 * 1000;
    const inTimeScope = (dateVal?: string | Date | null) => {
      if (timeScope === 'event' || !dateVal) return true;
      const t = new Date(dateVal).getTime();
      if (Number.isNaN(t)) return true;
      if (timeScope === 'today') return t >= nowMs - 12 * 3600 * 1000 && t <= todayEndMs;
      return t >= nowMs - 24 * 3600 * 1000 && t <= weekEndMs;
    };

    const [
      catering,
      ceremonies,
      households,
      rooms,
      batches,
      triage,
      crewPasses,
      mediaAgg,
      msgAgg,
      approvedTemplatesCount,
    ] = await Promise.all([
      computeWeddingCateringSummary(wid),
      getCeremonyModel().find({ weddingId: wedding._id }).sort({ sortOrder: 1 }).lean(),
      getHouseholdModel()
        .find({ weddingId: wedding._id })
        .select('householdName side rsvpStatus familyInviteCode members roomIds guestOrigin needsRoom needsPickup whatsappOptOut ticketAttachments')
        .lean(),
      getRoomModel().find({ weddingId: wedding._id }).select('hotelName roomNumber roomType visibility assignedHouseholdId').lean(),
      getTravelBatchModel().find({ weddingId: wedding._id }).select('vehicleLabel batchLabel mode status windowStart memberStops').lean(),
      getPlannerReplyTriage({ agencyId: String(wedding.agencyId), weddingId: wid }),
      getCrewPassModel().find({ weddingId: wedding._id, revokedAt: null }).select('label role availabilityStatus expiresAt').lean(),
      getMediaPostModel().aggregate([
        { $match: { weddingId: wedding._id } },
        { $group: { _id: '$moderationStatus', count: { $sum: 1 } } },
      ]),
      getMessageJobModel().aggregate([
        { $match: { weddingId: wedding._id } },
        {
          $group: {
            _id: null,
            sentToday: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$status', 'sent'] },
                      { $gte: [{ $ifNull: ['$sentAt', '$updatedAt'] }, new Date(nowMs - 24 * 3600 * 1000)] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            scheduled24h: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$status', 'queued'] },
                      { $lte: ['$scheduledFor', new Date(nowMs + 24 * 3600 * 1000)] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            failedCount: {
              $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] },
            },
          },
        },
      ]),
      getWeddingTemplateModel().countDocuments({ agencyId: wedding.agencyId, status: 'APPROVED' }),
    ]);

    const scopedCeremonies = (ceremonies as any[]).filter((c) => inTimeScope(c.startTime));
    const displayCeremonies = scopedCeremonies.length > 0 || timeScope === 'event' ? scopedCeremonies : (ceremonies as any[]);
    const scopedBatches = (batches as any[]).filter((b) => inTimeScope(b.windowStart));
    const displayBatches = scopedBatches.length > 0 || timeScope === 'event' ? scopedBatches : (batches as any[]);

    const totalHouseholds = households.length;
    const confirmedHh = households.filter((h: any) => h.rsvpStatus === 'confirmed' || h.rsvpStatus === 'partial').length;
    const partialHh = 0;
    const maybeHh = 0;
    const declinedHh = households.filter((h: any) => h.rsvpStatus === 'declined').length;
    const pendingHh = Math.max(0, totalHouseholds - confirmedHh - declinedHh);
    const confirmedPax = catering?.totalAttendingPax ?? 0;
    const rsvpPct = totalHouseholds > 0 ? Math.round((confirmedHh / totalHouseholds) * 100) : 0;

    const assignedRooms = rooms.filter((r: any) => Boolean(r.assignedHouseholdId)).length;
    const revealedRooms = rooms.filter(
      (r: any) =>
        r.visibility === 'published' ||
        r.visibility === 'checked_in' ||
        r.visibility === 'draft_assigned'
    ).length;
    const draftRooms = 0;
    const maintenanceRooms = rooms.filter((r: any) => r.visibility === 'maintenance').length;
    const availableRooms = rooms.filter((r: any) => !r.assignedHouseholdId && r.visibility !== 'maintenance').length;
    const roomPct = rooms.length > 0 ? Math.round((assignedRooms / rooms.length) * 100) : 0;

    const hhNameById = new Map<string, string>(
      households.map((h: any) => [String(h._id), String(h.householdName || '')])
    );
    const audioReplies =
      typeof triage?.counts?.unreviewed_audio === 'number'
        ? triage.counts.unreviewed_audio
        : (triage?.audioReplies || []).filter((r: any) => r.hasUnreviewedReply || r.reviewStatus === 'unreviewed').length;
    const textReplies =
      typeof triage?.counts?.unreviewed_text === 'number'
        ? triage.counts.unreviewed_text
        : (triage?.textReplies || []).filter((r: any) => r.hasUnreviewedReply || r.reviewStatus === 'unreviewed').length;
    const followUps = triage?.changedFollowUp?.length ?? 0;
    const unlinkedNums = triage?.unlinkedNumbers?.length ?? 0;
    const totalPendingTriage =
      typeof triage?.counts?.unreviewed_total === 'number'
        ? triage.counts.unreviewed_total
        : followUps + unlinkedNums;

    const {
      normalizeCeremonyState,
      doesHouseholdNeedRoomCanonical,
      doesHouseholdNeedPickupCanonical,
      isPickupBatchActiveOrComplete,
    } = await import('../utils/weddingStatusCanonical');
    const liveCeremony = displayCeremonies.find((c) => normalizeCeremonyState(c.state) === 'live');
    const nextCeremony =
      displayCeremonies.find((c) => normalizeCeremonyState(c.state) !== 'completed') ||
      displayCeremonies[0];
    const activeDelay = wedding.liveOverride?.delayMinutes || 0;
    const fmtCeremonyTime = (iso?: string) => {
      if (!iso) return 'Time TBD';
      try {
        return new Date(iso).toLocaleTimeString('en-IN', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
          timeZone: wedding.venueTimezone || 'Asia/Kolkata',
        });
      } catch {
        return 'Time TBD';
      }
    };

    const unassignedConfirmed = households.filter((h: any) => {
      if (Array.isArray(h.roomIds) && h.roomIds.length > 0) return false;
      return doesHouseholdNeedRoomCanonical(h, { onlyConfirmed: true });
    }).length;
    const pendingHostDesign = wedding.hostDesignRequest?.status === 'pending' ? 1 : 0;
    const pendingESign = wedding.eSignApproval?.approved ? 0 : 1;
    const pendingDrafts = wedding.customInviteMedia?.status === 'host_draft' ? 1 : 0;
    const hostApprovalsPending = pendingHostDesign + pendingESign + pendingDrafts;
    const blockersCount = (unassignedConfirmed > 0 ? 1 : 0) + (audioReplies > 0 ? 1 : 0) + hostApprovalsPending;

    const dietaryEntries = Object.entries(catering?.dietaryTotals || {})
      .filter(([, count]) => Number(count) > 0)
      .map(([label, count]) => ({ label, count: Number(count) }));

    const activeCrew = (crewPasses as any[]).filter(
      (p) => !p.expiresAt || new Date(p.expiresAt).getTime() > nowMs
    );
    const freeCount = activeCrew.filter((p) => (p.availabilityStatus || 'free') === 'free').length;
    const busyCount = activeCrew.filter((p) => p.availabilityStatus === 'busy').length;
    const breakCount = activeCrew.filter((p) => p.availabilityStatus === 'break').length;

    let readyToClusterCount = 0;
    let outstationMembers = 0;
    let idUploaded = 0;
    let travelNeedsCount = 0;
    let ticketsUploaded = 0;
    for (const h of households as any[]) {
      if (h.rsvpStatus === 'declined') continue;
      const isOutstation = h.guestOrigin !== 'local';
      const hasHouseholdTicket = Array.isArray(h.ticketAttachments) && h.ticketAttachments.length > 0;
      let hasMemberTicket = false;
      for (const m of h.members || []) {
        if (isOutstation) {
          outstationMembers += 1;
          if (m.idDocKey) idUploaded += 1;
        }
        if (m.ticketStorageKey) hasMemberTicket = true;
        for (const leg of m.travelLegs || []) {
          if ((leg.direction || 'arrival') === 'arrival' && (leg.arrivalTime || leg.departureTime) && !leg.batchId) {
            readyToClusterCount += 1;
          }
        }
      }
      if (doesHouseholdNeedPickupCanonical(h)) {
        travelNeedsCount += 1;
        if (hasHouseholdTicket || hasMemberTicket) ticketsUploaded += 1;
      }
    }
    const idMissing = Math.max(0, outstationMembers - idUploaded);
    const ticketsPending = Math.max(0, travelNeedsCount - ticketsUploaded);

    const completedBatchesCount = displayBatches.filter((b: any) =>
      isPickupBatchActiveOrComplete(b.status)
    ).length;

    const mediaCountsMap = new Map<string, number>();
    for (const row of mediaAgg as any[]) {
      mediaCountsMap.set(String(row._id || ''), Number(row.count || 0));
    }
    const pendingMoments = mediaCountsMap.get('pending_review') || 0;
    const approvedMoments = mediaCountsMap.get('published') || 0;
    const hiddenMoments = mediaCountsMap.get('hidden') || 0;
    const galleryWindowDays = Number(wedding.galleryRetentionDays || 45);
    const purgeAtRaw = wedding.retentionState?.galleryPurgeScheduledFor
      ? new Date(wedding.retentionState.galleryPurgeScheduledFor).getTime()
      : wedding.endDate
      ? new Date(wedding.endDate).getTime() + galleryWindowDays * 86400000
      : null;
    const daysToArchiveLock =
      purgeAtRaw && Number.isFinite(purgeAtRaw)
        ? Math.max(0, Math.ceil((purgeAtRaw - nowMs) / 86400000))
        : galleryWindowDays;

    const msgStats = (msgAgg as any[])[0] || {};
    const optOutCount = (households as any[]).filter((h) => Boolean(h.whatsappOptOut)).length;
    const sentToday = Number(msgStats.sentToday || 0);
    const scheduled24h = Number(msgStats.scheduled24h || 0);
    const failedCount = Number(msgStats.failedCount || 0);

    return res.json({
      success: true,
      weddingId: wid,
      telemetry: {
        wedding_confirmed_guests: {
          formatted: `${confirmedPax} ${confirmedPax === 1 ? 'Guest' : 'Guests'}`,
          status: `${confirmedHh + partialHh}/${totalHouseholds} ${totalHouseholds === 1 ? 'family' : 'families'} attending`,
          percentage: rsvpPct,
          confirmedHh,
          partialHh,
          maybeHh,
          pendingHh,
          declinedHh,
          items: households.slice(0, 4).map((h: any) => ({
            name: h.householdName,
            category: `${h.side || 'common'} · ${h.members?.length || 0} guests`,
            status: h.rsvpStatus || 'pending',
            time: h.familyInviteCode || '',
          })),
        },
        wedding_room_readiness: {
          formatted: `${assignedRooms}/${rooms.length}`,
          status: `${revealedRooms} assigned`,
          percentage: roomPct,
          totalRooms: rooms.length,
          publishedRooms: revealedRooms,
          draftRooms,
          availableRooms,
          maintenanceRooms,
          items: rooms.slice(0, 4).map((r: any) => ({
            name: `${r.hotelName} · ${r.roomNumber}`,
            category: r.roomType || 'suite',
            status:
              r.visibility === 'checked_in'
                ? 'Checked In'
                : r.visibility === 'published' || r.visibility === 'draft_assigned'
                ? 'Assigned'
                : r.visibility === 'maintenance'
                ? 'Maintenance'
                : 'Open',
            time: (r.assignedHouseholdId && hhNameById.get(String(r.assignedHouseholdId))) || 'Unassigned',
          })),
        },
        wedding_reply_triage: {
          formatted: totalPendingTriage > 0 ? `${totalPendingTriage} Unread` : 'All Caught Up',
          status: `${audioReplies} voice · ${textReplies} text`,
          totalPending: totalPendingTriage,
          audioReplies,
          textReplies,
          followUps,
          unlinkedNums,
          noReplyCount: pendingHh,
          items: inboxPreviewMockless(triage),
        },
        wedding_ceremony_pulse: {
          formatted: liveCeremony ? liveCeremony.title : nextCeremony?.title || 'No Ceremonies Yet',
          status: activeDelay > 0 ? `+${activeDelay}m delay` : `${displayCeremonies.length} ceremonies`,
          nextTime: nextCeremony ? fmtCeremonyTime(nextCeremony.startTime) : '',
          isLiveNow: Boolean(liveCeremony),
          upcomingNext: nextCeremony?.venueName || wedding.venueCity || 'Venue ready',
          items: displayCeremonies.slice(0, 5).map((c) => ({
            name: c.title,
            phaseKey: c.phaseKey,
            category: c.usingBackupVenue ? `${c.activeNoticeReason || 'Alternate Venue'}: ${c.backupVenueName}` : c.venueName,
            status: c.state || 'scheduled',
            time: c.delayMinutes ? `+${c.delayMinutes}m` : fmtCeremonyTime(c.startTime),
          })),
        },
        wedding_readiness_radar: {
          formatted: `${blockersCount} ${blockersCount === 1 ? 'Blocker' : 'Blockers'}`,
          status: blockersCount === 0 ? 'All systems ready' : 'Action needed before ceremony',
          blockersCount,
          unassignedConfirmed,
          availableRooms,
          pendingTriage: totalPendingTriage,
          unansweredHouseholds: pendingHh,
          pendingApprovals: hostApprovalsPending,
          confirmedPax,
          confirmedHh,
          pendingHh,
          publishedRooms: revealedRooms,
          pickupBatchesCount: displayBatches.length,
          items: [
            { name: 'Confirmed Families Needing Rooms', category: 'Rooms & Keys', status: unassignedConfirmed > 0 ? `${unassignedConfirmed} waiting` : 'Clear' },
            { name: 'Host E-Sign Verification', category: 'Family Host Portal', status: pendingESign ? 'Pending' : 'Signed' },
            { name: 'Pending Host Design Request', category: 'Theme Studio', status: pendingHostDesign ? 'Review' : 'Clear' },
            { name: 'Inbound Voice Replies', category: 'WhatsApp Chats', status: audioReplies > 0 ? `${audioReplies} waiting` : 'Clear' },
          ],
        },
        wedding_catering_dietary: {
          formatted: `${confirmedPax} ${confirmedPax === 1 ? 'Plate' : 'Plates'}`,
          status: dietaryEntries.length > 0 ? dietaryEntries.map((e) => `${e.label} ${e.count}`).join(' · ') : 'No confirmed plates yet',
          dietaryEntries,
          chauviharCount: Number(catering?.chauviharCount || 0),
          maybePax: Number(catering?.totalMaybePax || 0),
          kidsCount: Number(catering?.kidsCount || 0),
          elderCount: Number(catering?.ageTotals?.elder || 0),
          items: dietaryEntries.map((e) => ({ name: e.label, category: 'Confirmed meal count', status: `${e.count}` })),
        },
        wedding_pickup_batches: {
          formatted: `${displayBatches.length} ${displayBatches.length === 1 ? 'Vehicle' : 'Vehicles'}`,
          status: `${activeCrew.length} active 72h crew passes`,
          activePasses: activeCrew.length,
          batchesCount: displayBatches.length,
          completedBatches: completedBatchesCount,
          readyToClusterCount,
          items: displayBatches.slice(0, 4).map((b: any) => ({
            name: b.vehicleLabel || b.batchLabel || `${b.mode || 'flight'} Transfer`,
            category: `${b.memberStops?.length || 0} stops`,
            status: b.status || 'scheduled',
          })),
        },
        wedding_host_approvals: {
          formatted: `${hostApprovalsPending} Pending`,
          status: hostApprovalsPending === 0 ? 'All Host approvals complete' : `${hostApprovalsPending} items need Host or Planner review`,
          pendingCount: hostApprovalsPending,
          totalGates: 3,
          items: [
            ...(pendingESign ? [{ name: 'Pre-Broadcast E-Sign', category: 'Waiting Host proof', status: 'Pending' }] : []),
            ...(pendingHostDesign ? [{ name: 'Host Theme Request', category: 'Theme Studio review', status: 'Review' }] : []),
            ...(pendingDrafts ? [{ name: 'Host Custom Invite Draft', category: 'Memories & Archive publish', status: 'Draft' }] : []),
          ],
        },
        wedding_id_and_tickets_tracker: {
          formatted: `${idUploaded} / ${outstationMembers} IDs`,
          status: `${ticketsUploaded} / ${travelNeedsCount} family tickets uploaded`,
          idUploaded,
          idMissing,
          outstationMembers,
          ticketsUploaded,
          ticketsPending,
          items: [
            { name: 'Guest ID Proofs Uploaded', category: `${outstationMembers} outstation members`, status: `${idUploaded}` },
            { name: 'Travel Tickets Uploaded', category: `${travelNeedsCount} shuttle-eligible families`, status: `${ticketsUploaded}` },
          ],
        },
        wedding_ground_crew_roster: {
          formatted: `${activeCrew.length} Active Crew`,
          status: `${freeCount} Free · ${busyCount} Busy · ${breakCount} Break`,
          freeCount,
          busyCount,
          breakCount,
          activeCount: activeCrew.length,
          waitingArrivals: readyToClusterCount,
          items: activeCrew.slice(0, 4).map((p: any) => ({
            name: p.label || 'Crew Desk',
            category: p.role || 'coordinator',
            status: p.availabilityStatus || 'free',
          })),
        },
        wedding_moments_and_table_qr: {
          formatted: `${approvedMoments} Approved`,
          status: `${pendingMoments} awaiting moderation · Table QR ${wedding.tableQrEnabled !== false ? 'Active' : 'Paused'}`,
          pendingCount: pendingMoments,
          approvedCount: approvedMoments,
          hiddenCount: hiddenMoments,
          tableQrEnabled: wedding.tableQrEnabled !== false,
          daysToArchiveLock,
          items: [
            { name: 'Pending Moderation Queue', category: 'Table QR & Guest Cam', status: `${pendingMoments}` },
            { name: 'Published Moments', category: 'Visible to guests', status: `${approvedMoments}` },
          ],
        },
        wedding_whatsapp_delivery_health: {
          formatted: `${sentToday} Sent Today`,
          status: `${scheduled24h} scheduled · ${failedCount} failed`,
          sentToday,
          scheduled24h,
          failedCount,
          optOutCount,
          approvedTemplatesCount: Number(approvedTemplatesCount || 0),
          items: [
            { name: 'Scheduled Next 24h', category: 'Rolling reminders & blasts', status: `${scheduled24h}` },
            { name: 'Opted-Out Households', category: 'Automatic DND skip', status: `${optOutCount}` },
          ],
        },
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

function inboxPreviewMockless(triage: any) {
  return [
    ...(triage?.audioReplies || []).slice(0, 2).map((m: any) => ({
      name: m.householdName || m.senderProfileName || m.fromPhoneE164,
      category: 'Voice note awaiting review',
      status: 'Voice',
    })),
    ...(triage?.textReplies || []).slice(0, 2).map((m: any) => ({
      name: m.householdName || m.senderProfileName || m.fromPhoneE164,
      category: String(m.textBody || 'Text reply').slice(0, 72),
      status: 'Text',
    })),
  ].slice(0, 2);
}

function parseHexColorRgb(hex: string): [number, number, number] | null {
  const raw = String(hex || '').trim().replace(/^#/, '');
  if (raw.length === 3) {
    const r = parseInt(raw[0] + raw[0], 16);
    const g = parseInt(raw[1] + raw[1], 16);
    const b = parseInt(raw[2] + raw[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  if (raw.length === 6 || raw.length === 8) {
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  return null;
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function computeHexContrastRatio(hexA: string, hexB: string): number | null {
  const rgbA = parseHexColorRgb(hexA);
  const rgbB = parseHexColorRgb(hexB);
  if (!rgbA || !rgbB) return null;
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

async function resolveSignedThemeArtworkUrls(wedding: any): Promise<{
  backdropWebpUrl: string;
  archFrameWebpUrl: string;
  crestWebpUrl: string;
}> {
  const storage = getStorageAdapter();
  const signOptional = async (key?: string): Promise<string> => {
    const trimmed = String(key || '').trim();
    if (!trimmed) return '';
    try {
      return await storage.createPresignedDownloadUrl(trimmed, 3600);
    } catch {
      return '';
    }
  };
  const [backdropWebpUrl, archFrameWebpUrl, crestWebpUrl] = await Promise.all([
    signOptional(wedding?.backdropWebpKey),
    signOptional(wedding?.archFrameWebpKey),
    signOptional(wedding?.crestWebpKey),
  ]);
  return { backdropWebpUrl, archFrameWebpUrl, crestWebpUrl };
}

/**
 * Planner Theme Artwork Presigned Upload URL (`POST /api/wedding/planner/weddings/:weddingId/theme-artwork/upload-url`):
 * Issues a scoped private R2 presigned PUT URL for luxury invitation backdrop, arch frame, monogram crest,
 * or full custom designer invitation card uploads (WEBP / PNG / JPG).
 */
router.post('/weddings/:weddingId/theme-artwork/upload-url', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const slot = String(req.body?.slot || 'backdrop').trim();
    if (
      ![
        'backdrop',
        'arch_frame',
        'crest',
        'custom_card',
        'royal_haveli_slot',
        'ceremony_photo',
        'ambient_audio',
      ].includes(slot)
    ) {
      return res.status(400).json({ error: 'Invalid artwork slot.' });
    }
    const mimeType = String(
      req.body?.mimeType || (slot === 'ambient_audio' ? 'audio/mpeg' : 'image/webp')
    )
      .trim()
      .toLowerCase();
    const isAudioSlot = slot === 'ambient_audio';
    const validImageMimes = ['image/webp', 'image/png', 'image/jpeg', 'image/jpg'];
    const validAudioMimes = [
      'audio/mpeg',
      'audio/mp3',
      'audio/mp4',
      'audio/wav',
      'audio/aac',
      'audio/x-m4a',
    ];
    if (isAudioSlot && !validAudioMimes.includes(mimeType)) {
      return res.status(400).json({ error: 'Only MP3, WAV, or M4A ambient audio files are supported.' });
    }
    if (!isAudioSlot && !validImageMimes.includes(mimeType)) {
      return res.status(400).json({ error: 'Only WEBP, PNG, or JPG artwork images are supported.' });
    }
    const fileName = String(req.body?.fileName || `${slot}.webp`).trim();
    const fileSizeBytes =
      req.body?.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined;
    const upload = await issuePresignedUploadUrl({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      category: 'custom_invite',
      fileName: `${slot}-${fileName}`,
      mimeType,
      fileSizeBytes,
    });
    return res.json({ ...upload, slot });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Planner Theme & Design Publisher (`PATCH /api/wedding/planner/weddings/:weddingId/theme-design`):
 * Publishes any of the 9 religion/tradition themes, sacred crest, venueSetting, 3-layer R2 artwork,
 * inviteCardMode, WCAG-validated palette overrides, and community tone pack, syncs ceremony skins,
 * invalidates slug cache, and optionally marks a pending Host design request published.
 */
router.patch('/weddings/:weddingId/theme-design', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    await ensureSystemPresetsSeeded();

    const validSettings: WeddingVenueSetting[] = [
      'palace_fort',
      'beach_resort',
      'hills_garden',
      'temple_heritage',
      'city_banquet',
    ];

    if (req.body?.themePresetKey || req.body?.themeKey) {
      const rawKey = String(req.body.themePresetKey || req.body.themeKey).toLowerCase().trim();
      const normalizedKey = rawKey === 'classic_nikah_anand' ? 'classic_nikah' : rawKey;
      let preset = await getThemePresetModel()
        .findOne({ presetKey: normalizedKey, isActive: { $ne: false } })
        .lean();
      if (!preset && (normalizedKey === 'royal_aangan_story' || normalizedKey === 'royal_haveli')) {
        await ensureSystemPresetsSeeded();
        preset = await getThemePresetModel()
          .findOne({ presetKey: normalizedKey, isActive: { $ne: false } })
          .lean();
      }
      if (!preset) {
        return res.status(400).json({ error: 'ThemePreset not found or inactive.' });
      }
      wedding.themePresetKey = preset.presetKey;
      wedding.baseThemeTokens = preset.ceremonySkins.pre_wedding;
      wedding.postWeddingThemeTokens = preset.ceremonySkins.post_wedding;

      const ceremonies = await getCeremonyModel().find({ weddingId: wedding._id });
      await Promise.all(
        ceremonies.map((c) => {
          const skin =
            preset.ceremonySkins[c.phaseKey as keyof typeof preset.ceremonySkins] ||
            preset.ceremonySkins.pre_wedding;
          c.themeTokens = skin;
          return c.save();
        })
      );
    }

    if (req.body?.inviteCardMode !== undefined) {
      const mode = String(req.body.inviteCardMode).trim();
      if (mode !== 'layered_theme' && mode !== 'full_custom_designer') {
        return res.status(400).json({ error: 'inviteCardMode must be layered_theme or full_custom_designer.' });
      }
      wedding.inviteCardMode = mode;
    }

    if (req.body?.customCrestUrl !== undefined) {
      wedding.customCrestUrl = String(req.body.customCrestUrl || '').trim().slice(0, 500);
    }

    if (req.body?.customCoverBannerUrl !== undefined) {
      wedding.customCoverBannerUrl = String(req.body.customCoverBannerUrl || '').trim().slice(0, 500);
    }

    const keysToAttach: string[] = [];
    const scopeCheck = { agencyId: String(wedding.agencyId), weddingId: String(wedding._id) };
    if (req.body?.backdropWebpKey !== undefined) {
      const raw = String(req.body.backdropWebpKey || '').trim();
      wedding.backdropWebpKey = raw ? assertValidWeddingStorageKey(raw, scopeCheck) : '';
      if (wedding.backdropWebpKey) keysToAttach.push(wedding.backdropWebpKey);
    }
    if (req.body?.archFrameWebpKey !== undefined) {
      const raw = String(req.body.archFrameWebpKey || '').trim();
      wedding.archFrameWebpKey = raw ? assertValidWeddingStorageKey(raw, scopeCheck) : '';
      if (wedding.archFrameWebpKey) keysToAttach.push(wedding.archFrameWebpKey);
    }
    if (req.body?.crestWebpKey !== undefined) {
      const raw = String(req.body.crestWebpKey || '').trim();
      wedding.crestWebpKey = raw ? assertValidWeddingStorageKey(raw, scopeCheck) : '';
      if (wedding.crestWebpKey) keysToAttach.push(wedding.crestWebpKey);
    }

    if (req.body?.customPaletteOverrides !== undefined) {
      if (req.body.customPaletteOverrides === null) {
        wedding.customPaletteOverrides = undefined;
      } else if (typeof req.body.customPaletteOverrides === 'object') {
        const p = req.body.customPaletteOverrides;
        const cleanHex = (v: any) =>
          typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v.trim()) ? v.trim() : undefined;
        const nextOverrides = {
          background: cleanHex(p.background),
          surface: cleanHex(p.surface),
          primary: cleanHex(p.primary),
          accent: cleanHex(p.accent),
          ink: cleanHex(p.ink),
          mutedInk: cleanHex(p.mutedInk),
        };
        const resolvedBg = nextOverrides.background || wedding.baseThemeTokens?.background || '#FDFBF7';
        const resolvedSurface = nextOverrides.surface || wedding.baseThemeTokens?.surface || resolvedBg;
        const resolvedInk = nextOverrides.ink || wedding.baseThemeTokens?.ink || '#1E1A18';

        if (nextOverrides.background || nextOverrides.ink) {
          const bgRatio = computeHexContrastRatio(resolvedBg, resolvedInk);
          if (bgRatio !== null && bgRatio < 4.5) {
            return res.status(400).json({
              error: `Text contrast (${bgRatio}:1) is too low for elder readability. Choose a darker text or lighter background (minimum 4.5:1).`,
              code: 'CONTRAST_TOO_LOW',
              contrastRatio: bgRatio,
            });
          }
        }
        if (nextOverrides.surface || nextOverrides.ink) {
          const surfaceRatio = computeHexContrastRatio(resolvedSurface, resolvedInk);
          if (surfaceRatio !== null && surfaceRatio < 4.5) {
            return res.status(400).json({
              error: `Card surface contrast (${surfaceRatio}:1) is too low for readability (minimum 4.5:1).`,
              code: 'CONTRAST_TOO_LOW',
              contrastRatio: surfaceRatio,
            });
          }
        }
        wedding.customPaletteOverrides = nextOverrides;
      }
    }

    if (req.body?.tonePackKey) {
      const pack = await getCommunityTonePackModel()
        .findOne({ packKey: String(req.body.tonePackKey).trim() })
        .lean();
      if (pack) {
        wedding.tonePackKey = pack.packKey;
        if (req.body?.syncTonePhrases !== false) {
          wedding.toneCopy = {
            ...wedding.toneCopy,
            default: pack.phrases,
          };
        }
      }
    }

    if (req.body?.venueSetting && validSettings.includes(req.body.venueSetting)) {
      wedding.venueSetting = req.body.venueSetting;
    }

    if (req.body?.venueCity && typeof req.body.venueCity === 'string') {
      wedding.venueCity = req.body.venueCity.trim().slice(0, 80);
    }

    if (req.body?.sacredCrest !== undefined) {
      wedding.sacredCrest = String(req.body.sacredCrest).slice(0, 140);
      if (wedding.toneCopy?.default) {
        wedding.toneCopy.default.blessingHeader = wedding.sacredCrest;
      }
    }

    if (req.body?.royalHaveliMedia && typeof req.body.royalHaveliMedia === 'object') {
      const sanitizedMedia = sanitizeRoyalHaveliMediaInput(req.body.royalHaveliMedia, scopeCheck);
      wedding.royalHaveliMedia = sanitizedMedia.config;
      wedding.markModified('royalHaveliMedia');
      if (sanitizedMedia.keysToAttach.length > 0) {
        keysToAttach.push(...sanitizedMedia.keysToAttach);
      }
    }

    if (req.body?.royalHaveliEtiquette && typeof req.body.royalHaveliEtiquette === 'object') {
      const sanitizedEtiquette = sanitizeRoyalHaveliEtiquetteInput(req.body.royalHaveliEtiquette);
      wedding.royalHaveliEtiquette = {
        ...(wedding.royalHaveliEtiquette || {}),
        ...sanitizedEtiquette,
      };
      wedding.markModified('royalHaveliEtiquette');
    }

    if (Array.isArray(req.body?.enabledLocales) && req.body.enabledLocales.length > 0) {
      wedding.enabledLocales = req.body.enabledLocales.map((l: any) => String(l).trim()).filter(Boolean);
    }

    if (req.body?.sectionNotes && typeof req.body.sectionNotes === 'object') {
      const currentRsvp: any =
        wedding.rsvpConfig && typeof wedding.rsvpConfig === 'object'
          ? { ...(wedding.rsvpConfig as any) }
          : buildDefaultRsvpConfig(wedding.tonePackKey);
      const resolvedCurrent = resolveSectionNotes(currentRsvp);
      const incomingNotes = req.body.sectionNotes as Record<string, any>;
      for (const key of SECTION_NOTE_KEYS) {
        const patch = incomingNotes[key];
        if (!patch || typeof patch !== 'object') continue;
        const prev = resolvedCurrent[key];
        resolvedCurrent[key] = {
          // Ownership rule: `enabled` is controlled in RSVP & Rules; Design & Preview customizes copy & required flag.
          enabled: prev.enabled,
          label:
            typeof patch.label === 'string' && patch.label.trim()
              ? patch.label.trim().slice(0, 80)
              : prev.label,
          placeholder:
            typeof patch.placeholder === 'string'
              ? patch.placeholder.trim().slice(0, 160)
              : prev.placeholder,
          required: patch.required !== undefined ? Boolean(patch.required) : prev.required,
        };
      }
      currentRsvp.sectionNotes = resolvedCurrent;
      currentRsvp.askFoodAllergies = resolvedCurrent.meals.enabled;
      wedding.rsvpConfig = currentRsvp;
      wedding.markModified('rsvpConfig');
    }

    if (wedding.hostDesignRequest) {
      if (req.body?.declineHostRequest === true) {
        wedding.hostDesignRequest.status = 'declined';
      } else if (req.body?.approveHostRequest || wedding.hostDesignRequest.status === 'pending') {
        wedding.hostDesignRequest.status = 'published';
      }
    }

    await wedding.save();
    if (keysToAttach.length > 0) {
      await markPendingUploadsAttached(keysToAttach).catch(() => {});
    }
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => {});
    const [signedArtwork, signedRoyalHaveliMedia] = await Promise.all([
      resolveSignedThemeArtworkUrls(wedding),
      resolveSignedRoyalHaveliMedia(wedding),
    ]);

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'wedding.theme_published',
      audience: 'all',
      data: {
        themePresetKey: wedding.themePresetKey,
        inviteCardMode: wedding.inviteCardMode || 'layered_theme',
        venueSetting: wedding.venueSetting,
        sacredCrest: wedding.sacredCrest,
      },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Planner',
        summary: `Published theme "${wedding.themePresetKey}" (${wedding.venueCity} · ${wedding.venueSetting})`,
        entityType: 'wedding',
        entityId: String(wedding._id),
        hostVisible: true,
      },
    });

    return res.json({
      wedding: {
        ...(typeof (wedding as any).toObject === 'function' ? (wedding as any).toObject() : wedding),
        ...signedArtwork,
        royalHaveliMedia: signedRoyalHaveliMedia,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Planner Host Portal Publisher (`PATCH /api/wedding/planner/weddings/:weddingId/host-portal/publish`):
 * Atomically saves portal access toggles, 21 view-only host visibility permissions, and the
 * validated Host Support Directory, stamps `hostPortalPublishedAt`, clears slug cache, logs
 * host-visible activity, and pushes `host.permissions_updated` over SSE to live Family Hosts.
 */
router.patch('/weddings/:weddingId/host-portal/publish', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    applyHostPortalConfigPatch(wedding, req.body || {}, { strictDirectoryPhone: true });
    wedding.hostPortalPublishedAt = new Date();
    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => {});

    const effectivePerms = {
      ...DEFAULT_HOST_PERMISSIONS,
      ...(wedding.hostPermissions || {}),
    };
    const portalActive = wedding.hostPortalEnabled !== false;

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'host.permissions_updated',
      audience: 'all',
      data: {
        action: 'host_portal_published',
        hostPortalEnabled: portalActive,
        hostOtpRequired: wedding.hostOtpRequired !== false,
        hostSideIsolation: Boolean(wedding.hostSideIsolationEnabled ?? wedding.hostSideIsolation),
        hidePendingGuestNames: Boolean(wedding.hidePendingGuestNames),
        hostPortalPublishedAt: wedding.hostPortalPublishedAt,
      },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Planner',
        summary: portalActive
          ? 'Published Host Portal settings, visibility rules, and support directory live'
          : 'Saved and published Host Portal settings (portal paused for family sign-ins)',
        entityType: 'wedding',
        entityId: String(wedding._id),
        hostVisible: true,
      },
    });

    return res.json({
      wedding,
      hostPortalPublishedAt: wedding.hostPortalPublishedAt,
      hostPermissions: effectivePerms,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/host-design-request/decline', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    if (!wedding.hostDesignRequest) {
      return res.status(404).json({ error: 'No host design request found on this wedding.' });
    }
    wedding.hostDesignRequest.status = 'declined';
    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => null);

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'wedding.theme_request_declined',
      audience: 'host',
      data: {
        status: 'declined',
        reason: req.body?.reason ? String(req.body.reason).trim().slice(0, 240) : undefined,
      },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Planner',
        summary: 'Declined pending family host theme request.',
        entityType: 'wedding',
        entityId: String(wedding._id),
        hostVisible: true,
      },
    });

    return res.json({
      wedding: {
        _id: String(wedding._id),
        hostDesignRequest: wedding.hostDesignRequest,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/households', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const rawHouseholds = await getHouseholdModel()
      .find({ weddingId: wedding._id })
      .sort({ createdAt: -1 })
      .lean();
    const households = rawHouseholds.map((hh: any) =>
      hydrateHouseholdIdFieldsForPlanner(hh, wedding)
    );
    return res.json({ households });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/rooms', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const rooms = await getRoomModel()
      .find({ weddingId: wedding._id })
      .sort({ hotelName: 1, floor: 1, roomNumber: 1 })
      .lean();
    return res.json({ rooms });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/pickups', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const batches = await getTravelBatchModel()
      .find({ weddingId: wedding._id })
      .sort({ windowStart: 1 })
      .lean();
    return res.json({ batches });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/groups', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const [groups, allHouseholds] = await Promise.all([
      getGuestGroupModel().find({ weddingId: wedding._id }).sort({ createdAt: -1 }).lean(),
      getHouseholdModel()
        .find({ weddingId: wedding._id })
        .select(
          '_id side rsvpStatus functionGroupId inviteTierId primaryPhoneE164 members.phoneE164 members.invitedCeremonyIds replyChannels hasUnreviewedReply customTags lastInboundAt'
        )
        .lean(),
    ]);

    const hhById = new Map(allHouseholds.map((hh: any) => [String(hh._id), hh]));
    const cutoff24hMs = Date.now() - 24 * 60 * 60 * 1000;

    const enrichedGroups = groups.map((g: any) => {
      let matched: any[] = [];
      if (g.kind === 'static') {
        matched = (g.householdIds || [])
          .map((id: any) => hhById.get(String(id)))
          .filter(Boolean);
      } else {
        const f = g.filterCriteria || {};
        const tagsList = Array.isArray(f.customTags)
          ? f.customTags.map((t: any) => String(t).trim()).filter(Boolean)
          : [];
        matched = allHouseholds.filter((hh: any) => {
          if (f.side && hh.side !== f.side) return false;
          if (f.rsvpStatus && hh.rsvpStatus !== f.rsvpStatus) return false;
          if (f.ceremonyId) {
            const targetCid = String(f.ceremonyId);
            const hasCer = (hh.members || []).some((m: any) =>
              (m.invitedCeremonyIds || []).some((id: any) => String(id) === targetCid)
            );
            if (!hasCer) return false;
          }
          if (f.replyChannel && !(hh.replyChannels || []).includes(f.replyChannel)) return false;
          if (typeof f.hasUnreviewedReply === 'boolean' && Boolean(hh.hasUnreviewedReply) !== f.hasUnreviewedReply) {
            return false;
          }
          if (tagsList.length > 0) {
            const hhTags = hh.customTags || [];
            if (!tagsList.some((t: string) => hhTags.includes(t))) return false;
          } else if (f.customTag && !(hh.customTags || []).includes(f.customTag)) {
            return false;
          }
          if (f.within24hWindow) {
            if (!hh.lastInboundAt || new Date(hh.lastInboundAt).getTime() < cutoff24hMs) return false;
          }
          const fgFilter = String(f.functionGroupId || f.inviteTierId || '').trim();
          if (fgFilter) {
            const hhFg = readHouseholdFunctionGroupId(hh);
            if (fgFilter === '__unassigned__') {
              if (hhFg) return false;
            } else if (hhFg !== fgFilter) {
              return false;
            }
          }
          return true;
        });
      }

      const householdCount = matched.length;
      const memberPhoneCount = matched.reduce((acc, hh) => {
        const phones = new Set<string>();
        for (const m of hh.members || []) {
          if (m.phoneE164) phones.add(m.phoneE164);
        }
        if (phones.size === 0 && hh.primaryPhoneE164) phones.add(hh.primaryPhoneE164);
        return acc + phones.size;
      }, 0);
      return {
        ...g,
        householdCount,
        memberPhoneCount,
        estimatedCount: householdCount,
      };
    });
    return res.json({ groups: enrichedGroups });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// [RETIRED-PHASE-1] Unused planner /crew-passes route removed cleanly in Section 4 cleanup.

router.get('/weddings/:weddingId/hosts', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const hosts = await getWeddingUserModel()
      .find({
        agencyId: wedding.agencyId,
        role: 'host',
        allowedWeddingIds: wedding._id,
        isActive: { $ne: false },
      })
      .select('_id name phoneE164 email hostSide isActive lastLoginAt createdAt hostMagicTokenIssuedAt hostMagicTokenExpiresAt hostMagicTokenRevokedAt')
      .sort({ createdAt: 1 })
      .lean();
    return res.json({
      hosts: hosts.map((h: any) => ({
        _id: String(h._id),
        userId: String(h._id),
        name: h.name,
        phoneE164: h.phoneE164 || '',
        email: h.email || '',
        hostSide: h.hostSide || 'both',
        isActive: h.isActive !== false,
        lastLoginAt: h.lastLoginAt || null,
        createdAt: h.createdAt,
        hasActiveMagicLink: Boolean(
          !h.hostMagicTokenRevokedAt &&
            h.hostMagicTokenExpiresAt &&
            new Date(h.hostMagicTokenExpiresAt).getTime() > Date.now()
        ),
        magicLinkExpiresAt: h.hostMagicTokenExpiresAt || null,
      })),
      hostPermissions: {
        ...DEFAULT_HOST_PERMISSIONS,
        ...(wedding.hostPermissions || {}),
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/hosts/invite', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const host = await inviteHostToWedding({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      invitedByUserId: req.weddingUser!.userId,
      name: String(req.body.name || 'Family Host'),
      phone: req.body.phone,
      email: req.body.email,
      hostSide:
        req.body.hostSide === 'bride' || req.body.hostSide === 'groom'
          ? req.body.hostSide
          : 'both',
    });
    return res.status(201).json({ host });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * On-the-Fly Acting Lead Delegation (`POST /weddings/:weddingId/delegate-lead`):
 * Callable by Agency Super Admin or the current Lead Planner for this wedding.
 * Grants `weddingRole: 'lead_planner'` + `access: 'edit'` to `targetUserId`, keeps the previous Lead
 * as `co_planner` (`access: 'edit'`), logs `ACTING_LEAD_DELEGATED` to ActivityLog, and broadcasts SSE.
 */
router.post('/weddings/:weddingId/delegate-lead', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const actor = req.weddingUser!;
    const isSuperAdmin = (actor.agencyRole || 'super_admin') === 'super_admin';
    const actorPerm = (actor.weddingPermissions || []).find(
      (p) => String(p.weddingId) === String(wedding._id)
    );
    const isCurrentLead =
      isSuperAdmin ||
      (wedding.leadPartnerUserId && String(wedding.leadPartnerUserId) === String(actor.userId)) ||
      actorPerm?.weddingRole === 'lead_planner';

    if (!isCurrentLead) {
      return res.status(403).json({
        error: 'Only the Agency Owner or active Lead Planner can delegate Acting Lead control.',
        code: 'LEAD_DELEGATION_FORBIDDEN',
      });
    }

    const targetUserId = String(req.body?.targetUserId || '').trim();
    if (!Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({ error: 'Valid targetUserId is required.' });
    }

    const WeddingUser = getWeddingUserModel();
    const targetUser = await WeddingUser.findOne({
      _id: targetUserId,
      agencyId: wedding.agencyId,
      role: 'planner',
      isActive: { $ne: false },
    });
    if (!targetUser) {
      return res.status(404).json({ error: 'Active agency planner not found.' });
    }

    const prevLeadId = wedding.leadPartnerUserId ? String(wedding.leadPartnerUserId) : null;
    if (prevLeadId && prevLeadId !== String(targetUser._id)) {
      const prevLead = await WeddingUser.findOne({
        _id: prevLeadId,
        agencyId: wedding.agencyId,
        role: 'planner',
      });
      if (prevLead) {
        const prevPerms = prevLead.weddingPermissions || [];
        const pIdx = prevPerms.findIndex((p) => String(p.weddingId) === String(wedding._id));
        if (pIdx >= 0) {
          prevPerms[pIdx].weddingRole = 'co_planner';
          prevPerms[pIdx].access = 'edit';
        } else if (prevLead.agencyRole === 'admin') {
          prevPerms.push({
            weddingId: wedding._id as Types.ObjectId,
            access: 'edit',
            weddingRole: 'co_planner',
            grantedAt: new Date(),
            grantedByUserId: new Types.ObjectId(actor.userId),
          });
        }
        prevLead.weddingPermissions = prevPerms;
        await prevLead.save();
      }
    }

    const targetPerms = targetUser.weddingPermissions || [];
    const tIdx = targetPerms.findIndex((p) => String(p.weddingId) === String(wedding._id));
    if (tIdx >= 0) {
      targetPerms[tIdx].access = 'edit';
      targetPerms[tIdx].weddingRole = 'lead_planner';
      targetPerms[tIdx].grantedAt = new Date();
      targetPerms[tIdx].grantedByUserId = new Types.ObjectId(actor.userId);
    } else if (targetUser.agencyRole === 'admin') {
      targetPerms.push({
        weddingId: wedding._id as Types.ObjectId,
        access: 'edit',
        weddingRole: 'lead_planner',
        grantedAt: new Date(),
        grantedByUserId: new Types.ObjectId(actor.userId),
      });
    }
    targetUser.weddingPermissions = targetPerms;
    if (!targetUser.allowedWeddingIds.some((id) => String(id) === String(wedding._id))) {
      targetUser.allowedWeddingIds.push(wedding._id as Types.ObjectId);
    }
    await targetUser.save();

    wedding.leadPartnerUserId = targetUser._id as Types.ObjectId;
    wedding.leadPartnerName = targetUser.name;
    wedding.leadPartnerPhoneE164 = targetUser.phoneE164 || undefined;
    await wedding.save();

    await getActivityLogModel().create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      actorRole: 'planner',
      actorId: String(actor.userId),
      actorName: actor.name || 'Planner',
      action: 'ACTING_LEAD_DELEGATED',
      summary: `${actor.name || 'Planner'} delegated Acting Lead control to ${targetUser.name}.`,
      entityType: 'wedding',
      entityId: String(wedding._id),
      hostVisible: false,
      metadata: {
        previousLeadUserId: prevLeadId,
        newLeadUserId: String(targetUser._id),
      },
    });

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'wedding.lead_delegated',
      audience: 'planner',
      data: {
        leadPartnerUserId: String(targetUser._id),
        leadPartnerName: targetUser.name,
      },
    });

    return res.json({
      ok: true,
      wedding: {
        _id: String(wedding._id),
        leadPartnerUserId: String(targetUser._id),
        leadPartnerName: targetUser.name,
        leadPartnerPhoneE164: targetUser.phoneE164 || '',
      },
      actingLead: normalizeWeddingUserPayload(targetUser as any),
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/hosts/:hostId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const hostId = String(req.params.hostId || '');
    if (!Types.ObjectId.isValid(hostId)) {
      return res.status(404).json({ error: 'Host not found.' });
    }
    const WeddingUser = getWeddingUserModel();
    const host = await WeddingUser.findOne({
      _id: hostId,
      agencyId: wedding.agencyId,
      role: 'host',
      allowedWeddingIds: wedding._id,
    });
    if (!host) return res.status(404).json({ error: 'Host not found for this wedding.' });

    if (req.body?.name !== undefined) {
      const nextName = String(req.body.name || '').trim().slice(0, 100);
      if (!nextName) return res.status(400).json({ error: 'Host name cannot be empty.' });
      host.name = nextName;
    }
    if (req.body?.phone !== undefined) {
      const rawPhone = String(req.body.phone || '').trim();
      if (!rawPhone) {
        host.phoneE164 = undefined;
      } else {
        const norm = normalizeToE164(rawPhone, 'IN');
        if (!norm) return res.status(400).json({ error: 'Enter a valid WhatsApp phone number.' });
        const collision = await WeddingUser.findOne({
          _id: { $ne: host._id },
          agencyId: wedding.agencyId,
          role: 'host',
          phoneE164: norm,
        }).lean();
        if (collision) {
          return res.status(409).json({ error: 'Another host already uses this WhatsApp phone number.' });
        }
        host.phoneE164 = norm;
      }
    }
    if (req.body?.email !== undefined) {
      const nextEmail = String(req.body.email || '').trim().toLowerCase();
      if (!nextEmail) {
        host.email = undefined;
      } else {
        const collision = await WeddingUser.findOne({
          _id: { $ne: host._id },
          agencyId: wedding.agencyId,
          role: 'host',
          email: nextEmail,
        }).lean();
        if (collision) {
          return res.status(409).json({ error: 'Another host already uses this email address.' });
        }
        host.email = nextEmail;
      }
    }
    if (!host.phoneE164 && !host.email) {
      return res.status(400).json({ error: 'Host must retain a WhatsApp phone number or email.' });
    }
    if (req.body?.hostSide === 'bride' || req.body?.hostSide === 'groom' || req.body?.hostSide === 'both') {
      host.hostSide = req.body.hostSide;
    }
    await host.save();
    await syncWeddingUserToCoreMembership(host).catch(() => null);

    return res.json({
      host: {
        _id: String(host._id),
        name: host.name,
        phoneE164: host.phoneE164 || '',
        email: host.email || '',
        hostSide: host.hostSide || 'both',
        isActive: host.isActive !== false,
        lastLoginAt: host.lastLoginAt || null,
        createdAt: host.createdAt,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/hosts/:hostId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const hostId = String(req.params.hostId || '');
    if (!Types.ObjectId.isValid(hostId)) {
      return res.status(404).json({ error: 'Host not found.' });
    }
    const WeddingUser = getWeddingUserModel();
    const host = await WeddingUser.findOne({
      _id: hostId,
      agencyId: wedding.agencyId,
      role: 'host',
      allowedWeddingIds: wedding._id,
    });
    if (!host) return res.status(404).json({ error: 'Host not found for this wedding.' });

    host.allowedWeddingIds = (host.allowedWeddingIds || []).filter(
      (id) => String(id) !== String(wedding._id)
    );
    if (host.allowedWeddingIds.length === 0) {
      host.isActive = false;
    }
    await host.save();

    // Revoke any active scoped HOST sessions for this wedding immediately
    await getGuestSessionModel().updateMany(
      { weddingId: wedding._id, userId: host._id, role: 'HOST', revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    if (!host.isActive) {
      await revokeWeddingUserFromCoreMembership(wedding.agencyId, host).catch(() => null);
    } else {
      await syncWeddingUserToCoreMembership(host).catch(() => null);
    }

    return res.json({ deleted: true, hostId: String(host._id) });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/invite-media/publish', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    if (req.body.storageKey || req.body.url) {
      if (req.body.storageKey) {
        assertValidWeddingStorageKey(req.body.storageKey, {
          agencyId: String(wedding.agencyId),
          weddingId: String(wedding._id),
        });
      }
      wedding.customInviteMedia = {
        url: req.body.url,
        storageKey: req.body.storageKey,
        mediaType: req.body.mediaType || 'image',
        status: 'published',
        uploadedByRole: 'planner',
        updatedAt: new Date(),
      };
    } else if (wedding.customInviteMedia?.status === 'host_draft') {
      wedding.customInviteMedia.status = 'published';
      wedding.customInviteMedia.updatedAt = new Date();
    }
    await wedding.save();
    if (req.body.storageKey) {
      await markPendingUploadsAttached([req.body.storageKey]);
    }
    return res.json({ customInviteMedia: wedding.customInviteMedia });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/retention', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const idDays =
      req.body.idRetentionDays !== undefined
        ? Number(req.body.idRetentionDays)
        : req.body.retentionDays !== undefined
        ? Number(req.body.retentionDays)
        : undefined;
    const galleryDays =
      req.body.galleryRetentionDays !== undefined
        ? Number(req.body.galleryRetentionDays)
        : undefined;

    const updated = await updateWeddingRetentionPolicy({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      idRetentionDays: idDays,
      galleryRetentionDays: galleryDays,
      officialAlbumUrl: req.body.officialAlbumUrl,
      officialAlbumLabel: req.body.officialAlbumLabel,
      actorUserId: req.weddingUser!.userId,
      actorName: req.weddingUser!.name,
    });
    await cacheDel(`wed:slug:${updated.subdomainSlug}`);
    return res.json({
      idRetentionDays: updated.idRetentionDays,
      galleryRetentionDays: updated.galleryRetentionDays,
      officialAlbumUrl: updated.officialAlbumUrl || null,
      officialAlbumLabel: updated.officialAlbumLabel || null,
      retentionState: updated.retentionState,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/ceremonies/override', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const result = await applyPlannerCeremonyOverride({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      ceremonyId: req.body.ceremonyId,
      action: req.body.action,
      delayMinutes: req.body.delayMinutes,
      cascade: req.body.cascade,
      shiftLaterCeremonies: req.body.shiftLaterCeremonies,
      reason: req.body.reason,
      contingencyPlanId: req.body.contingencyPlanId,
      customVenueName: req.body.customVenueName,
      customVenueMapUrl: req.body.customVenueMapUrl,
      customReason: req.body.customReason,
      customNote: req.body.customNote,
      notifyAttendingGuests: Boolean(req.body.notifyAttendingGuests),
      includePendingForVenueAlert: Boolean(req.body.includePendingForVenueAlert),
      customWhatsappMessage: req.body.customWhatsappMessage,
      actorRole: 'planner',
      actorUserId: req.weddingUser!.userId,
      actorName: req.weddingUser!.name,
    });
    return res.json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.get('/weddings/:weddingId/reminders/log', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const summary = await getWeddingReminderSummary(String(wedding._id));
    return res.json({ isDemo: wedding.isDemo, ...summary });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/reminders/sync', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await syncWeddingAutomatedReminders({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
    });
    const summary = await getWeddingReminderSummary(String(wedding._id));
    return res.json({ ...out, ...summary });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/reminders/dispatch-now', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const syncOut = await syncWeddingAutomatedReminders({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
    });
    const dispatchOut = await dispatchDueWeddingMessageJobs(
      Number(req.body?.limit || 50),
      String(wedding._id)
    );
    const summary = await getWeddingReminderSummary(String(wedding._id));
    return res.json({ ...syncOut, ...dispatchOut, ...summary });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/ceremonies', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const preset = await getThemePresetModel()
      .findOne({ presetKey: wedding.themePresetKey })
      .lean();
    const existingCount = await getCeremonyModel().countDocuments({ weddingId: wedding._id });
    const phaseKey = req.body?.phaseKey || 'custom';
    const skin =
      (preset?.ceremonySkins as any)?.[phaseKey] ||
      wedding.baseThemeTokens;

    const start = req.body?.startTime ? new Date(req.body.startTime) : new Date(wedding.startDate);
    const end = req.body?.endTime
      ? new Date(req.body.endTime)
      : new Date(start.getTime() + 4 * 3600 * 1000);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return res.status(400).json({ error: 'Valid ceremony start and end times are required.' });
    }
    if (end.getTime() <= start.getTime()) {
      return res.status(400).json({ error: 'Ceremony end time must be after start time.' });
    }

    const customPrepLead =
      req.body?.customPrepLeadMinutes !== undefined &&
      req.body?.customPrepLeadMinutes !== null &&
      req.body?.customPrepLeadMinutes !== '' &&
      Number.isFinite(Number(req.body.customPrepLeadMinutes))
        ? Math.max(15, Math.min(360, Number(req.body.customPrepLeadMinutes)))
        : undefined;

    const ceremony = await getCeremonyModel().create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      title: String(req.body?.title || 'Celebration Ceremony').trim(),
      phaseKey,
      sortOrder: Number(req.body?.sortOrder || existingCount + 1),
      startTime: start,
      endTime: end,
      preEventLeadMinutes: Number(req.body?.preEventLeadMinutes || customPrepLead || 120),
      ...(customPrepLead !== undefined ? { customPrepLeadMinutes: customPrepLead } : {}),
      strictStartTime: Boolean(req.body?.strictStartTime),
      delayMinutes: 0,
      state: 'scheduled',
      servesFood: req.body?.servesFood !== undefined ? Boolean(req.body.servesFood) : true,
      servesBar:
        req.body?.servesBar !== undefined
          ? Boolean(req.body.servesBar) && !Boolean(req.body?.rsvpOverrides?.barDisabled)
          : false,
      isPrivate: Boolean(req.body?.isPrivate),
      isSolemnRitual: Boolean(req.body?.isSolemnRitual),
      venueName: String(req.body?.venueName || `${wedding.venueCity} Main Lawn`).trim(),
      venueMode: req.body?.venueMode === 'external_map' ? 'external_map' : 'in_property',
      wayfindingNote: req.body?.wayfindingNote ? String(req.body.wayfindingNote).trim().slice(0, 260) : undefined,
      backupVenueName: req.body?.backupVenueName ? String(req.body.backupVenueName).trim() : undefined,
      venueMapUrl: req.body?.venueMapUrl ? String(req.body.venueMapUrl).trim() : undefined,
      dressCode: String(req.body?.dressCode || 'Festive Traditional').trim(),
      dressColorSwatches: Array.isArray(req.body?.dressColorSwatches)
        ? normalizeDressColorSwatches(req.body.dressColorSwatches)
        : getDefaultPhaseDressSwatches(phaseKey),
      programNotes: req.body?.programNotes ? String(req.body.programNotes).trim() : undefined,
      poeticSubtitle: req.body?.poeticSubtitle
        ? String(req.body.poeticSubtitle).trim().slice(0, 220)
        : undefined,
      fullAddress: req.body?.fullAddress
        ? String(req.body.fullAddress).trim().slice(0, 360)
        : undefined,
      subRituals: Array.isArray(req.body?.subRituals)
        ? req.body.subRituals
            .slice(0, 8)
            .map((r: any) => ({
              label: String(r?.label || '').trim().slice(0, 80),
              time: String(r?.time || '').trim().slice(0, 40),
            }))
            .filter((r: any) => r.label && r.time)
        : [],
      ...(req.body?.hostContact &&
      (req.body.hostContact.name || req.body.hostContact.phone)
        ? {
            hostContact: {
              name: String(req.body.hostContact.name || '').trim().slice(0, 80),
              phone: String(req.body.hostContact.phone || '').trim().slice(0, 40),
            },
          }
        : {}),
      mediaKeys: Array.isArray(req.body?.mediaKeys)
        ? req.body.mediaKeys
            .slice(0, 3)
            .map((k: any) =>
              k
                ? assertValidWeddingStorageKey(String(k).trim(), {
                    agencyId: String(wedding.agencyId),
                    weddingId: String(wedding._id),
                  })
                : ''
            )
            .filter(Boolean)
        : [],
      ...(req.body?.layoutStyle === 'arch' || req.body?.layoutStyle === 'silk_scroll'
        ? { layoutStyle: req.body.layoutStyle }
        : {}),
      ...(req.body?.rsvpOverrides || req.body?.servesBar !== undefined
        ? {
            rsvpOverrides: {
              ...(req.body?.rsvpOverrides || {}),
              barDisabled:
                req.body?.rsvpOverrides?.barDisabled !== undefined
                  ? Boolean(req.body.rsvpOverrides.barDisabled)
                  : !Boolean(req.body.servesBar),
            },
          }
        : {}),
      ...(Array.isArray(req.body?.contingencies)
        ? {
            contingencies: req.body.contingencies
              .filter((p: any) => p && String(p.label || '').trim())
              .map((p: any, idx: number) => ({
                planId: String(p.planId || `plan_${idx + 1}`).trim(),
                label: String(p.label).trim(),
                category: ([
                  'weather',
                  'heat',
                  'curfew',
                  'timing',
                  'overflow',
                  'comfort',
                  'custom',
                ].includes(p.category)
                  ? p.category
                  : 'custom') as any,
                venueName: p.venueName ? String(p.venueName).trim() : undefined,
                venueMapUrl: p.venueMapUrl ? String(p.venueMapUrl).trim() : undefined,
                delayMinutes: Number(p.delayMinutes || 0),
                guestNoticeTemplate: p.guestNoticeTemplate
                  ? String(p.guestNoticeTemplate).trim()
                  : undefined,
              })),
          }
        : {}),
      themeTokens: skin,
    });
    if (Array.isArray((ceremony as any).mediaKeys) && (ceremony as any).mediaKeys.length > 0) {
      await markPendingUploadsAttached((ceremony as any).mediaKeys).catch(() => {});
    }

    if (Array.isArray(req.body?.invitedHouseholdIds)) {
      const targetIds = new Set(req.body.invitedHouseholdIds.map(String));
      const hhList = await getHouseholdModel().find({ weddingId: wedding._id });
      for (const hh of hhList) {
        if (!targetIds.has(String(hh._id))) continue;
        let changed = false;
        for (const member of hh.members) {
          const hasCid = member.invitedCeremonyIds.some((id) => String(id) === String(ceremony._id));
          if (!hasCid) {
            member.invitedCeremonyIds.push(ceremony._id as Types.ObjectId);
            member.ceremonyRsvps.push({ ceremonyId: ceremony._id as Types.ObjectId, status: 'pending' });
            changed = true;
          }
        }
        if (changed) {
          await recomputeHouseholdRsvpStatusFromMembers(hh);
          await hh.save();
        }
      }
    }

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'ceremony.status_changed',
      audience: 'all',
      data: { ceremonyId: String(ceremony._id), action: 'created' },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Planner',
        summary: `Added ceremony "${ceremony.title}"`,
        entityType: 'ceremony',
        entityId: String(ceremony._id),
        hostVisible: true,
      },
    });

    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => {});

    return res.status(201).json({ ceremony });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/ceremonies/:ceremonyId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ceremony = await getCeremonyModel().findOne({
      _id: req.params.ceremonyId,
      weddingId: wedding._id,
    });
    if (!ceremony) return res.status(404).json({ error: 'Ceremony not found.' });

    if (req.body?.title !== undefined) ceremony.title = String(req.body.title).trim();
    if (req.body?.phaseKey !== undefined && req.body.phaseKey !== ceremony.phaseKey) {
      ceremony.phaseKey = req.body.phaseKey;
      const preset = await getThemePresetModel()
        .findOne({ presetKey: wedding.themePresetKey })
        .lean();
      const skinMap = (preset?.ceremonySkins || {}) as Record<string, any>;
      const matchedSkin =
        skinMap[String(req.body.phaseKey)] ||
        skinMap.pre_wedding ||
        wedding.baseThemeTokens;
      if (matchedSkin && matchedSkin.primary) {
        ceremony.themeTokens = {
          background: matchedSkin.background || wedding.baseThemeTokens.background,
          surface: matchedSkin.surface || wedding.baseThemeTokens.surface,
          primary: matchedSkin.primary || wedding.baseThemeTokens.primary,
          accent: matchedSkin.accent || wedding.baseThemeTokens.accent,
          ink: matchedSkin.ink || wedding.baseThemeTokens.ink,
          mutedInk: matchedSkin.mutedInk || wedding.baseThemeTokens.mutedInk,
          motifAsset: matchedSkin.motifAsset || wedding.baseThemeTokens.motifAsset,
          headerBanner: matchedSkin.headerBanner,
        };
      }
    }
    if (req.body?.themeTokens && typeof req.body.themeTokens === 'object') {
      const t = req.body.themeTokens as Record<string, any>;
      const existing = (ceremony.themeTokens || wedding.baseThemeTokens || {}) as Record<string, any>;
      ceremony.themeTokens = {
        background: typeof t.background === 'string' && t.background.trim() ? t.background.trim() : existing.background,
        surface: typeof t.surface === 'string' && t.surface.trim() ? t.surface.trim() : existing.surface,
        primary: typeof t.primary === 'string' && t.primary.trim() ? t.primary.trim() : existing.primary,
        accent: typeof t.accent === 'string' && t.accent.trim() ? t.accent.trim() : existing.accent,
        ink: typeof t.ink === 'string' && t.ink.trim() ? t.ink.trim() : existing.ink,
        mutedInk: typeof t.mutedInk === 'string' && t.mutedInk.trim() ? t.mutedInk.trim() : existing.mutedInk,
        motifAsset: typeof t.motifAsset === 'string' && t.motifAsset.trim() ? t.motifAsset.trim() : existing.motifAsset,
        ...(typeof t.headerBanner === 'string' ? { headerBanner: t.headerBanner.trim() || undefined } : existing.headerBanner ? { headerBanner: existing.headerBanner } : {}),
      };
      ceremony.markModified('themeTokens');
    }
    if (req.body?.startTime || req.body?.endTime) {
      const nextStart = req.body?.startTime ? new Date(req.body.startTime) : new Date(ceremony.startTime);
      const nextEnd = req.body?.endTime ? new Date(req.body.endTime) : new Date(ceremony.endTime);
      if (Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime())) {
        return res.status(400).json({ error: 'Valid ceremony start and end times are required.' });
      }
      if (nextEnd.getTime() <= nextStart.getTime()) {
        return res.status(400).json({ error: 'Ceremony end time must be after start time.' });
      }
      ceremony.startTime = nextStart;
      ceremony.endTime = nextEnd;
    }
    if (req.body?.venueName !== undefined) ceremony.venueName = String(req.body.venueName).trim();
    if (req.body?.venueMode === 'in_property' || req.body?.venueMode === 'external_map') {
      ceremony.venueMode = req.body.venueMode;
    }
    if (req.body?.wayfindingNote !== undefined) {
      ceremony.wayfindingNote = String(req.body.wayfindingNote || '').trim().slice(0, 260) || undefined;
    }
    if (req.body?.backupVenueName !== undefined) {
      const cleanBackup = String(req.body.backupVenueName || '').trim();
      ceremony.backupVenueName = cleanBackup || undefined;
      if (!cleanBackup && ceremony.usingBackupVenue) {
        ceremony.usingBackupVenue = false;
        ceremony.activeContingencyId = undefined;
      }
    }
    if (req.body?.venueMapUrl !== undefined) {
      ceremony.venueMapUrl = String(req.body.venueMapUrl || '').trim() || undefined;
    }
    if (req.body?.dressCode !== undefined) ceremony.dressCode = String(req.body.dressCode || '').trim();
    if (Array.isArray(req.body?.dressColorSwatches)) {
      ceremony.dressColorSwatches = normalizeDressColorSwatches(req.body.dressColorSwatches);
    }
    if (req.body?.programNotes !== undefined) {
      ceremony.programNotes = String(req.body.programNotes || '').trim() || undefined;
    }
    if (req.body?.poeticSubtitle !== undefined) {
      ceremony.poeticSubtitle = String(req.body.poeticSubtitle || '').trim().slice(0, 220) || undefined;
    }
    if (req.body?.fullAddress !== undefined) {
      ceremony.fullAddress = String(req.body.fullAddress || '').trim().slice(0, 360) || undefined;
    }
    if (Array.isArray(req.body?.subRituals)) {
      ceremony.subRituals = req.body.subRituals
        .slice(0, 8)
        .map((r: any) => ({
          label: String(r?.label || '').trim().slice(0, 80),
          time: String(r?.time || '').trim().slice(0, 40),
        }))
        .filter((r: any) => r.label && r.time);
    }
    if (req.body?.hostContact !== undefined) {
      if (req.body.hostContact && (req.body.hostContact.name || req.body.hostContact.phone)) {
        ceremony.hostContact = {
          name: String(req.body.hostContact.name || '').trim().slice(0, 80),
          phone: String(req.body.hostContact.phone || '').trim().slice(0, 40),
        };
      } else {
        ceremony.hostContact = undefined;
      }
    }
    if (Array.isArray(req.body?.mediaKeys)) {
      const validatedKeys = req.body.mediaKeys
        .slice(0, 3)
        .map((k: any) =>
          k
            ? assertValidWeddingStorageKey(String(k).trim(), {
                agencyId: String(wedding.agencyId),
                weddingId: String(wedding._id),
              })
            : ''
        )
        .filter(Boolean);
      ceremony.mediaKeys = validatedKeys;
      if (validatedKeys.length > 0) {
        await markPendingUploadsAttached(validatedKeys).catch(() => {});
      }
    }
    if (req.body?.layoutStyle === 'arch' || req.body?.layoutStyle === 'silk_scroll') {
      ceremony.layoutStyle = req.body.layoutStyle;
    } else if (req.body?.layoutStyle === '' || req.body?.layoutStyle === null) {
      ceremony.layoutStyle = undefined;
    }
    if (req.body?.isPrivate !== undefined) ceremony.isPrivate = Boolean(req.body.isPrivate);
    if (req.body?.isSolemnRitual !== undefined)
      ceremony.isSolemnRitual = Boolean(req.body.isSolemnRitual);
    if (req.body?.strictStartTime !== undefined) {
      ceremony.strictStartTime = Boolean(req.body.strictStartTime);
    }
    if (req.body?.customPrepLeadMinutes !== undefined) {
      if (
        req.body.customPrepLeadMinutes === null ||
        req.body.customPrepLeadMinutes === '' ||
        !Number.isFinite(Number(req.body.customPrepLeadMinutes))
      ) {
        ceremony.customPrepLeadMinutes = undefined;
      } else {
        ceremony.customPrepLeadMinutes = Math.max(
          15,
          Math.min(360, Number(req.body.customPrepLeadMinutes))
        );
      }
    }
    if (req.body?.servesFood !== undefined) {
      ceremony.servesFood = Boolean(req.body.servesFood);
    }
    if (req.body?.servesBar !== undefined) {
      ceremony.servesBar = Boolean(req.body.servesBar);
    }
    if (req.body?.rsvpOverrides !== undefined) {
      const explicitBarDisabled =
        req.body.rsvpOverrides?.barDisabled !== undefined
          ? Boolean(req.body.rsvpOverrides.barDisabled)
          : req.body?.servesBar !== undefined
            ? !Boolean(req.body.servesBar)
            : Boolean(ceremony.rsvpOverrides?.barDisabled);
      if (explicitBarDisabled) {
        ceremony.servesBar = false;
      } else if (req.body?.servesBar === undefined && ceremony.servesBar === undefined) {
        ceremony.servesBar = true;
      }
      ceremony.rsvpOverrides = {
        skipRsvp: Boolean(req.body.rsvpOverrides?.skipRsvp),
        pureVegOnly: Boolean(req.body.rsvpOverrides?.pureVegOnly),
        barDisabled: explicitBarDisabled,
        customMealLabel: req.body.rsvpOverrides?.customMealLabel
          ? String(req.body.rsvpOverrides.customMealLabel).trim()
          : undefined,
      };
    } else if (req.body?.servesBar !== undefined) {
      ceremony.rsvpOverrides = {
        skipRsvp: Boolean(ceremony.rsvpOverrides?.skipRsvp),
        pureVegOnly: Boolean(ceremony.rsvpOverrides?.pureVegOnly),
        barDisabled: !Boolean(req.body.servesBar),
        ...(ceremony.rsvpOverrides?.customMealLabel
          ? { customMealLabel: ceremony.rsvpOverrides.customMealLabel }
          : {}),
      };
    }
    if (Array.isArray(req.body?.contingencies)) {
      const cleanedContingencies = req.body.contingencies
        .filter((p: any) => p && String(p.label || '').trim())
        .map((p: any, idx: number) => ({
          planId: String(p.planId || `plan_${idx + 1}`).trim(),
          label: String(p.label).trim(),
          category: (['weather', 'heat', 'curfew', 'timing', 'overflow', 'comfort', 'custom'].includes(
            p.category
          )
            ? p.category
            : 'custom') as any,
          venueName: p.venueName ? String(p.venueName).trim() : undefined,
          venueMapUrl: p.venueMapUrl ? String(p.venueMapUrl).trim() : undefined,
          delayMinutes: Number(p.delayMinutes || 0),
          guestNoticeTemplate: p.guestNoticeTemplate
            ? String(p.guestNoticeTemplate).trim()
            : undefined,
        }));
      ceremony.contingencies = cleanedContingencies;
      if (cleanedContingencies.length > 0 && cleanedContingencies[0].venueName && !ceremony.backupVenueName) {
        ceremony.backupVenueName = cleanedContingencies[0].venueName;
      }
      ceremony.icsSequence = (ceremony.icsSequence || 0) + 1;
    }

    await ceremony.save();

    if (
      req.body?.strictStartTime !== undefined ||
      req.body?.customPrepLeadMinutes !== undefined ||
      req.body?.startTime !== undefined ||
      req.body?.endTime !== undefined
    ) {
      await syncWeddingAutomatedReminders({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
      }).catch(() => null);
    }

    // Optional Gate 1 Tier/Household Ceremony Invitation Assignment sync
    if (Array.isArray(req.body?.invitedHouseholdIds)) {
      const targetIds = new Set(req.body.invitedHouseholdIds.map(String));
      const hhList = await getHouseholdModel().find({ weddingId: wedding._id });
      for (const hh of hhList) {
        let changed = false;
        const shouldBeInvited = targetIds.has(String(hh._id));
        for (const member of hh.members) {
          const hasCid = member.invitedCeremonyIds.some((id) => String(id) === String(ceremony._id));
          if (shouldBeInvited && !hasCid) {
            member.invitedCeremonyIds.push(ceremony._id as Types.ObjectId);
            member.ceremonyRsvps.push({ ceremonyId: ceremony._id as Types.ObjectId, status: 'pending' });
            changed = true;
          } else if (!shouldBeInvited && hasCid) {
            member.invitedCeremonyIds = member.invitedCeremonyIds.filter(
              (id) => String(id) !== String(ceremony._id)
            );
            member.ceremonyRsvps = member.ceremonyRsvps.filter(
              (r) => String(r.ceremonyId) !== String(ceremony._id)
            );
            changed = true;
          }
        }
        if (changed) {
          await recomputeHouseholdRsvpStatusFromMembers(hh);
          await hh.save();
        }
      }
    }

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'ceremony.status_changed',
      audience: 'all',
      data: { ceremonyId: String(ceremony._id), action: 'updated' },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Planner',
        summary: `Updated ceremony "${ceremony.title}"`,
        entityType: 'ceremony',
        entityId: String(ceremony._id),
        hostVisible: true,
      },
    });

    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => {});

    return res.json({ ceremony });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/ceremonies/:ceremonyId/delete-impact', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ceremony = await getCeremonyModel()
      .findOne({ _id: req.params.ceremonyId, weddingId: wedding._id })
      .select('_id title')
      .lean();
    if (!ceremony) return res.status(404).json({ error: 'Ceremony not found.' });
    const cidObj = ceremony._id as Types.ObjectId;
    const [households, photoCount, queuedJobsCount] = await Promise.all([
      getHouseholdModel()
        .find({ weddingId: wedding._id, 'members.ceremonyRsvps.ceremonyId': cidObj })
        .select('members.ceremonyRsvps')
        .lean(),
      getMediaPostModel().countDocuments({ weddingId: wedding._id, ceremonyId: cidObj }),
      getMessageJobModel().countDocuments({ weddingId: wedding._id, ceremonyId: cidObj, status: 'queued' }),
    ]);
    let confirmedGuestCount = 0;
    for (const h of households) {
      for (const m of h.members || []) {
        if ((m.ceremonyRsvps || []).some((r: any) => String(r.ceremonyId) === String(cidObj) && r.status === 'attending')) {
          confirmedGuestCount += 1;
        }
      }
    }
    return res.json({
      ceremonyId: String(cidObj),
      title: ceremony.title,
      confirmedGuestCount,
      photoCount,
      queuedJobsCount,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/ceremonies/:ceremonyId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ceremony = await getCeremonyModel().findOneAndDelete({
      _id: req.params.ceremonyId,
      weddingId: wedding._id,
    });
    if (!ceremony) return res.status(404).json({ error: 'Ceremony not found.' });

    const cidObj = ceremony._id as Types.ObjectId;
    await Promise.all([
      getHouseholdModel().updateMany(
        { weddingId: wedding._id },
        {
          $pull: {
            'members.$[].invitedCeremonyIds': cidObj,
            'members.$[].ceremonyRsvps': { ceremonyId: cidObj },
          },
        }
      ),
      getMessageJobModel().updateMany(
        {
          weddingId: wedding._id,
          ceremonyId: cidObj,
          status: 'queued',
        },
        { $set: { status: 'cancelled', lastError: 'CEREMONY_DELETED' } }
      ),
      getMediaPostModel().updateMany(
        { weddingId: wedding._id, ceremonyId: cidObj },
        { $unset: { ceremonyId: '' } }
      ),
      getWeddingGameModel().updateMany(
        { weddingId: wedding._id, ceremonyId: cidObj },
        { $unset: { ceremonyId: '' } }
      ),
      getGuestGroupModel().updateMany(
        { weddingId: wedding._id },
        { $pull: { 'filterCriteria.ceremonyIds': cidObj } }
      ),
      getCrewPassModel().updateMany(
        { weddingId: wedding._id },
        { $pull: { assignedCeremonyIds: cidObj } }
      ),
    ]);
    let weddingDirty = false;
    const currentGroups = readWeddingFunctionGroups(wedding);
    if (currentGroups.length > 0) {
      wedding.functionGroups = currentGroups.map((t) => ({
        ...t,
        ceremonyIds: (t.ceremonyIds || [])
          .filter((id) => String(id) !== String(cidObj))
          .map((id) => new Types.ObjectId(String(id))),
      }));
      wedding.inviteTiers = undefined;
      wedding.markModified('functionGroups');
      weddingDirty = true;
    }
    if (wedding.activeCeremonyId && String(wedding.activeCeremonyId) === String(cidObj)) {
      wedding.activeCeremonyId = null;
      weddingDirty = true;
    }
    if (wedding.liveOverride?.pinnedCeremonyId && String(wedding.liveOverride.pinnedCeremonyId) === String(cidObj)) {
      wedding.liveOverride.pinnedCeremonyId = null;
      wedding.liveOverride.mode = 'auto';
      weddingDirty = true;
    }
    if (weddingDirty) {
      await wedding.save();
    }

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'ceremony.status_changed',
      audience: 'all',
      data: { ceremonyId: String(cidObj), action: 'deleted' },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Planner',
        summary: `Deleted ceremony "${ceremony.title}"`,
        entityType: 'ceremony',
        entityId: String(cidObj),
        hostVisible: true,
      },
    });

    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => {});

    return res.json({ deleted: true, ceremonyId: String(cidObj) });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/households/import/sample', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
    const file = await generateHouseholdSampleSheet(format);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    return res.send(file.buffer);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post(
  '/weddings/:weddingId/households/import/stage',
  upload.single('file'),
  async (req: Request, res: Response) => {
    try {
      await loadPlannerScopedWedding(req);
      if (!req.file) return res.status(400).json({ error: 'Spreadsheet file required.' });
      const staged = await stageHouseholdSpreadsheetImport({
        agencyId: req.weddingUser!.agencyId,
        weddingId: String(req.params.weddingId),
        fileBuffer: req.file.buffer,
        fileName: req.file.originalname,
      });
      return res.json(staged);
    } catch (err: any) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  }
);

router.post('/weddings/:weddingId/households/import/commit', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const result = await commitStagedHouseholds({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      rows: req.body.rows || [],
    });
    return res.status(201).json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/households/:householdId/invite-code/reset', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: req.params.householdId, weddingId: req.params.weddingId });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });
    let nextCode = generateFamilyInviteCode(hh.householdName);
    for (let i = 0; i < 10; i++) {
      const exists = await Household.findOne({ weddingId: req.params.weddingId, familyInviteCode: nextCode }).select('_id').lean();
      if (!exists) break;
      nextCode = generateFamilyInviteCode(hh.householdName);
    }
    hh.familyInviteCode = nextCode;
    await hh.save();
    return res.json({ householdId: String(hh._id), familyInviteCode: hh.familyInviteCode });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/households/:householdId/invite-code/cap', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const requestedCap = Math.max(
      1,
      Math.min(30, Math.floor(Number(req.body?.invitedSeatCap ?? req.body?.maxMembersCap ?? 6)))
    );
    const hh = await getHouseholdModel().findOne({
      _id: req.params.householdId,
      weddingId: req.params.weddingId,
    });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });
    hh.invitedSeatCap = requestedCap;
    hh.maxMembersCap = requestedCap;
    await hh.save();
    return res.json({
      householdId: String(hh._id),
      invitedSeatCap: hh.invitedSeatCap,
      maxMembersCap: hh.maxMembersCap,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Smart Suggestion Presets Catalog (`GET /api/wedding/planner/rsvp-suggestions`).
 */
router.get('/rsvp-suggestions', (_req: Request, res: Response) => {
  return res.json({
    presets: Object.values(RSVP_SUGGESTION_PRESETS),
    contingencyPresets: CONTINGENCY_SUGGESTION_PRESETS,
  });
});

/**
 * Updates Invite Tiers, Culture-Aware Dietary/Beverage/Question Config (`rsvpConfig`),
 * and Virtual Moments Viewer Sharing toggle on a Wedding (`PATCH /weddings/:weddingId/invite-config`).
 */
router.patch('/weddings/:weddingId/invite-config', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ceremonies = await getCeremonyModel().find({ weddingId: wedding._id }).lean();
    let didConfigureFunctionGroups = Boolean((wedding as any).rsvpConfig?.functionGroupsConfigured);
    let touchedHouseholdCascade = false;

    const rawFunctionGroups = Array.isArray(req.body?.functionGroups)
      ? req.body.functionGroups
      : Array.isArray(req.body?.inviteTiers)
      ? req.body.inviteTiers
      : null;

    if (rawFunctionGroups !== null) {
      const prevGroups = readWeddingFunctionGroups(wedding);
      const validCeremonySet = new Set(ceremonies.map((c) => String(c._id)));
      const seenGroupIds = new Set<string>();
      const nextGroups = rawFunctionGroups
        .map((t: any, idx: number) => {
          const groupId = String(t?.groupId || t?.tierId || `fg_${idx + 1}`).trim();
          if (!groupId || seenGroupIds.has(groupId)) return null;
          seenGroupIds.add(groupId);
          const scope = ['individual', 'couple', 'sahparivar', 'named_only'].includes(t?.defaultInviteScope)
            ? t.defaultInviteScope
            : 'sahparivar';
          const cap =
            scope === 'individual'
              ? 1
              : scope === 'couple'
              ? 2
              : Math.max(1, Math.min(30, Number(t?.defaultSeatCap || 4)));
          const dedupedCerIds: string[] = Array.from(
            new Set(
              (Array.isArray(t?.ceremonyIds) ? t.ceremonyIds : [])
                .map((cid: any) => String(cid || '').trim())
                .filter((cid: string) => validCeremonySet.has(cid))
            )
          );
          return {
            groupId,
            label: String(t?.label || `Function Group ${idx + 1}`).trim(),
            description: t?.description ? String(t.description).trim() : '',
            ceremonyIds: dedupedCerIds.map((cid: string) => new Types.ObjectId(cid)),
            defaultInviteScope: scope,
            defaultSeatCap: cap,
            questionVisibility: {
              showStayNeeded: t?.questionVisibility?.showStayNeeded !== false,
              showTravelArrival: t?.questionVisibility?.showTravelArrival !== false,
              showAccessibility: t?.questionVisibility?.showAccessibility !== false,
            },
            sortOrder: Number(t?.sortOrder ?? idx + 1),
          };
        })
        .filter((x: any): x is NonNullable<typeof x> => x !== null);

      wedding.functionGroups = nextGroups as any;
      wedding.inviteTiers = undefined;
      wedding.markModified('functionGroups');
      didConfigureFunctionGroups = true;

      const prevById = new Map(prevGroups.map((g) => [g.groupId, g]));
      const nextById = new Map(nextGroups.map((g: any) => [String(g.groupId), g]));

      // Cascade 1: When a Function Group's ceremonyIds change, sync linked households atomically
      for (const ng of nextGroups) {
        const pg = prevById.get(ng.groupId);
        if (!pg) continue;
        const prevSorted = [...pg.ceremonyIds].sort().join(',');
        const nextSorted = ng.ceremonyIds.map((cid: Types.ObjectId) => String(cid)).sort().join(',');
        if (prevSorted !== nextSorted) {
          const linkedHouseholds = await getHouseholdModel().find({
            agencyId: wedding.agencyId,
            weddingId: wedding._id,
            $or: [
              { functionGroupId: ng.groupId },
              { functionGroupId: { $in: [null, ''] }, inviteTierId: ng.groupId },
              { functionGroupId: { $exists: false }, inviteTierId: ng.groupId },
            ],
          });
          const nextCerSet = new Set(ng.ceremonyIds.map((cid: Types.ObjectId) => String(cid)));
          for (const hh of linkedHouseholds) {
            for (const m of hh.members) {
              const prevStatusMap = new Map(
                (m.ceremonyRsvps || []).map((r: any) => [String(r.ceremonyId), r.status])
              );
              m.invitedCeremonyIds = [...ng.ceremonyIds];
              m.ceremonyRsvps = ng.ceremonyIds
                .map((cid: Types.ObjectId) => ({
                  ceremonyId: cid,
                  status: (prevStatusMap.get(String(cid)) || 'pending') as any,
                }))
                .filter((r: any) => nextCerSet.has(String(r.ceremonyId)));
            }
            hh.functionGroupId = ng.groupId;
            hh.inviteTierId = undefined;
            await recomputeHouseholdRsvpStatusFromMembers(hh);
            await hh.save();
            touchedHouseholdCascade = true;
          }
        }
      }

      // Cascade 2: When Function Groups are deleted, unassign households cleanly (keeping ceremonies),
      // prune orphaned hero overrides, and clear stale Smart Group / Automation filter references.
      const deletedGroupIds = prevGroups
        .map((g) => g.groupId)
        .filter((gid) => !nextById.has(gid));
      if (deletedGroupIds.length > 0) {
        const deletedSet = new Set(deletedGroupIds);
        await Promise.all([
          getHouseholdModel().updateMany(
            {
              agencyId: wedding.agencyId,
              weddingId: wedding._id,
              $or: [
                { functionGroupId: { $in: deletedGroupIds } },
                { inviteTierId: { $in: deletedGroupIds } },
              ],
            },
            { $unset: { functionGroupId: '', inviteTierId: '' } }
          ),
          getGuestGroupModel().updateMany(
            {
              weddingId: wedding._id,
              $or: [
                { 'filterCriteria.functionGroupId': { $in: deletedGroupIds } },
                { 'filterCriteria.inviteTierId': { $in: deletedGroupIds } },
              ],
            },
            { $unset: { 'filterCriteria.functionGroupId': '', 'filterCriteria.inviteTierId': '' } }
          ),
          getWeddingAutomationRuleModel().updateMany(
            { weddingId: wedding._id, 'audienceFilter.functionGroupId': { $in: deletedGroupIds } },
            { $set: { 'audienceFilter.functionGroupId': '' } }
          ),
        ]);
        if (Array.isArray(wedding.inviteHeroOverrides) && wedding.inviteHeroOverrides.length > 0) {
          const keptOverrides = wedding.inviteHeroOverrides.filter(
            (ov: any) => !(isFunctionGroupHeroOverride(ov) && deletedSet.has(String(ov?.targetId || '')))
          );
          if (keptOverrides.length !== wedding.inviteHeroOverrides.length) {
            wedding.inviteHeroOverrides = keptOverrides as any;
            wedding.markModified('inviteHeroOverrides');
          }
        }
        touchedHouseholdCascade = true;
      }
    }

    if (req.body?.rsvpConfig && typeof req.body.rsvpConfig === 'object') {
      const current = resolveEffectiveRsvpConfigForWedding(wedding);
      const nextCfg = req.body.rsvpConfig;
      const normalizeMenuLabel = (raw: any, fallback: string): string => {
        const trimmed = String(raw || '').trim().slice(0, 64);
        if (!trimmed) return fallback;
        // Preserve explicit casing when author included uppercase; capitalize clean all-lowercase tags
        if (trimmed === trimmed.toLowerCase()) {
          return trimmed.replace(/(^|\s)([a-z])/g, (m) => m.toUpperCase());
        }
        return trimmed;
      };
      const sanitizeUniqueKey = (rawKey: any, cleanLabel: string, fallbackPrefix: string, used: Set<string>, idx: number): string => {
        const base =
          String(rawKey || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_|_$/g, '') ||
          cleanLabel
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_|_$/g, '') ||
          `${fallbackPrefix}_${idx + 1}`;
        let candidate = base;
        let suffix = 2;
        while (used.has(candidate)) {
          candidate = `${base}_${suffix++}`;
        }
        used.add(candidate);
        return candidate;
      };

      let cleanDietaryOptions = current.dietaryOptions;
      if (Array.isArray(nextCfg.dietaryOptions)) {
        const usedDietKeys = new Set<string>();
        cleanDietaryOptions = nextCfg.dietaryOptions
          .slice(0, 24)
          .map((d: any, idx: number) => {
            const label = normalizeMenuLabel(d?.label, '');
            if (!label) return null;
            const key = sanitizeUniqueKey(d?.key, label, 'meal', usedDietKeys, idx);
            const lower = label.toLowerCase();
            const inferredNonVeg =
              d?.isNonVeg !== undefined
                ? Boolean(d.isNonVeg)
                : /\b(non[- ]?veg|halal|chicken|mutton|seafood|fish|meat|poultry|egg)\b/i.test(lower);
            return {
              key,
              label,
              ...(d?.description ? { description: String(d.description).trim().slice(0, 140) } : {}),
              enabled: d?.enabled !== false,
              ...(d?.isChauviharEarlyMeal ? { isChauviharEarlyMeal: true } : {}),
              ...(inferredNonVeg ? { isNonVeg: true } : {}),
              sortOrder: Number.isFinite(Number(d?.sortOrder)) ? Number(d.sortOrder) : idx + 1,
            };
          })
          .filter(Boolean) as any[];
      }

      let cleanBeverageConfig = current.beverageConfig;
      if (nextCfg.beverageConfig && typeof nextCfg.beverageConfig === 'object') {
        const usedDrinkKeys = new Set<string>();
        const cleanDrinkOpts = Array.isArray(nextCfg.beverageConfig.options)
          ? nextCfg.beverageConfig.options
              .slice(0, 24)
              .map((o: any, idx: number) => {
                const label = normalizeMenuLabel(o?.label, '');
                if (!label) return null;
                const key = sanitizeUniqueKey(o?.key, label, 'drink', usedDrinkKeys, idx);
                return {
                  key,
                  label,
                  enabled: o?.enabled !== false,
                };
              })
              .filter(Boolean)
          : [];
        cleanBeverageConfig = {
          enabled: Boolean(nextCfg.beverageConfig.enabled),
          label: normalizeMenuLabel(nextCfg.beverageConfig.label, 'Drinks & Bar Preference'),
          options: cleanDrinkOpts as any[],
        };
      }

      const syncedMealTags = cleanDietaryOptions
        .filter((d) => d && d.enabled !== false)
        .map((d) => String(d.label || '').trim())
        .filter(Boolean);

      const validateHttpUrl = (raw: unknown, fieldLabel: string): string | undefined => {
        if (raw === undefined || raw === null) return undefined;
        const trimmed = String(raw).trim().slice(0, 500);
        if (!trimmed) return '';
        let parsed: URL;
        try {
          parsed = new URL(trimmed);
        } catch {
          const err: any = new Error(`${fieldLabel} must be a valid http:// or https:// URL.`);
          err.status = 400;
          throw err;
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          const err: any = new Error(`${fieldLabel} must start with http:// or https://.`);
          err.status = 400;
          throw err;
        }
        return parsed.toString();
      };

      let parsedDeadline: Date | null = current.rsvpDeadline ?? null;
      if (nextCfg.rsvpDeadline !== undefined) {
        if (nextCfg.rsvpDeadline === null || nextCfg.rsvpDeadline === '') {
          parsedDeadline = null;
        } else {
          const dt = new Date(nextCfg.rsvpDeadline);
          if (Number.isNaN(dt.getTime())) {
            return res.status(400).json({ error: 'Invalid RSVP deadline date.' });
          }
          parsedDeadline = dt;
        }
      }

      const validGiftPolicies = new Set(['none', 'blessings_only', 'no_boxed_gifts', 'registry', 'custom']);
      let nextGiftPolicy = current.giftPolicy || 'none';
      if (nextCfg.giftPolicy !== undefined) {
        const gp = String(nextCfg.giftPolicy || 'none').trim();
        if (!validGiftPolicies.has(gp)) {
          return res.status(400).json({ error: 'Invalid gift policy value.' });
        }
        nextGiftPolicy = gp as any;
      }

      const nextLivestreamUrl =
        nextCfg.livestreamUrl !== undefined
          ? validateHttpUrl(nextCfg.livestreamUrl, 'Livestream URL') ?? ''
          : (current.livestreamUrl || '');
      const nextGiftRegistryUrl =
        nextCfg.giftRegistryUrl !== undefined
          ? validateHttpUrl(nextCfg.giftRegistryUrl, 'Gift Registry URL') ?? ''
          : (current.giftRegistryUrl || '');

      const nextQuestions = Array.isArray(nextCfg.questions)
        ? sanitizeHospQuestionsInput(nextCfg.questions)
        : current.questions;
      const hasQuestionKey = (key: string) =>
        Array.isArray(nextQuestions) && nextQuestions.some((q) => q.key === key);
      const isQuestionKeyEnabled = (key: string) =>
        Array.isArray(nextQuestions) && nextQuestions.some((q) => q.key === key && q.enabled !== false);

      const syncedSongRequest =
        nextCfg.songRequestEnabled !== undefined
          ? Boolean(nextCfg.songRequestEnabled)
          : hasQuestionKey('song_request')
            ? isQuestionKeyEnabled('song_request')
            : Boolean(current.songRequestEnabled);
      const syncedWheelchair =
        nextCfg.wheelchairToggleEnabled !== undefined
          ? Boolean(nextCfg.wheelchairToggleEnabled)
          : hasQuestionKey('wheelchair_assist')
            ? isQuestionKeyEnabled('wheelchair_assist')
            : current.wheelchairToggleEnabled !== false;
      const syncedCrib =
        nextCfg.cribToggleEnabled !== undefined
          ? Boolean(nextCfg.cribToggleEnabled)
          : hasQuestionKey('baby_crib') || hasQuestionKey('high_chair')
            ? isQuestionKeyEnabled('baby_crib') || isQuestionKeyEnabled('high_chair')
            : Boolean(current.cribToggleEnabled);
      const syncedDance =
        nextCfg.allowDanceOptIn !== undefined
          ? Boolean(nextCfg.allowDanceOptIn)
          : hasQuestionKey('sangeet_dance')
            ? isQuestionKeyEnabled('sangeet_dance')
            : Boolean(current.allowDanceOptIn);

      // Explicit allowlist coercion — zero raw unvalidated spread into Mixed `rsvpConfig`.
      wedding.rsvpConfig = {
        presetSource:
          nextCfg.presetSource !== undefined
            ? String(nextCfg.presetSource || '').trim().slice(0, 64) || undefined
            : current.presetSource,
        rsvpDeadline: parsedDeadline,
        lockRsvpAfterDeadline:
          nextCfg.lockRsvpAfterDeadline !== undefined
            ? Boolean(nextCfg.lockRsvpAfterDeadline)
            : Boolean(current.lockRsvpAfterDeadline),
        askMeals:
          nextCfg.askMeals !== undefined ? Boolean(nextCfg.askMeals) : current.askMeals !== false,
        mealQuestionLabel:
          nextCfg.mealQuestionLabel !== undefined
            ? normalizeMenuLabel(nextCfg.mealQuestionLabel, 'Meal & Dietary Preference')
            : current.mealQuestionLabel || 'Meal & Dietary Preference',
        askFoodAllergies: (() => {
          const resolvedNotes = resolveSectionNotes(current);
          if (nextCfg.sectionNotes?.meals?.enabled !== undefined) {
            return Boolean(nextCfg.sectionNotes.meals.enabled);
          }
          if (nextCfg.askFoodAllergies !== undefined) {
            return Boolean(nextCfg.askFoodAllergies);
          }
          return resolvedNotes.meals.enabled;
        })(),
        sectionNotes: (() => {
          const resolvedNotes = resolveSectionNotes(current);
          const incomingNotes =
            nextCfg.sectionNotes && typeof nextCfg.sectionNotes === 'object'
              ? (nextCfg.sectionNotes as Record<string, any>)
              : {};
          for (const key of SECTION_NOTE_KEYS) {
            const patch = incomingNotes[key];
            if (patch && typeof patch === 'object') {
              const prev = resolvedNotes[key];
              resolvedNotes[key] = {
                enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : prev.enabled,
                label:
                  typeof patch.label === 'string' && patch.label.trim()
                    ? patch.label.trim().slice(0, 80)
                    : prev.label,
                placeholder:
                  typeof patch.placeholder === 'string'
                    ? patch.placeholder.trim().slice(0, 160)
                    : prev.placeholder,
                required: patch.required !== undefined ? Boolean(patch.required) : prev.required,
              };
            }
          }
          if (
            nextCfg.sectionNotes?.meals?.enabled === undefined &&
            nextCfg.askFoodAllergies !== undefined
          ) {
            resolvedNotes.meals.enabled = Boolean(nextCfg.askFoodAllergies);
          }
          return resolvedNotes;
        })(),
        plannerCanvasOrder: resolvePlannerCanvasOrder(
          nextCfg.plannerCanvasOrder !== undefined
            ? nextCfg.plannerCanvasOrder
            : current.plannerCanvasOrder
        ),
        guestSectionOrder: resolveGuestSectionOrder(
          nextCfg.guestSectionOrder !== undefined
            ? nextCfg.guestSectionOrder
            : current.guestSectionOrder
        ),
        dietaryOptions: cleanDietaryOptions,
        mealTags: syncedMealTags,
        beverageConfig: cleanBeverageConfig,
        questions: nextQuestions,
        songRequestEnabled: syncedSongRequest,
        wheelchairToggleEnabled: syncedWheelchair,
        cribToggleEnabled: syncedCrib,
        allowDanceOptIn: syncedDance,
        allowMaybeRsvp:
          nextCfg.allowMaybeRsvp !== undefined
            ? Boolean(nextCfg.allowMaybeRsvp)
            : current.allowMaybeRsvp !== false,
        collectDeclineBlessings:
          nextCfg.collectDeclineBlessings !== undefined
            ? Boolean(nextCfg.collectDeclineBlessings)
            : current.collectDeclineBlessings !== false,
        livestreamUrl: nextLivestreamUrl || undefined,
        giftPolicy: nextGiftPolicy,
        giftPolicyNote:
          nextCfg.giftPolicyNote !== undefined
            ? String(nextCfg.giftPolicyNote || '').trim().slice(0, 300)
            : current.giftPolicyNote || '',
        giftRegistryUrl: nextGiftRegistryUrl || undefined,
        requireIdProofForOutstation:
          nextCfg.requireIdProofForOutstation !== undefined
            ? Boolean(nextCfg.requireIdProofForOutstation)
            : Boolean(current.requireIdProofForOutstation),
        functionGroupsConfigured: Boolean(current.functionGroupsConfigured),
        allowMomentsViewerSharing: Boolean(
          nextCfg.allowMomentsViewerSharing ?? current.allowMomentsViewerSharing
        ),
        momentsViewerCapPerHousehold: Math.max(
          1,
          Math.min(50, Number(nextCfg.momentsViewerCapPerHousehold ?? current.momentsViewerCapPerHousehold))
        ),
        allowDeclinedGuestMomentsAccess:
          nextCfg.allowDeclinedGuestMomentsAccess !== undefined
            ? Boolean(nextCfg.allowDeclinedGuestMomentsAccess)
            : current.allowDeclinedGuestMomentsAccess,
        allowPlusOneRequests:
          nextCfg.allowPlusOneRequests !== undefined
            ? Boolean(nextCfg.allowPlusOneRequests)
            : (current.allowPlusOneRequests !== false),
        autoRsvpNudgeEnabled:
          nextCfg.autoRsvpNudgeEnabled !== undefined
            ? Boolean(nextCfg.autoRsvpNudgeEnabled)
            : (current.autoRsvpNudgeEnabled !== false),
        autoRoomRevealGuardEnabled:
          nextCfg.autoRoomRevealGuardEnabled !== undefined
            ? Boolean(nextCfg.autoRoomRevealGuardEnabled)
            : (current.autoRoomRevealGuardEnabled !== false),
        prepReminderEnabled:
          nextCfg.prepReminderEnabled !== undefined
            ? Boolean(nextCfg.prepReminderEnabled)
            : current.prepReminderEnabled,
        prepReminderLeadMinutes:
          nextCfg.prepReminderLeadMinutes !== undefined && Number.isFinite(Number(nextCfg.prepReminderLeadMinutes))
            ? Math.max(15, Math.min(360, Number(nextCfg.prepReminderLeadMinutes)))
            : current.prepReminderLeadMinutes,
        gate3TravelFilterEnabled:
          nextCfg.gate3TravelFilterEnabled !== undefined
            ? Boolean(nextCfg.gate3TravelFilterEnabled)
            : current.gate3TravelFilterEnabled,
        transitBufferMinutes:
          nextCfg.transitBufferMinutes !== undefined && Number.isFinite(Number(nextCfg.transitBufferMinutes))
            ? Math.max(0, Math.min(360, Number(nextCfg.transitBufferMinutes)))
            : current.transitBufferMinutes,
        minAttendanceWindowMinutes:
          nextCfg.minAttendanceWindowMinutes !== undefined && Number.isFinite(Number(nextCfg.minAttendanceWindowMinutes))
            ? Math.max(0, Math.min(180, Number(nextCfg.minAttendanceWindowMinutes)))
            : current.minAttendanceWindowMinutes,
        hotelCheckInHour:
          nextCfg.hotelCheckInHour !== undefined && Number.isFinite(Number(nextCfg.hotelCheckInHour))
            ? Math.max(0, Math.min(23, Math.floor(Number(nextCfg.hotelCheckInHour))))
            : (current.hotelCheckInHour ?? 14),
        hotelCheckInMinute:
          nextCfg.hotelCheckInMinute !== undefined && Number.isFinite(Number(nextCfg.hotelCheckInMinute))
            ? Number(nextCfg.hotelCheckInMinute) >= 30
              ? 30
              : 0
            : (current.hotelCheckInMinute ?? 0),
        hotelCheckOutHour:
          nextCfg.hotelCheckOutHour !== undefined && Number.isFinite(Number(nextCfg.hotelCheckOutHour))
            ? Math.max(0, Math.min(23, Math.floor(Number(nextCfg.hotelCheckOutHour))))
            : (current.hotelCheckOutHour ?? 11),
        hotelCheckOutMinute:
          nextCfg.hotelCheckOutMinute !== undefined && Number.isFinite(Number(nextCfg.hotelCheckOutMinute))
            ? Number(nextCfg.hotelCheckOutMinute) >= 30
              ? 30
              : 0
            : (current.hotelCheckOutMinute ?? 0),
        hotelCheckoutNote:
          nextCfg.hotelCheckoutNote !== undefined
            ? String(nextCfg.hotelCheckoutNote || '').trim().slice(0, 240) || undefined
            : current.hotelCheckoutNote,
        hidePrivateVenuesUntilRsvp:
          nextCfg.hidePrivateVenuesUntilRsvp !== undefined
            ? Boolean(nextCfg.hidePrivateVenuesUntilRsvp)
            : Boolean(current.hidePrivateVenuesUntilRsvp),
        askHotelStay:
          nextCfg.askHotelStay !== undefined
            ? Boolean(nextCfg.askHotelStay)
            : current.askHotelStay !== false,
        askPickupNeed:
          nextCfg.askPickupNeed !== undefined
            ? Boolean(nextCfg.askPickupNeed)
            : current.askPickupNeed !== false,
        allowTicketUploadInRsvp:
          nextCfg.allowTicketUploadInRsvp !== undefined
            ? Boolean(nextCfg.allowTicketUploadInRsvp)
            : current.allowTicketUploadInRsvp !== false,
      };
      wedding.markModified('rsvpConfig');
    }

    if (req.body?.royalHaveliEtiquette && typeof req.body.royalHaveliEtiquette === 'object') {
      const sanitizedEtiquette = sanitizeRoyalHaveliEtiquetteInput(req.body.royalHaveliEtiquette);
      wedding.royalHaveliEtiquette = {
        ...(wedding.royalHaveliEtiquette || {}),
        ...sanitizedEtiquette,
      };
      wedding.markModified('royalHaveliEtiquette');
    }

    if (Array.isArray(req.body?.weddingGuideItems)) {
      const validGuideCats = new Set(['arrival', 'weather', 'attire', 'venue', 'faq']);
      wedding.weddingGuideItems = req.body.weddingGuideItems
        .slice(0, 16)
        .map((item: any, idx: number) => {
          const title = String(item?.title || '').trim().slice(0, 100);
          const summary = String(item?.summary || '').trim().slice(0, 420);
          if (!title || !summary) return null;
          const rawLink = typeof item?.linkUrl === 'string' ? item.linkUrl.trim().slice(0, 400) : '';
          return {
            itemId: String(item?.itemId || `guide_${idx + 1}_${Date.now()}`).trim(),
            category: validGuideCats.has(String(item?.category)) ? String(item.category) : 'faq',
            title,
            summary,
            ...(rawLink && /^https?:\/\//i.test(rawLink) ? { linkUrl: rawLink } : {}),
          };
        })
        .filter(Boolean) as any;
    }

    const structuredDeskCategoryById: Record<string, string> = {
      desk_hotel: 'hotel_desk',
      hd_hotel_desk: 'hotel_desk',
      desk_transport: 'transport',
      hd_transport: 'transport',
      desk_medical: 'medical_wheelchair',
      hd_medical: 'medical_wheelchair',
      desk_concierge: 'planner_desk',
      hd_planner: 'planner_desk',
    };
    const canonicalDeskIdForRaw: Record<string, string> = {
      desk_hotel: 'hd_hotel_desk',
      hd_hotel_desk: 'hd_hotel_desk',
      desk_transport: 'hd_transport',
      hd_transport: 'hd_transport',
      desk_medical: 'hd_medical',
      hd_medical: 'hd_medical',
      desk_concierge: 'hd_planner',
      hd_planner: 'hd_planner',
    };

    let sanitizedContactsFromBody: any[] | null = null;
    if (Array.isArray(req.body?.helpdeskContacts)) {
      const validCats = new Set([
        'medical_wheelchair',
        'hotel_desk',
        'transport',
        'planner_desk',
        'emergency',
      ]);
      sanitizedContactsFromBody = req.body.helpdeskContacts
        .slice(0, 20)
        .map((c: any, idx: number) => {
          const phone = normalizeToE164(String(c?.phoneE164 || c?.phone || c?.whatsapp || ''), 'IN');
          if (!phone) return null;
          const rawId = String(c?.contactId || c?.id || '').trim();
          const normalizedId = canonicalDeskIdForRaw[rawId] || rawId || `hd_${idx + 1}_${Date.now()}`;
          const inferredCat = structuredDeskCategoryById[rawId] || structuredDeskCategoryById[normalizedId];
          const contactName = String(c?.contactName || c?.name || c?.label || 'Hospitality Desk')
            .trim()
            .slice(0, 80);
          return {
            contactId: normalizedId,
            category: inferredCat || (validCats.has(String(c?.category)) ? String(c.category) : 'hotel_desk'),
            label: String(c?.label || 'Hospitality Desk').trim().slice(0, 80),
            contactName,
            phoneE164: phone,
            deskLocation: c?.deskLocation ? String(c.deskLocation).trim().slice(0, 120) : undefined,
            notes: c?.notes ? String(c.notes).trim().slice(0, 240) : undefined,
            enabled: c?.enabled !== false,
          };
        })
        .filter(Boolean);
    }

    if (req.body?.hospitalityDirectory !== undefined) {
      const cleanDir = normalizeHospitalityDirectoryInput(req.body.hospitalityDirectory);
      wedding.hospitalityDirectory = cleanDir;
      wedding.markModified('hospitalityDirectory');
      const baseSynced = buildHelpdeskContactsFromDirectory(
        cleanDir,
        wedding.venueName,
        wedding.leadPartnerName
      );
      const overrideByDeskId = new Map<string, any>();
      if (sanitizedContactsFromBody) {
        for (const c of sanitizedContactsFromBody) {
          if (structuredDeskCategoryById[c.contactId]) {
            overrideByDeskId.set(c.contactId, c);
          }
        }
      }
      const enrichedSynced = baseSynced.map((desk: any) => {
        const ov = overrideByDeskId.get(desk.contactId);
        return ov
          ? {
              ...desk,
              label: ov.label || desk.label,
              contactName: ov.contactName || desk.contactName,
              ...(ov.deskLocation ? { deskLocation: ov.deskLocation } : {}),
              ...(ov.notes ? { notes: ov.notes } : {}),
              enabled: ov.enabled !== false,
            }
          : desk;
      });
      const sourceForCustom = sanitizedContactsFromBody || wedding.helpdeskContacts || [];
      const customEntries = sourceForCustom.filter(
        (c: any) => !structuredDeskCategoryById[String(c?.contactId || c?.id || '').trim()]
      );
      wedding.helpdeskContacts = [...enrichedSynced, ...customEntries] as any;
      const nextPrimaryPhone =
        cleanDir?.hotelDeskPhone ||
        cleanDir?.plannerConciergePhone ||
        (wedding.helpdeskContacts?.[0] as any)?.phoneE164 ||
        undefined;
      wedding.hospitalityDeskPhoneE164 = nextPrimaryPhone;
    } else if (sanitizedContactsFromBody !== null) {
      wedding.helpdeskContacts = sanitizedContactsFromBody as any;
      const primaryDesk =
        sanitizedContactsFromBody.find((c: any) => c.category === 'hotel_desk') ||
        sanitizedContactsFromBody.find((c: any) => c.category === 'planner_desk') ||
        sanitizedContactsFromBody[0];
      wedding.hospitalityDeskPhoneE164 = primaryDesk ? (primaryDesk as any).phoneE164 : undefined;
    }

    if (req.body?.allowCrewWatermarkedIdView !== undefined) {
      wedding.allowCrewWatermarkedIdView = Boolean(req.body.allowCrewWatermarkedIdView);
    }
    if (req.body?.aiOcrEnabled !== undefined) {
      wedding.aiOcrEnabled = Boolean(req.body.aiOcrEnabled);
    }
    if (req.body?.maskSensitiveIds !== undefined) {
      wedding.maskSensitiveIds = Boolean(req.body.maskSensitiveIds);
    }
    if (req.body?.privacyContactEmail !== undefined) {
      wedding.privacyContactEmail = String(req.body.privacyContactEmail || '').trim().toLowerCase() || undefined;
    }
    if (req.body?.privacyContactPhoneE164 !== undefined) {
      const normPrivacyPhone = req.body.privacyContactPhoneE164
        ? normalizeToE164(String(req.body.privacyContactPhoneE164), 'IN')
        : null;
      wedding.privacyContactPhoneE164 = normPrivacyPhone || undefined;
    }
    if (req.body?.venueTimezone && typeof req.body.venueTimezone === 'string') {
      wedding.venueTimezone = req.body.venueTimezone.trim() || 'Asia/Kolkata';
    }
    if (didConfigureFunctionGroups) {
      (wedding as any).rsvpConfig = {
        ...(wedding.rsvpConfig || {}),
        functionGroupsConfigured: true,
      };
      wedding.markModified('rsvpConfig');
    }

    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`);
    if (touchedHouseholdCascade) {
      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        eventName: 'household.updated',
        audience: 'all',
        data: { action: 'function_group_cascade' },
      }).catch(() => null);
    }
    if (req.body?.rsvpConfig) {
      await Promise.all([
        syncWeddingAutomatedReminders({
          agencyId: String(wedding.agencyId),
          weddingId: String(wedding._id),
        }).catch(() => null),
        syncWeddingConfigToAutomationRules(wedding).catch(() => null),
      ]);
    }
    return res.json({
      wedding: {
        _id: wedding._id,
        functionGroups: readWeddingFunctionGroups(wedding),
        weddingGuideItems: wedding.weddingGuideItems || [],
        hospitalityDirectory: wedding.hospitalityDirectory || null,
        rsvpConfig: resolveEffectiveRsvpConfigForWedding(wedding),
        helpdeskContacts: wedding.helpdeskContacts || [],
        hospitalityDeskPhoneE164: wedding.hospitalityDeskPhoneE164,
        allowCrewWatermarkedIdView: Boolean(wedding.allowCrewWatermarkedIdView),
        aiOcrEnabled: wedding.aiOcrEnabled !== false,
        maskSensitiveIds: wedding.maskSensitiveIds !== false,
        privacyContactEmail: wedding.privacyContactEmail || '',
        privacyContactPhoneE164: wedding.privacyContactPhoneE164 || '',
        venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Single Household Manual Creation (`POST /weddings/:weddingId/households`).
 */
router.post('/weddings/:weddingId/households', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ceremonies = await getCeremonyModel().find({ weddingId: wedding._id }).lean();
    const rawBody = req.body || {};
    const {
      householdName,
      isIndividualGuest = false,
      salutation = 'Dear',
      primaryPhoneE164: rawPhone,
      primaryEmail,
      side = 'bride',
      functionGroupId,
      inviteTierId,
      guestOrigin = 'outstation',
      songRequest,
      earlyArrivalRequested = false,
      lateCheckoutRequested = false,
      elderlyFlag = false,
      customGreetingSuffix,
      customTags,
      notifyAllMemberPhones = false,
      invitedCeremonyIds: bodyCeremonyIds,
      members: rawMembers,
    } = rawBody;
    const hasExplicitScope =
      rawBody.inviteScope !== undefined && String(rawBody.inviteScope || '').trim() !== '';
    const requestedCapRaw = rawBody.invitedSeatCap ?? rawBody.maxMembersCap;
    const hasExplicitCap =
      requestedCapRaw !== undefined &&
      requestedCapRaw !== null &&
      String(requestedCapRaw).trim() !== '' &&
      Number.isFinite(Number(requestedCapRaw));

    const countryIso = resolveCountryIso2(wedding.venueCountry);
    const fallbackMemberPhone = Array.isArray(rawMembers)
      ? rawMembers.find((m: any) => m && String(m.phoneE164 || '').trim())?.phoneE164
      : undefined;
    const phoneE164 = normalizeToE164(String(rawPhone || fallbackMemberPhone || ''), countryIso);
    if (!phoneE164) {
      return res.status(400).json({ error: 'Valid primary WhatsApp phone number required.' });
    }
    const cleanName = String(
      householdName || (isIndividualGuest && Array.isArray(rawMembers) ? rawMembers[0]?.fullName : '') || ''
    ).trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'Household or guest name is required.' });
    }

    const requestedGroupId = String(functionGroupId ?? inviteTierId ?? '').trim();
    const matchedGroup = requestedGroupId
      ? findWeddingFunctionGroupById(wedding, requestedGroupId)
      : null;
    if (requestedGroupId && !matchedGroup) {
      return res.status(400).json({ error: 'Selected Function Group does not belong to this wedding.' });
    }

    const resolvedCeremonyIds =
      Array.isArray(bodyCeremonyIds) && bodyCeremonyIds.length > 0
        ? bodyCeremonyIds.map((id: string) => new Types.ObjectId(String(id)))
        : matchedGroup?.ceremonyIds?.length
        ? matchedGroup.ceremonyIds.map((cid) => new Types.ObjectId(cid))
        : ceremonies.map((c) => c._id);

    const effectiveRsvp = resolveEffectiveRsvpConfigForWedding(wedding);
    const defaultDiet = effectiveRsvp.dietaryOptions.find((d) => d.enabled)?.label || 'Vegetarian';
    const membersInput =
      Array.isArray(rawMembers) && rawMembers.length > 0
        ? rawMembers
        : [{ fullName: cleanName, phoneE164, ageGroup: 'adult', whatsappRecipient: true, dietaryTags: [defaultDiet] }];

    const cleanCustomTags = Array.isArray(customTags)
      ? Array.from(new Set(customTags.map((t: any) => String(t || '').trim()).filter(Boolean))).slice(0, 12)
      : [];
    const effectiveScope = isIndividualGuest
      ? 'individual'
      : hasExplicitScope
      ? String(rawBody.inviteScope)
      : matchedGroup?.defaultInviteScope || 'sahparivar';
    const defaultCapForScope =
      effectiveScope === 'individual' ? 1 : effectiveScope === 'couple' ? 2 : 6;
    const parsedRequestedCap = hasExplicitCap
      ? Math.max(1, Math.min(30, Math.round(Number(requestedCapRaw))))
      : undefined;
    const effectiveCap = isIndividualGuest
      ? Math.max(membersInput.length, parsedRequestedCap ?? 1)
      : parsedRequestedCap !== undefined
      ? Math.max(membersInput.length, parsedRequestedCap)
      : Math.max(membersInput.length, matchedGroup?.defaultSeatCap ?? defaultCapForScope);
    const hasElderMember = membersInput.some(
      (m: any) =>
        m?.ageGroup === 'elder' ||
        (m?.age !== undefined && m?.age !== '' && Number.isFinite(Number(m.age)) && Number(m.age) >= 60)
    );

    const Household = getHouseholdModel();
    let familyInviteCode = generateFamilyInviteCode(cleanName);
    for (let i = 0; i < 10; i++) {
      const exists = await Household.findOne({ weddingId: wedding._id, familyInviteCode })
        .select('_id')
        .lean();
      if (!exists) break;
      familyInviteCode = generateFamilyInviteCode(cleanName);
    }

    const tokenBase = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 10) || 'guest';
    const normalizedOrigin = normalizeGuestOriginInput(guestOrigin) || 'outstation';
    const household = await Household.create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      householdName: cleanName,
      isIndividualGuest: Boolean(isIndividualGuest || effectiveScope === 'individual'),
      salutation: String(salutation).trim() || 'Dear',
      accessToken: `${tokenBase}-${generateUrlToken(8).toLowerCase()}`,
      familyInviteCode,
      momentsViewerCode: generateMomentsViewerCode(cleanName),
      ...(matchedGroup ? { functionGroupId: matchedGroup.groupId } : {}),
      inviteScope: effectiveScope,
      invitedSeatCap: effectiveCap,
      maxMembersCap: effectiveCap,
      customGreetingSuffix,
      customTags: cleanCustomTags,
      notifyAllMemberPhones: Boolean(notifyAllMemberPhones),
      side,
      guestOrigin: normalizedOrigin,
      ...(songRequest ? { songRequest: String(songRequest).trim().slice(0, 160) } : {}),
      earlyArrivalRequested: Boolean(earlyArrivalRequested),
      lateCheckoutRequested: Boolean(lateCheckoutRequested),
      elderlyFlag: Boolean(elderlyFlag || hasElderMember),
      primaryPhoneE164: phoneE164,
      primaryEmail,
      members: membersInput.map((m: any, idx: number) => {
        const isPrimary = idx === 0;
        const memberPhoneRaw = m.phoneE164 ? normalizeToE164(String(m.phoneE164), countryIso) : null;
        const distinctPhone = isPrimary
          ? memberPhoneRaw || phoneE164
          : memberPhoneRaw && memberPhoneRaw !== phoneE164
          ? memberPhoneRaw
          : undefined;
        const parsedAge =
          m.age !== undefined && m.age !== '' && Number.isFinite(Number(m.age))
            ? Math.max(0, Math.min(120, Math.round(Number(m.age))))
            : undefined;
        const resolvedAgeGroup =
          ['adult', 'child', 'elder'].includes(String(m.ageGroup || ''))
            ? m.ageGroup
            : parsedAge !== undefined && parsedAge <= 12
            ? 'child'
            : parsedAge !== undefined && parsedAge >= 60
            ? 'elder'
            : 'adult';
        const memberCeremonyIds =
          Array.isArray(m.invitedCeremonyIds) && m.invitedCeremonyIds.length > 0
            ? m.invitedCeremonyIds.map((id: string) => new Types.ObjectId(String(id)))
            : resolvedCeremonyIds;
        return {
          fullName: String(m.fullName || cleanName).trim(),
          salutation: m.salutation || 'Ji',
          isPrimary,
          ...(distinctPhone ? { phoneE164: distinctPhone } : {}),
          ...(parsedAge !== undefined ? { age: parsedAge } : {}),
          ...(m.relationLabel ? { relationLabel: String(m.relationLabel).trim().slice(0, 60) } : {}),
          whatsappRecipient:
            m.whatsappRecipient !== undefined ? Boolean(m.whatsappRecipient) : Boolean(isPrimary || distinctPhone),
          ageGroup: resolvedAgeGroup,
          joinSource: 'manual',
          invitedCeremonyIds: memberCeremonyIds,
          ceremonyRsvps: memberCeremonyIds.map((cid: any) => ({ ceremonyId: cid, status: 'pending' as const })),
          dietaryTags: Array.isArray(m.dietaryTags) && m.dietaryTags.length > 0 ? m.dietaryTags : [defaultDiet],
          accessibilityTags: [],
          travelLegs: [],
        };
      }),
    });

    await syncHouseholdRecipientsToContacts(
      {
        _id: wedding._id,
        agencyId: wedding.agencyId,
        title: wedding.title,
        isDemo: wedding.isDemo,
        venueCountry: wedding.venueCountry,
      },
      household.toObject()
    ).catch(() => null);

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'host',
      householdId: String(household._id),
      data: { householdId: String(household._id), action: 'created' },
    }).catch(() => null);

    return res.status(201).json({ household });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Bulk Function Group Assignment (`POST /weddings/:weddingId/households/bulk-function-group`):
 * Assigns (or clears) a Function Group across selected households in one atomic pass,
 * preserving existing per-member ceremony RSVPs, clamping seat caps safely, syncing automated
 * reminders, and emitting a single SSE refresh event for Ceremonies & Broadcast.
 */
router.post('/weddings/:weddingId/households/bulk-function-group', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const rawIds: unknown[] = Array.isArray(req.body?.householdIds) ? req.body.householdIds : [];
    const validIds = Array.from(
      new Set(
        rawIds
          .map((id) => String(id || '').trim())
          .filter((id) => Types.ObjectId.isValid(id))
      )
    ).slice(0, 500);
    if (validIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one valid household to update.' });
    }

    const nextGroupId = String(req.body?.functionGroupId ?? '').trim();
    const matchedGroup = nextGroupId ? findWeddingFunctionGroupById(wedding, nextGroupId) : undefined;
    if (nextGroupId && !matchedGroup) {
      return res.status(400).json({ error: 'Selected Function Group does not belong to this wedding.' });
    }

    const [householdsToUpdate, skipRsvpCeremonies] = await Promise.all([
      getHouseholdModel().find({
        weddingId: wedding._id,
        _id: { $in: validIds.map((id) => new Types.ObjectId(id)) },
      }),
      getCeremonyModel()
        .find({ weddingId: wedding._id, 'rsvpOverrides.skipRsvp': true })
        .select('_id')
        .lean(),
    ]);

    const skipRsvpSet = new Set(skipRsvpCeremonies.map((c: any) => String(c._id)));
    const groupCerObjectIds = matchedGroup
      ? matchedGroup.ceremonyIds.map((cid) => new Types.ObjectId(cid))
      : [];
    const groupCidSet = new Set(groupCerObjectIds.map(String));

    const updatedIds: string[] = [];
    for (const hh of householdsToUpdate) {
      if (!matchedGroup) {
        hh.functionGroupId = undefined;
        hh.inviteTierId = undefined;
      } else {
        hh.functionGroupId = matchedGroup.groupId;
        hh.inviteTierId = undefined;
        hh.inviteScope = matchedGroup.defaultInviteScope;
        const memberCount = Array.isArray(hh.members) ? hh.members.length : 0;
        const clampedCap = Math.max(1, Math.min(30, Math.max(Number(matchedGroup.defaultSeatCap || 6), memberCount)));
        hh.invitedSeatCap = clampedCap;
        hh.maxMembersCap = clampedCap;

        for (const m of hh.members || []) {
          m.invitedCeremonyIds = [...groupCerObjectIds];
          const prevStatusMap = new Map(
            (m.ceremonyRsvps || []).map((r: any) => [String(r.ceremonyId), r.status])
          );
          m.ceremonyRsvps = groupCerObjectIds
            .filter((cid) => groupCidSet.has(String(cid)))
            .map((cid) => ({
              ceremonyId: cid,
              status: (prevStatusMap.get(String(cid)) || 'pending') as any,
            }));
        }
        hh.markModified('members');
        await recomputeHouseholdRsvpStatusFromMembers(hh, skipRsvpSet);
      }
      await hh.save();
      updatedIds.push(String(hh._id));
    }

    if (matchedGroup && updatedIds.length > 0) {
      await syncWeddingAutomatedReminders({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
      }).catch(() => null);
    }

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'all',
      data: {
        action: 'bulk_function_group_assigned',
        functionGroupId: matchedGroup?.groupId || null,
        updatedCount: updatedIds.length,
        householdIds: updatedIds,
      },
    }).catch(() => null);

    return res.json({
      updatedCount: updatedIds.length,
      functionGroupId: matchedGroup?.groupId || null,
      functionGroupLabel: matchedGroup?.label || 'Custom / Unassigned',
      householdIds: updatedIds,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Household Update (`PATCH /weddings/:weddingId/households/:householdId`):
 * Assign Invite Tier, change Invite Scope / Seat Cap, update member dietary tags or ceremony invites.
 */
router.patch('/weddings/:weddingId/households/:householdId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: req.params.householdId, weddingId: wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });

    const {
      functionGroupId,
      inviteTierId,
      inviteScope,
      invitedSeatCap,
      maxMembersCap,
      customGreetingSuffix,
      invitedCeremonyIds,
      side,
      householdName,
      salutation,
      guestOrigin,
      rsvpStatus,
      needsRoom,
      needsPickup,
      whatsappOptOut,
      sangeetPerformanceOptIn,
      sangeetPerformanceNote,
      songRequest,
      earlyArrivalRequested,
      lateCheckoutRequested,
      elderlyFlag,
      hamperStatus,
      hamperTier,
      hamperNotes,
      customTags,
      notifyAllMemberPhones,
      isIndividualGuest,
      primaryPhoneE164,
      members,
    } = req.body || {};

    const countryIso = resolveCountryIso2(wedding.venueCountry);
    if (householdName !== undefined) hh.householdName = String(householdName).trim();
    if (salutation !== undefined) hh.salutation = String(salutation).trim();
    const prevPrimaryPhone = String(hh.primaryPhoneE164 || '').trim();
    if (primaryPhoneE164 !== undefined) {
      const normalizedPrimary = normalizeToE164(String(primaryPhoneE164 || ''), countryIso);
      if (normalizedPrimary) {
        hh.primaryPhoneE164 = normalizedPrimary;
        const pm = hh.members.find((m) => m.isPrimary) || hh.members[0];
        if (pm && (!pm.phoneE164 || pm.phoneE164 === prevPrimaryPhone)) {
          pm.phoneE164 = normalizedPrimary;
        }
      }
    }
    if (Array.isArray(customTags)) {
      hh.customTags = Array.from(
        new Set(customTags.map((t: any) => String(t || '').trim()).filter(Boolean))
      ).slice(0, 12);
    }
    if (notifyAllMemberPhones !== undefined) {
      hh.notifyAllMemberPhones = Boolean(notifyAllMemberPhones);
    }
    if (isIndividualGuest !== undefined) {
      hh.isIndividualGuest = Boolean(isIndividualGuest);
    }
    if (side !== undefined) hh.side = side;
    if (guestOrigin !== undefined) {
      const normOrigin = normalizeGuestOriginInput(guestOrigin);
      if (normOrigin) hh.guestOrigin = normOrigin;
    }
    if (needsRoom && ['unknown', 'yes', 'own_stay', 'not_needed'].includes(needsRoom)) {
      hh.needsRoom = needsRoom;
    }
    if (needsPickup && ['unknown', 'yes', 'self_arranged', 'not_needed'].includes(needsPickup)) {
      hh.needsPickup = needsPickup;
    }
    if (whatsappOptOut !== undefined) {
      hh.whatsappOptOut = Boolean(whatsappOptOut);
    }
    if (sangeetPerformanceOptIn !== undefined) {
      hh.sangeetPerformanceOptIn = Boolean(sangeetPerformanceOptIn);
    }
    if (sangeetPerformanceNote !== undefined) {
      hh.sangeetPerformanceNote = String(sangeetPerformanceNote || '').trim().slice(0, 200) || undefined;
    }
    if (songRequest !== undefined) hh.songRequest = String(songRequest || '').trim().slice(0, 160) || undefined;
    if (earlyArrivalRequested !== undefined) hh.earlyArrivalRequested = Boolean(earlyArrivalRequested);
    if (lateCheckoutRequested !== undefined) hh.lateCheckoutRequested = Boolean(lateCheckoutRequested);
    if (elderlyFlag !== undefined) hh.elderlyFlag = Boolean(elderlyFlag);
    if (customGreetingSuffix !== undefined) hh.customGreetingSuffix = String(customGreetingSuffix).trim();

    const resolvedSeatCapInput = invitedSeatCap ?? maxMembersCap;
    const incomingGroupRaw = functionGroupId !== undefined ? functionGroupId : inviteTierId;
    if (incomingGroupRaw !== undefined) {
      const nextGroupId = String(incomingGroupRaw || '').trim();
      if (!nextGroupId) {
        hh.functionGroupId = undefined;
        hh.inviteTierId = undefined;
      } else {
        const group = findWeddingFunctionGroupById(wedding, nextGroupId);
        if (!group) {
          return res.status(400).json({ error: 'Selected Function Group does not belong to this wedding.' });
        }
        hh.functionGroupId = group.groupId;
        hh.inviteTierId = undefined;
        hh.inviteScope = inviteScope || group.defaultInviteScope;
        const rawCap = resolvedSeatCapInput ?? group.defaultSeatCap;
        const cap = Math.max(1, Math.min(30, Math.max(Number(rawCap || 6), (hh.members || []).length)));
        hh.invitedSeatCap = cap;
        hh.maxMembersCap = cap;
        const groupCerObjectIds = group.ceremonyIds.map((cid) => new Types.ObjectId(cid));
        const groupCidSet = new Set(group.ceremonyIds.map(String));
        for (const m of hh.members) {
          m.invitedCeremonyIds = [...groupCerObjectIds];
          const prevStatusMap = new Map(m.ceremonyRsvps.map((r) => [String(r.ceremonyId), r.status]));
          m.ceremonyRsvps = groupCerObjectIds.map((cid) => ({
            ceremonyId: cid,
            status: (prevStatusMap.get(String(cid)) || 'pending') as any,
          }));
          m.ceremonyRsvps = m.ceremonyRsvps.filter((r) => groupCidSet.has(String(r.ceremonyId)));
        }
      }
    }

    if (inviteScope !== undefined) {
      hh.inviteScope = inviteScope;
      if (resolvedSeatCapInput === undefined && incomingGroupRaw === undefined) {
        const memberCount = Array.isArray(hh.members) ? hh.members.length : 0;
        if (inviteScope === 'individual') {
          const c = Math.max(1, memberCount);
          hh.invitedSeatCap = c;
          hh.maxMembersCap = c;
        } else if (inviteScope === 'couple') {
          const c = Math.max(2, memberCount);
          hh.invitedSeatCap = c;
          hh.maxMembersCap = c;
        }
      }
    }
    if (resolvedSeatCapInput !== undefined && Number.isFinite(Number(resolvedSeatCapInput))) {
      const nextCap = Math.max(1, Math.min(30, Math.round(Number(resolvedSeatCapInput))));
      hh.invitedSeatCap = nextCap;
      hh.maxMembersCap = nextCap;
    }

    if (Array.isArray(invitedCeremonyIds)) {
      const nextIds = invitedCeremonyIds.map((id: string) => new Types.ObjectId(String(id)));
      for (const m of hh.members) {
        const prevMap = new Map(m.ceremonyRsvps.map((r) => [String(r.ceremonyId), r.status]));
        m.invitedCeremonyIds = nextIds;
        m.ceremonyRsvps = nextIds.map((cid) => ({
          ceremonyId: cid,
          status: (prevMap.get(String(cid)) || 'pending') as any,
        }));
      }
    }

    if (Array.isArray(members)) {
      for (const mPatch of members) {
        const target = hh.members.find((m) => String(m._id) === String(mPatch._id));
        if (target) {
          if (mPatch.fullName) target.fullName = String(mPatch.fullName).trim();
          if (Array.isArray(mPatch.dietaryTags)) target.dietaryTags = mPatch.dietaryTags;
          if (mPatch.ageGroup) target.ageGroup = mPatch.ageGroup;
          if (mPatch.age !== undefined) {
            target.age =
              mPatch.age === null || mPatch.age === ''
                ? undefined
                : Math.max(0, Math.min(120, Math.round(Number(mPatch.age))));
          }
          if (mPatch.relationLabel !== undefined) {
            target.relationLabel = String(mPatch.relationLabel || '').trim().slice(0, 60) || undefined;
          }
          if (mPatch.whatsappRecipient !== undefined) {
            target.whatsappRecipient = Boolean(mPatch.whatsappRecipient);
          }
          if (mPatch.phoneE164 !== undefined) {
            const norm = mPatch.phoneE164 ? normalizeToE164(String(mPatch.phoneE164), countryIso) : null;
            target.phoneE164 = norm || undefined;
          }
        } else if (mPatch.fullName && (hh.inviteScope === 'sahparivar' || hh.members.length < hh.invitedSeatCap)) {
          const baseIds = hh.members[0]?.invitedCeremonyIds || [];
          const normPhone = mPatch.phoneE164 ? normalizeToE164(String(mPatch.phoneE164), countryIso) : null;
          hh.members.push({
            _id: new Types.ObjectId(),
            fullName: String(mPatch.fullName).trim(),
            salutation: mPatch.salutation || 'Ji',
            ...(normPhone ? { phoneE164: normPhone } : {}),
            ...(mPatch.age !== undefined && mPatch.age !== ''
              ? { age: Math.max(0, Math.min(120, Math.round(Number(mPatch.age)))) }
              : {}),
            ...(mPatch.relationLabel ? { relationLabel: String(mPatch.relationLabel).trim().slice(0, 60) } : {}),
            whatsappRecipient: mPatch.whatsappRecipient !== undefined ? Boolean(mPatch.whatsappRecipient) : Boolean(normPhone),
            ageGroup: mPatch.ageGroup || 'adult',
            joinSource: 'manual',
            invitedCeremonyIds: baseIds,
            ceremonyRsvps: baseIds.map((cid) => ({ ceremonyId: cid, status: 'pending' as const })),
            dietaryTags: Array.isArray(mPatch.dietaryTags) && mPatch.dietaryTags.length > 0 ? mPatch.dietaryTags : ['Vegetarian'],
            accessibilityTags: [],
            travelLegs: [],
          });
        }
      }
    }

    const validHamperStatuses = new Set(['not_needed', 'pending', 'packed', 'placed_in_room', 'handed_over']);
    if (hamperStatus !== undefined && validHamperStatuses.has(String(hamperStatus))) {
      hh.hamperStatus = String(hamperStatus) as any;
      hh.hamperUpdatedBy = req.weddingUser?.name || 'Planner';
      hh.hamperUpdatedAt = new Date();
    }
    if (hamperTier !== undefined) {
      hh.hamperTier = String(hamperTier || '').trim().slice(0, 60);
      hh.hamperUpdatedBy = req.weddingUser?.name || 'Planner';
      hh.hamperUpdatedAt = new Date();
    }
    if (hamperNotes !== undefined) {
      hh.hamperNotes = String(hamperNotes || '').trim().slice(0, 400);
      hh.hamperUpdatedBy = req.weddingUser?.name || 'Planner';
      hh.hamperUpdatedAt = new Date();
    }

    let explicitCanonicalRsvp: 'confirmed' | 'pending' | 'declined' | null = null;
    if (rsvpStatus !== undefined) {
      const normalizedRaw = String(rsvpStatus || '').trim().toLowerCase();
      if (['confirmed', 'attending', 'pending', 'maybe', 'declined'].includes(normalizedRaw)) {
        explicitCanonicalRsvp =
          normalizedRaw === 'confirmed' || normalizedRaw === 'attending'
            ? 'confirmed'
            : normalizedRaw === 'declined'
            ? 'declined'
            : 'pending';
        const targetMemberStatus: 'attending' | 'pending' | 'declined' =
          explicitCanonicalRsvp === 'confirmed'
            ? 'attending'
            : explicitCanonicalRsvp === 'declined'
            ? 'declined'
            : 'pending';
        for (const m of hh.members || []) {
          const seenCids = new Set<string>();
          if (!Array.isArray(m.ceremonyRsvps)) m.ceremonyRsvps = [];
          for (const r of m.ceremonyRsvps) {
            r.status = targetMemberStatus;
            if (r.ceremonyId) seenCids.add(String(r.ceremonyId));
          }
          for (const cid of m.invitedCeremonyIds || []) {
            if (!seenCids.has(String(cid))) {
              m.ceremonyRsvps.push({ ceremonyId: cid, status: targetMemberStatus });
            }
          }
        }
        hh.markModified('members');
        hh.rsvpStatus = explicitCanonicalRsvp;
        hh.rsvpSource = 'manual';
      }
    }

    const skipRsvpCeremonies =
      incomingGroupRaw !== undefined || Array.isArray(invitedCeremonyIds)
        ? await getCeremonyModel()
            .find({ weddingId: wedding._id, 'rsvpOverrides.skipRsvp': true })
            .select('_id')
            .lean()
        : [];
    const skipRsvpSet =
      skipRsvpCeremonies.length > 0
        ? new Set(skipRsvpCeremonies.map((c: any) => String(c._id)))
        : undefined;

    const hasAnyMemberCeremonies = (hh.members || []).some(
      (m: any) =>
        (Array.isArray(m?.ceremonyRsvps) && m.ceremonyRsvps.length > 0) ||
        (Array.isArray(m?.invitedCeremonyIds) && m.invitedCeremonyIds.length > 0)
    );
    if (hasAnyMemberCeremonies) {
      await recomputeHouseholdRsvpStatusFromMembers(hh, skipRsvpSet);
    } else if (explicitCanonicalRsvp !== null) {
      hh.rsvpStatus = explicitCanonicalRsvp;
    } else {
      await recomputeHouseholdRsvpStatusFromMembers(hh, skipRsvpSet);
    }
    await hh.save();
    if (incomingGroupRaw !== undefined || Array.isArray(invitedCeremonyIds)) {
      await syncWeddingAutomatedReminders({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
      }).catch(() => null);
    }
    await syncHouseholdRecipientsToContacts(
      {
        _id: wedding._id,
        agencyId: wedding.agencyId,
        title: wedding.title,
        isDemo: wedding.isDemo,
        venueCountry: wedding.venueCountry,
      },
      hh.toObject()
    ).catch(() => null);
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'all',
      householdId: String(hh._id),
      data: { householdId: String(hh._id), action: 'updated' },
    }).catch(() => null);
    return res.json({ household: hh });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/households/:householdId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const hh = await getHouseholdModel().findOneAndDelete({
      _id: req.params.householdId,
      weddingId: wedding._id,
    });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });

    await Promise.all([
      getRoomModel().updateMany(
        { weddingId: wedding._id, assignedHouseholdId: hh._id },
        {
          $set: {
            assignedHouseholdId: null,
            visibility: 'available',
            keyHandedOver: false,
            keyHandedOverAt: null,
            hamperPlaced: false,
            hamperStatus: 'not_needed',
            hamperTier: '',
            hamperNotes: '',
          },
          $inc: { version: 1 },
        }
      ),
      getTravelBatchModel().updateMany(
        { weddingId: wedding._id },
        { $pull: { memberStops: { householdId: hh._id } } }
      ),
      getGuestSessionModel().updateMany(
        { weddingId: wedding._id, householdId: hh._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      ),
      ...(wedding.wabaOverride?.phoneNumberId
        ? [invalidateWeddingPhoneCache(wedding.wabaOverride.phoneNumberId).catch(() => null)]
        : []),
    ]);

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'rsvp.updated',
      audience: 'host',
      data: { householdId: String(hh._id), action: 'deleted' },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Planner',
        summary: `Removed household "${hh.householdName}" from guest list`,
        entityType: 'household',
        entityId: String(hh._id),
        hostVisible: true,
      },
    });

    return res.json({ deleted: true, householdId: String(hh._id) });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Planner Unlink Member Phone (`POST /weddings/:weddingId/households/:householdId/members/:memberId/unlink`)
 */
router.post(
  '/weddings/:weddingId/households/:householdId/members/:memberId/unlink',
  async (req: Request, res: Response) => {
    try {
      const wedding = await loadPlannerScopedWedding(req);
      const out = await unlinkHouseholdMemberPhone({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        householdId: String(req.params.householdId),
        memberId: String(req.params.memberId),
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name,
      });
      return res.json({
        ok: true,
        household: out.household,
        memberId: out.memberId,
        revokedSessions: out.revokedSessions,
      });
    } catch (err: any) {
      return res.status(err.status || 400).json({ error: err.message, code: err.code });
    }
  }
);

/**
 * Planner Lock/Unlock Family Invite Link (`PATCH /weddings/:weddingId/households/:householdId/family-link-lock`)
 */
router.patch(
  '/weddings/:weddingId/households/:householdId/family-link-lock',
  async (req: Request, res: Response) => {
    try {
      const wedding = await loadPlannerScopedWedding(req);
      const out = await toggleHouseholdFamilyLinkLock({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        householdId: String(req.params.householdId),
        locked: Boolean(req.body?.locked),
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name,
      });
      return res.json({
        ok: true,
        household: out.household,
        familyLinkLocked: out.familyLinkLocked,
      });
    } catch (err: any) {
      return res.status(err.status || 400).json({ error: err.message, code: err.code });
    }
  }
);

router.post('/weddings/:weddingId/households/:householdId/members', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: req.params.householdId, weddingId: wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });

    const fullName = String(req.body?.fullName || '').trim();
    if (!fullName) return res.status(400).json({ error: 'Member name is required.' });

    const effectiveScope = hh.inviteScope || 'sahparivar';
    const seatCap = hh.invitedSeatCap ?? hh.maxMembersCap ?? 6;
    if (effectiveScope !== 'sahparivar' && hh.members.length >= seatCap) {
      if (req.body?.bumpCapIfNeeded === true) {
        hh.invitedSeatCap = Math.min(30, hh.members.length + 1);
        hh.maxMembersCap = hh.invitedSeatCap;
      } else {
        return res.status(403).json({
          error: 'Seat limit reached for this Function Group.',
          code: 'SEAT_LIMIT_REACHED',
        });
      }
    }

    const countryIso = resolveCountryIso2(wedding.venueCountry);
    const rawPhone = String(req.body?.phoneE164 || req.body?.phone || '').trim();
    const normPhone = rawPhone ? normalizeToE164(rawPhone, countryIso) : null;
    if (rawPhone && !normPhone) {
      return res.status(400).json({ error: 'Invalid phone number.' });
    }
    const parsedAge =
      req.body?.age !== undefined && req.body?.age !== '' && Number.isFinite(Number(req.body.age))
        ? Math.max(0, Math.min(120, Math.round(Number(req.body.age))))
        : undefined;
    const resolvedAgeGroup = ['adult', 'child', 'elder'].includes(String(req.body?.ageGroup || ''))
      ? req.body.ageGroup
      : parsedAge !== undefined && parsedAge <= 12
      ? 'child'
      : parsedAge !== undefined && parsedAge >= 60
      ? 'elder'
      : 'adult';

    const defaultCeremonyIds =
      Array.isArray(req.body?.invitedCeremonyIds) && req.body.invitedCeremonyIds.length > 0
        ? req.body.invitedCeremonyIds
            .filter((id: string) => Types.ObjectId.isValid(id))
            .map((id: string) => new Types.ObjectId(id))
        : hh.members[0]?.invitedCeremonyIds || [];

    const initialStatus = ['pending', 'attending', 'maybe', 'declined'].includes(String(req.body?.rsvpStatus || ''))
      ? req.body.rsvpStatus
      : 'pending';

    const effectiveRsvp = resolveEffectiveRsvpConfigForWedding(wedding);
    const defaultDiet = effectiveRsvp.dietaryOptions.find((d) => d.enabled)?.label || 'Vegetarian';
    const dietaryTags =
      Array.isArray(req.body?.dietaryTags) && req.body.dietaryTags.length > 0
        ? req.body.dietaryTags.map((t: any) => String(t).trim()).filter(Boolean)
        : [defaultDiet];

    hh.members.push({
      _id: new Types.ObjectId(),
      fullName,
      salutation: String(req.body?.salutation || 'Ji').trim() || 'Ji',
      isPrimary: hh.members.length === 0,
      ...(normPhone ? { phoneE164: normPhone } : {}),
      ...(parsedAge !== undefined ? { age: parsedAge } : {}),
      ...(req.body?.relationLabel ? { relationLabel: String(req.body.relationLabel).trim().slice(0, 60) } : {}),
      whatsappRecipient:
        req.body?.whatsappRecipient !== undefined ? Boolean(req.body.whatsappRecipient) : Boolean(normPhone),
      ageGroup: resolvedAgeGroup,
      joinSource: 'manual',
      invitedCeremonyIds: defaultCeremonyIds,
      ceremonyRsvps: defaultCeremonyIds.map((cid: any) => ({ ceremonyId: cid, status: initialStatus })),
      dietaryTags,
      accessibilityTags: resolvedAgeGroup === 'elder' ? ['Lower Floor Assist'] : [],
      travelLegs: [],
    } as any);

    if (hh.invitedSeatCap < hh.members.length) {
      hh.invitedSeatCap = hh.members.length;
      hh.maxMembersCap = hh.members.length;
    }
    hh.elderlyFlag = hh.members.some((m) => m.ageGroup === 'elder');
    recomputeHouseholdRsvpStatusFromMembers(hh);
    await hh.save();

    await syncHouseholdRecipientsToContacts(
      {
        _id: wedding._id,
        agencyId: wedding.agencyId,
        title: wedding.title,
        isDemo: wedding.isDemo,
        venueCountry: wedding.venueCountry,
      },
      hh.toObject()
    ).catch(() => null);

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'all',
      householdId: String(hh._id),
      data: { householdId: String(hh._id), action: 'member_added' },
    }).catch(() => null);

    return res.status(201).json({ household: hh });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/households/:householdId/members/:memberId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: req.params.householdId, weddingId: wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });

    const member = hh.members.find((m) => String(m._id) === String(req.params.memberId));
    if (!member) return res.status(404).json({ error: 'Member not found.' });

    const countryIso = resolveCountryIso2(wedding.venueCountry);
    if (req.body?.fullName !== undefined && String(req.body.fullName).trim()) {
      member.fullName = String(req.body.fullName).trim();
    }
    if (req.body?.salutation !== undefined) {
      member.salutation = String(req.body.salutation || 'Ji').trim() || 'Ji';
    }
    if (req.body?.relationLabel !== undefined) {
      member.relationLabel = String(req.body.relationLabel || '').trim().slice(0, 60) || undefined;
    }
    if (req.body?.age !== undefined) {
      if (req.body.age === null || req.body.age === '') {
        member.age = undefined;
      } else if (Number.isFinite(Number(req.body.age))) {
        member.age = Math.max(0, Math.min(120, Math.round(Number(req.body.age))));
      }
    }
    if (['adult', 'child', 'elder'].includes(String(req.body?.ageGroup || ''))) {
      member.ageGroup = req.body.ageGroup;
    }
    if (req.body?.whatsappRecipient !== undefined) {
      member.whatsappRecipient = Boolean(req.body.whatsappRecipient);
    }
    if (req.body?.phoneE164 !== undefined) {
      const raw = String(req.body.phoneE164 || '').trim();
      if (!raw) {
        member.phoneE164 = undefined;
        member.whatsappRecipient = false;
      } else {
        const norm = normalizeToE164(raw, countryIso);
        if (!norm) return res.status(400).json({ error: 'Invalid phone number.' });
        member.phoneE164 = norm;
        if (member.isPrimary) hh.primaryPhoneE164 = norm;
      }
    }
    if (Array.isArray(req.body?.dietaryTags)) {
      member.dietaryTags = req.body.dietaryTags.map((t: any) => String(t).trim()).filter(Boolean);
    }
    if (Array.isArray(req.body?.invitedCeremonyIds)) {
      const nextIds = req.body.invitedCeremonyIds
        .filter((id: string) => Types.ObjectId.isValid(id))
        .map((id: string) => new Types.ObjectId(id));
      const prevMap = new Map((member.ceremonyRsvps || []).map((r) => [String(r.ceremonyId), r.status]));
      member.invitedCeremonyIds = nextIds;
      member.ceremonyRsvps = nextIds.map((cid: any) => ({
        ceremonyId: cid,
        status: (prevMap.get(String(cid)) || 'pending') as any,
      }));
    }
    if (['pending', 'attending', 'maybe', 'declined'].includes(String(req.body?.rsvpStatus || ''))) {
      const st = req.body.rsvpStatus;
      member.ceremonyRsvps = (member.invitedCeremonyIds || []).map((cid) => ({
        ceremonyId: cid,
        status: st,
      }));
    } else if (Array.isArray(req.body?.ceremonyRsvps)) {
      member.ceremonyRsvps = req.body.ceremonyRsvps
        .filter((cr: any) => Types.ObjectId.isValid(cr?.ceremonyId))
        .map((cr: any) => ({
          ceremonyId: new Types.ObjectId(String(cr.ceremonyId)),
          status: ['pending', 'attending', 'maybe', 'declined'].includes(String(cr.status))
            ? cr.status
            : 'pending',
        }));
    }

    hh.elderlyFlag = hh.members.some((m) => m.ageGroup === 'elder');
    recomputeHouseholdRsvpStatusFromMembers(hh);
    await hh.save();

    await syncHouseholdRecipientsToContacts(
      {
        _id: wedding._id,
        agencyId: wedding.agencyId,
        title: wedding.title,
        isDemo: wedding.isDemo,
        venueCountry: wedding.venueCountry,
      },
      hh.toObject()
    ).catch(() => null);

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'all',
      householdId: String(hh._id),
      data: { householdId: String(hh._id), memberId: String(member._id), action: 'member_updated' },
    }).catch(() => null);

    return res.json({ household: hh });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/households/:householdId/members/:memberId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: req.params.householdId, weddingId: wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });
    if (hh.members.length <= 1) {
      return res.status(400).json({ error: 'A household must keep at least 1 primary member.' });
    }
    const idx = hh.members.findIndex((m) => String(m._id) === String(req.params.memberId));
    if (idx === -1) return res.status(404).json({ error: 'Member not found.' });

    const [removed] = hh.members.splice(idx, 1);
    if (removed?.idDocKey) {
      await getStorageAdapter().deleteObject(removed.idDocKey).catch(() => {});
    }
    if (removed?.isPrimary && hh.members[0]) {
      hh.members[0].isPrimary = true;
    }
    // Remove member reference from shared ticket attachments
    if (Array.isArray(hh.ticketAttachments)) {
      for (const att of hh.ticketAttachments) {
        att.appliesToMemberIds = (att.appliesToMemberIds || []).filter(
          (id) => String(id) !== String(req.params.memberId)
        );
      }
    }
    hh.elderlyFlag = hh.members.some((m) => m.ageGroup === 'elder');
    recomputeHouseholdRsvpStatusFromMembers(hh);
    await hh.save();

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'all',
      householdId: String(hh._id),
      data: { householdId: String(hh._id), action: 'member_removed' },
    }).catch(() => null);

    return res.json({ household: hh });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/households/:householdId/tickets', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: req.params.householdId, weddingId: wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });

    const storageKey = String(req.body?.storageKey || '').trim();
    assertValidWeddingStorageKey(storageKey, {
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
    });
    if (!storageKey.includes('/private-sensitive/travel_ticket/')) {
      return res.status(400).json({ error: 'Invalid travel ticket storage category.' });
    }

    const validMemberSet = new Set(hh.members.map((m) => String(m._id)));
    const appliesToMemberIds = Array.isArray(req.body?.appliesToMemberIds)
      ? req.body.appliesToMemberIds
          .map((id: any) => String(id))
          .filter((id: string) => validMemberSet.has(id))
          .map((id: string) => new Types.ObjectId(id))
      : hh.members[0]?._id
      ? [hh.members[0]._id]
      : [];

    const direction = ['arrival', 'departure', 'roundtrip'].includes(String(req.body?.direction || ''))
      ? req.body.direction
      : 'arrival';

    const attId = new Types.ObjectId();
    const cleanFileName = String(req.body?.fileName || 'ticket.pdf').trim().slice(0, 180);
    const cleanMimeType = String(req.body?.mimeType || 'application/pdf').trim().slice(0, 120);

    const ocrResult = await runPlannerTicketAttachmentOcr({
      wedding,
      household: hh,
      storageKey,
      fileName: cleanFileName,
      mimeType: cleanMimeType,
      attachmentId: attId,
    });

    hh.ticketAttachments = hh.ticketAttachments || [];
    hh.ticketAttachments.push({
      _id: attId,
      storageKey,
      fileName: cleanFileName,
      mimeType: cleanMimeType,
      direction,
      appliesToMemberIds:
        appliesToMemberIds.length > 0
          ? appliesToMemberIds
          : ocrResult?.matchedMemberIds || [],
      uploadedAt: new Date(),
      uploadedByRole: 'planner',
      ...(ocrResult
        ? {
            sourceChannel: 'planner',
            ocrStatus: ocrResult.status,
            ocrConfidence: ocrResult.confidence,
            ocrExtracted: ocrResult.extractedTicket,
          }
        : {}),
    } as any);

    await hh.save();
    await markPendingUploadsAttached([storageKey]);
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'all',
      householdId: String(hh._id),
      data: { householdId: String(hh._id), action: 'ticket_attached' },
    }).catch(() => null);

    return res.status(201).json({
      household: hh,
      ocr: ocrResult
        ? {
            status: ocrResult.status,
            summaryText: ocrResult.summaryText,
            confidence: ocrResult.confidence,
          }
        : null,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/households/:householdId/tickets/:ticketId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: req.params.householdId, weddingId: wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });

    const list = hh.ticketAttachments || [];
    const idx = list.findIndex((t) => String(t._id) === String(req.params.ticketId));
    if (idx === -1) return res.status(404).json({ error: 'Ticket attachment not found.' });

    const [removed] = list.splice(idx, 1);
    if (removed?.storageKey) {
      await getStorageAdapter().deleteObject(removed.storageKey).catch(() => {});
    }
    hh.ticketAttachments = list;
    await hh.save();

    return res.json({ household: hh });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/households/:householdId/tickets/:ticketId/url', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const hh = await getHouseholdModel()
      .findOne({ _id: req.params.householdId, weddingId: wedding._id })
      .lean();
    if (!hh) return res.status(404).json({ error: 'Household not found.' });
    const att = (hh.ticketAttachments || []).find((t) => String(t._id) === String(req.params.ticketId));
    if (!att?.storageKey) return res.status(404).json({ error: 'Ticket not found.' });

    assertValidWeddingStorageKey(att.storageKey, {
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
    });

    const signedUrl = await getStorageAdapter().createPresignedDownloadUrl(
      att.storageKey,
      180,
      att.fileName
    );
    return res.json({ url: signedUrl, fileName: att.fileName, mimeType: att.mimeType });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/households/:householdId/members/:memberId/id-proof', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: req.params.householdId, weddingId: wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });

    const member = hh.members.find((m) => String(m._id) === String(req.params.memberId));
    if (!member) return res.status(404).json({ error: 'Member not found.' });

    const idDocKey = String(req.body?.idDocKey || '').trim();
    assertValidWeddingStorageKey(idDocKey, {
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
    });
    if (!idDocKey.includes('/private-sensitive/id_doc/')) {
      return res.status(400).json({ error: 'Invalid Guest ID Proof storage key.' });
    }
    const allowedIdTypes = new Set(['aadhaar_masked', 'pan', 'passport', 'driving_license', 'voter_id', 'other']);
    const fallbackIdType = (
      allowedIdTypes.has(String(req.body?.idDocumentType || ''))
        ? req.body.idDocumentType
        : 'aadhaar_masked'
    ) as any;

    const maskOut = await runPlannerMemberIdMaskAndOcr({
      wedding,
      household: hh,
      member,
      rawStorageKey: idDocKey,
      fallbackIdDocType: fallbackIdType,
    });

    if (member.idDocKey && member.idDocKey !== maskOut.finalStorageKey) {
      await getStorageAdapter().deleteObject(member.idDocKey).catch(() => {});
    }
    member.idDocKey = maskOut.finalStorageKey;
    member.idDocUploadedAt = new Date();
    member.idDocumentType = maskOut.idDocumentType;
    member.idConsentAcceptedAt = new Date();
    member.idConsentVersion = 'planner-verified-v1';
    member.idConsentPurpose = 'hotel_checkin';
    hh.markModified('members');
    await hh.save();
    await markPendingUploadsAttached([idDocKey]);

    const hydratedHousehold = hydrateHouseholdIdFieldsForPlanner(hh, wedding);
    const allowPlainId = wedding.maskSensitiveIds === false;
    return res.json({
      household: hydratedHousehold,
      ocr: {
        maskedOnServer: maskOut.maskedOnServer,
        maskedLast4: maskOut.maskedLast4 || null,
        idDocumentType: maskOut.idDocumentType,
        holderName: member.idHolderName || null,
        dateOfBirth: member.idDateOfBirth || member.dateOfBirth || null,
        age: member.age ?? null,
        gender: member.gender || null,
        idNumber: allowPlainId ? safeDecryptWeddingIdNumber(member.idNumberEncrypted) || null : null,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message,
      ...(err.code ? { code: err.code } : {}),
    });
  }
});

router.delete('/weddings/:weddingId/households/:householdId/members/:memberId/id-proof', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await purgeMemberIdDocument({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      householdId: String(req.params.householdId),
      memberId: String(req.params.memberId),
      actorRole: 'planner',
      actorName: req.weddingUser!.name || 'Planner',
      actorId: req.weddingUser!.userId,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

router.get('/weddings/:weddingId/households/:householdId/members/:memberId/id-proof/preview', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const hh = await getHouseholdModel()
      .findOne({ _id: req.params.householdId, weddingId: wedding._id })
      .lean();
    if (!hh) return res.status(404).json({ error: 'Household not found.' });
    const member = (hh.members || []).find((m) => String(m._id) === String(req.params.memberId));
    if (!member?.idDocKey) return res.status(404).json({ error: 'Guest ID Proof not uploaded.' });

    assertValidWeddingStorageKey(member.idDocKey, {
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
    });

    const stream = await getStorageAdapter().getObjectStream(member.idDocKey);
    if (!stream) {
      return res.status(404).json({ error: 'Guest ID Proof file no longer exists in vault.' });
    }
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const rawBuffer = Buffer.concat(chunks);
    const ext = member.idDocKey.split('.').pop() || 'png';
    const watermarked = await buildWatermarkedIdAsset(
      rawBuffer,
      ext,
      `${wedding.title} · ${req.weddingUser!.name || 'Planner'} · HOTEL CHECK-IN ONLY`
    );
    res.setHeader('Content-Type', watermarked.contentType);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(watermarked.buffer);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Planner-Only 1-Click Hotel Check-In Pack ZIP (`GET /weddings/:weddingId/exports/hotel-pack`):
 * Bundles Hotel Rooming XLSX + per-room-named masked guest ID files + DPDP audit log (`HOTEL_PACK_EXPORTED`).
 */
router.get('/weddings/:weddingId/exports/hotel-pack', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    await streamPlannerHotelCheckInPackZip({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      actorUserId: req.weddingUser!.userId,
      actorName: req.weddingUser!.name,
      res,
    });
  } catch (err: any) {
    if (!res.headersSent) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  }
});

router.get('/weddings/:weddingId/exports/:exportType', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const rawExportType = String(req.params.exportType || '').trim();
    const allowedExportTypes: readonly WeddingExportType[] = [
      'caterer',
      'hotel',
      'pickup',
      'hamper',
      'rsvp_answers',
    ];
    if (!allowedExportTypes.includes(rawExportType as WeddingExportType)) {
      return res.status(400).json({ error: 'Unsupported operational export type.' });
    }
    const exportType = rawExportType as WeddingExportType;
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
    const rawDir = String(req.query.direction || '').trim().toLowerCase();
    const direction = rawDir === 'arrival' || rawDir === 'departure' ? rawDir : undefined;
    const file = await generateSafeOperationalExport({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      weddingSlug: wedding.subdomainSlug || undefined,
      venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
      exportType,
      format,
      ...(direction ? { direction } : {}),
    });
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(file.buffer);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/rooms/bulk', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await bulkGenerateHotelRooms({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      blocks: req.body.blocks || [],
    });
    return res.status(201).json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/rooms/bulk-range', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const b = req.body || {};
    const blocks = Array.isArray(b.blocks)
      ? b.blocks
      : [
          {
            hotelName: b.hotelName,
            wing: b.wing,
            floor: b.floor,
            unitType: b.unitType,
            roomType: b.roomType,
            startRoom: b.startRoom !== undefined ? Number(b.startRoom) : undefined,
            endRoom: b.endRoom !== undefined ? Number(b.endRoom) : undefined,
            startNumber: b.startNumber !== undefined ? Number(b.startNumber) : undefined,
            count: b.count !== undefined ? Number(b.count) : undefined,
            roomListText: b.roomListText,
            capacity: b.capacity !== undefined ? Number(b.capacity) : undefined,
            preferredSide: b.preferredSide,
            elderFriendly: Boolean(b.elderFriendly),
            earlyArrivalReserved: Boolean(b.earlyArrivalReserved),
          },
        ];
    const out = await bulkGenerateHotelRooms({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      blocks,
    });
    return res.status(201).json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/rooms/import-file', upload.single('file'), async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    if (!req.file?.buffer) {
      return res.status(400).json({ error: 'Upload an .xlsx or .csv rooming sheet file.' });
    }
    const out = await importRoomsFromFileBuffer({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      fileBuffer: req.file.buffer,
      fileName: req.file.originalname || 'rooms.csv',
      defaultHotelName: req.body?.defaultHotelName,
    });
    return res.status(201).json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/rooms/import-csv', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await importRoomsFromCsv({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      csvText: String(req.body?.csvText || ''),
      defaultHotelName: req.body?.defaultHotelName,
    });
    return res.status(201).json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/rooms/swap', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await swapAssignedRooms({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      roomIdA: req.body.roomIdA,
      roomIdB: req.body.roomIdB,
      actorUserId: req.weddingUser!.userId,
      actorName: req.weddingUser!.name,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/rooms/:roomId', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const body = req.body || {};
    const mappedVisibility =
      body.visibility === 'allocated' || body.visibility === 'draft_assigned'
        ? 'published'
        : body.visibility;
    const out = await assignOrUnassignRoom({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      roomId: String(req.params.roomId),
      ...('assignedHouseholdId' in body
        ? { assignedHouseholdId: body.assignedHouseholdId ? String(body.assignedHouseholdId) : null }
        : {}),
      visibility: mappedVisibility,
      expectedVersion: body.expectedVersion !== undefined ? Number(body.expectedVersion) : undefined,
      keyHandedOver: body.keyHandedOver !== undefined ? Boolean(body.keyHandedOver) : undefined,
      hamperPlaced: body.hamperPlaced !== undefined ? Boolean(body.hamperPlaced) : undefined,
      hamperStatus: body.hamperStatus,
      hamperTier: body.hamperTier,
      hamperNotes: body.hamperNotes,
      hotelName: body.hotelName,
      wing: body.wing,
      floor: body.floor !== undefined ? String(body.floor) : undefined,
      unitType: body.unitType,
      roomType: body.roomType,
      capacity: body.capacity !== undefined ? Number(body.capacity) : undefined,
      extraBedCount: body.extraBedCount !== undefined ? Number(body.extraBedCount) : undefined,
      isAccessible: body.isAccessible !== undefined ? Boolean(body.isAccessible) : undefined,
      elderFriendly: body.elderFriendly !== undefined ? Boolean(body.elderFriendly) : undefined,
      preferredSide: body.preferredSide,
      earlyArrivalReserved: body.earlyArrivalReserved !== undefined ? Boolean(body.earlyArrivalReserved) : undefined,
      lateCheckoutReserved: body.lateCheckoutReserved !== undefined ? Boolean(body.lateCheckoutReserved) : undefined,
      hostPreferenceNote: body.hostPreferenceNote,
      actorName: req.weddingUser!.name || 'Planner',
    });
    if (body.hamperStatus !== undefined || body.hamperPlaced !== undefined || body.hamperTier !== undefined || body.hamperNotes !== undefined) {
      await emitWeddingDomainEvent({
        agencyId: req.weddingUser!.agencyId,
        weddingId: String(req.params.weddingId),
        eventName: 'room.hamper_updated',
        audience: 'all',
        data: {
          roomId: String(req.params.roomId),
          hamperStatus: (out as any)?.room?.hamperStatus,
          hamperPlaced: Boolean((out as any)?.room?.hamperPlaced),
        },
      }).catch(() => {});
    }
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.delete('/weddings/:weddingId/rooms/:roomId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const room = await getRoomModel().findOneAndDelete({
      _id: req.params.roomId,
      weddingId: wedding._id,
      agencyId: wedding.agencyId,
    });
    if (!room) return res.status(404).json({ error: 'Room not found.' });
    if (room.assignedHouseholdId) {
      await getHouseholdModel().updateOne(
        { _id: room.assignedHouseholdId, weddingId: wedding._id, agencyId: wedding.agencyId },
        { $pull: { roomIds: room._id } }
      );
    }
    const prevHhId = room.assignedHouseholdId ? String(room.assignedHouseholdId) : undefined;
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'room.updated',
      audience: prevHhId ? 'household' : 'host',
      householdId: prevHhId,
      data: {
        roomId: String(room._id),
        roomNumber: room.roomNumber,
        deleted: true,
        assignedHouseholdId: null,
        prevHouseholdId: prevHhId || null,
      },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Planner',
        summary: `Deleted Room ${room.roomNumber}`,
        entityType: 'room',
        entityId: String(room._id),
        hostVisible: true,
      },
    }).catch(() => {});
    return res.json({ deleted: true, roomId: String(room._id) });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/pickups/queues', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const agencyId = String(wedding.agencyId);
    const direction = req.query.direction === 'departure' ? 'departure' : 'arrival';
    const [queues, batches] = await Promise.all([
      getPickupQueuesForWedding({
        agencyId,
        weddingId: String(wedding._id),
        direction,
      }),
      getTravelBatchModel()
        .find({ agencyId, weddingId: wedding._id, direction })
        .sort({ windowStart: 1 })
        .lean(),
    ]);
    return res.json({ ...queues, batches });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

const handleCreatePickupBatch = async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const b = req.body || {};
    const out = await createManualTravelBatch({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      batchLabel: b.batchLabel,
      direction: b.direction === 'departure' ? 'departure' : 'arrival',
      mode: b.mode,
      vehicleType: b.vehicleType,
      vehicleLabel: String(b.vehicleLabel || b.vehicleName || 'Wedding Cab'),
      vehiclePlate: b.vehiclePlate,
      capacity: b.capacity !== undefined ? Number(b.capacity) : undefined,
      driverName: b.driverName,
      driverPhoneE164: b.driverPhoneE164 || b.driverPhone,
      pickupGate: b.pickupGate,
      notes: b.notes,
      windowStart: b.windowStart,
      windowEnd: b.windowEnd,
      householdIds: Array.isArray(b.householdIds) ? b.householdIds.map(String) : undefined,
      actorName: req.weddingUser!.name || 'Planner',
    });
    return res.status(201).json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
};

const handleUpdatePickupBatch = async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const b = req.body || {};
    const out = await assignHouseholdsToTravelBatch({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      batchId: String(req.params.batchId),
      direction:
        b.direction === 'arrival' || b.direction === 'departure' ? b.direction : undefined,
      batchLabel: b.batchLabel,
      vehicleType: b.vehicleType,
      vehicleLabel: b.vehicleLabel,
      vehiclePlate: b.vehiclePlate,
      capacity: b.capacity !== undefined ? Number(b.capacity) : undefined,
      driverName: b.driverName,
      driverPhoneE164: b.driverPhoneE164 ?? b.driverPhone,
      pickupGate: b.pickupGate,
      notes: b.notes,
      windowStart: b.windowStart,
      windowEnd: b.windowEnd,
      status: b.status,
      addHouseholdIds: Array.isArray(b.addHouseholdIds) ? b.addHouseholdIds.map(String) : undefined,
      targetMemberId: b.memberId ? String(b.memberId) : undefined,
      removeHouseholdIds: Array.isArray(b.removeHouseholdIds) ? b.removeHouseholdIds.map(String) : undefined,
      actorName: req.weddingUser!.name || 'Planner',
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
};

const handleDeletePickupBatch = async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await deleteTravelBatch({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      batchId: String(req.params.batchId),
      actorName: req.weddingUser!.name || 'Planner',
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
};

router.post('/weddings/:weddingId/pickups', handleCreatePickupBatch);
router.post('/weddings/:weddingId/pickup-batches', handleCreatePickupBatch);
router.patch('/weddings/:weddingId/pickups/:batchId', handleUpdatePickupBatch);
router.patch('/weddings/:weddingId/pickup-batches/:batchId', handleUpdatePickupBatch);
router.delete('/weddings/:weddingId/pickups/:batchId', handleDeletePickupBatch);
router.delete('/weddings/:weddingId/pickup-batches/:batchId', handleDeletePickupBatch);

router.patch('/weddings/:weddingId/pickups/:batchId/status', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const allowed = ['scheduled', 'en_route', 'picked_up', 'dropped', 'reached_hotel', 'completed'] as const;
    const rawStatus = String(req.body?.status || 'scheduled');
    if (!allowed.includes(rawStatus as any)) {
      return res.status(400).json({ error: 'Invalid shuttle batch status.' });
    }
    const out = await updateTravelBatchStatus({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      batchId: String(req.params.batchId),
      status: rawStatus as (typeof allowed)[number],
      driverName: req.body.driverName,
      driverPhoneE164: req.body.driverPhoneE164,
      vehicleLabel: req.body.vehicleLabel,
      pickupGate: req.body.pickupGate,
      actorName: req.weddingUser!.name || 'Planner',
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/pickups/travel-manifest', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const agencyId = String(wedding.agencyId);
    const direction = req.query.direction === 'departure' ? 'departure' : 'arrival';
    const [manifest, batches] = await Promise.all([
      getUnifiedGuestTravelManifest({
        agencyId,
        weddingId: String(wedding._id),
        direction,
      }),
      getTravelBatchModel()
        .find({
          agencyId,
          weddingId: wedding._id,
          direction,
        })
        .sort({ windowStart: 1 })
        .lean(),
    ]);
    return res.json({ ...manifest, batches });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/households/:householdId/travel', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await updateHouseholdTravelByPlanner({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      householdId: String(req.params.householdId),
      needsPickup: req.body?.needsPickup,
      arrivalLeg: req.body?.arrivalLeg,
      departureLeg: req.body?.departureLeg,
      actorName: req.weddingUser!.name || 'Planner',
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/pickups/import-sample', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const csv = generateTravelBatchSampleCsv();
    const safeSlug = String(wedding?.subdomainSlug || 'wedding').replace(/[^a-zA-Z0-9_-]/g, '-');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}-vehicles-sample.csv"`);
    return res.send(`\uFEFF${csv}`);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/pickups/import-file', upload.single('file'), async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    if (!req.file?.buffer) {
      return res.status(400).json({ error: 'Upload an .xlsx or .csv vehicle sheet file.' });
    }
    const defaultDirection = req.body?.defaultDirection === 'departure' ? 'departure' : 'arrival';
    const out = await importTravelBatchesFromFileBuffer({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      fileBuffer: req.file.buffer,
      fileName: req.file.originalname || 'vehicles.csv',
      defaultDirection,
      actorName: req.weddingUser!.name || 'Planner',
    });
    return res.status(201).json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/pickups/reminders/preview', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await previewOrDispatchPickupWaba({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      mode: 'travel_reminder',
      direction: req.body?.direction === 'departure' ? 'departure' : 'arrival',
      householdIds: Array.isArray(req.body?.householdIds) ? req.body.householdIds.map(String) : undefined,
      customMessage: req.body?.customMessage,
      send: false,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/pickups/reminders/send', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await previewOrDispatchPickupWaba({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      mode: 'travel_reminder',
      direction: req.body?.direction === 'departure' ? 'departure' : 'arrival',
      householdIds: Array.isArray(req.body?.householdIds) ? req.body.householdIds.map(String) : undefined,
      customMessage: req.body?.customMessage,
      send: true,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/pickups/:batchId/send-driver-card', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await previewOrDispatchPickupWaba({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      mode: 'driver_card',
      batchId: String(req.params.batchId),
      householdIds: Array.isArray(req.body?.householdIds) ? req.body.householdIds.map(String) : undefined,
      customMessage: req.body?.customMessage,
      send: Boolean(req.body?.send),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

// [RETIRED-PHASE-1] Unused planner /crew-passes write endpoints removed in Section 4 cleanup.

router.post('/weddings/:weddingId/groups', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const rawFc = req.body.filterCriteria && typeof req.body.filterCriteria === 'object' ? { ...req.body.filterCriteria } : undefined;
    if (rawFc && (rawFc.functionGroupId || rawFc.inviteTierId)) {
      rawFc.functionGroupId = String(rawFc.functionGroupId || rawFc.inviteTierId).trim();
      delete rawFc.inviteTierId;
    }
    const group = await getGuestGroupModel().create({
      agencyId: req.weddingUser!.agencyId,
      weddingId: req.params.weddingId,
      name: req.body.name,
      description: req.body.description,
      kind: req.body.kind || 'static',
      householdIds: (req.body.householdIds || []).map((id: string) => new Types.ObjectId(id)),
      memberIds: (req.body.memberIds || []).map((id: string) => new Types.ObjectId(id)),
      filterCriteria: rawFc,
      createdByUserId: req.weddingUser!.userId,
    });
    return res.status(201).json({ group });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/messages/invites', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await queueWeddingInviteCampaign({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      householdIds: req.body.householdIds,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/messages/custom/preview', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const preview = await previewCustomGroupDispatch({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      audienceMode: req.body.audienceMode || 'household',
      messageTemplate: req.body.messageTemplate,
      groupId: req.body.groupId,
      adHocFilter: req.body.adHocFilter,
      householdIds: req.body.householdIds,
      ceremonyId: req.body.ceremonyId ? String(req.body.ceremonyId) : undefined,
      ceremonyGateMode: req.body.ceremonyGateMode,
    });
    return res.json(preview);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/messages/custom/send', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await queueCustomGroupDispatch({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      campaignId: req.body.campaignId || `cmp_${generateUrlToken(6)}`,
      campaignTitle: req.body.campaignTitle ? String(req.body.campaignTitle).trim() : undefined,
      pricingCategory: ['UTILITY', 'MARKETING', 'SERVICE'].includes(String(req.body.pricingCategory || '').toUpperCase())
        ? (String(req.body.pricingCategory).toUpperCase() as 'UTILITY' | 'MARKETING' | 'SERVICE')
        : undefined,
      audienceMode: req.body.audienceMode || 'household',
      messageTemplate: req.body.messageTemplate,
      groupId: req.body.groupId,
      adHocFilter: req.body.adHocFilter,
      householdIds: req.body.householdIds,
      ceremonyId: req.body.ceremonyId ? String(req.body.ceremonyId) : undefined,
      ceremonyGateMode: req.body.ceremonyGateMode,
      scheduledFor: req.body.scheduledFor ? new Date(req.body.scheduledFor) : undefined,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

function formatSafeWabaConfig(agency: { name?: string; wabaConfig?: any; wabaPool?: any[]; updatedAt?: Date }) {
  const wc = agency.wabaConfig || {};
  const currentMonth = getCurrentUtcMonthKey();
  const resolveMonthly = (m?: string, c?: number) => (m === currentMonth ? Number(c || 0) : 0);
  const decryptedToken = decryptSecret(typeof wc.accessToken === 'string' ? wc.accessToken : '');
  const primaryHb = wc.coExEnabled !== false ? computeCoexHeartbeat(wc.lastCoexActivityAt, agency.updatedAt) : { coexDaysSinceActivity: null, coexHeartbeatLevel: 'ok' as const };
  const pool = Array.isArray(agency.wabaPool)
    ? agency.wabaPool.map((p: any) => {
        const t = decryptSecret(typeof p.accessToken === 'string' ? p.accessToken : '');
        const hb = p.coExEnabled !== false ? computeCoexHeartbeat(p.lastCoexActivityAt, p.connectedAt) : { coexDaysSinceActivity: null, coexHeartbeatLevel: 'ok' as const };
        return {
          entryId: p.entryId,
          label: p.label,
          brandName: p.brandName || p.label,
          displayPhoneNumber: p.displayPhoneNumber || '',
          phoneNumberId: p.phoneNumberId || '',
          wabaId: p.wabaId || '',
          hasAccessToken: Boolean(t),
          accessTokenMask: t ? `••••${t.slice(-4)}` : '',
          coExEnabled: p.coExEnabled !== false,
          senderMode: p.senderMode || (p.coExEnabled === false ? 'dedicated_cloud_api' : 'host_coex'),
          portfolioMessagingLimit: p.portfolioMessagingLimit || 'TIER_250',
          verifiedName: p.verifiedName || null,
          pendingDisplayName: p.pendingDisplayName || null,
          nameStatus: p.nameStatus || null,
          newNameStatus: p.newNameStatus || null,
          connectionStatus: p.connectionStatus || 'connected',
          offboardedAt: p.offboardedAt || null,
          lastCoexActivityAt: p.lastCoexActivityAt || null,
          coexDaysSinceActivity: hb.coexDaysSinceActivity,
          coexHeartbeatLevel: hb.coexHeartbeatLevel,
          monthlyServiceReplyMonth: currentMonth,
          monthlyServiceReplyCount: resolveMonthly(p.monthlyServiceReplyMonth, p.monthlyServiceReplyCount),
          monthlyFreeServiceLimit: 1000,
          businessProfile: p.businessProfile || null,
          isDefault: Boolean(p.isDefault),
        };
      })
    : [];
  return {
    mode: wc.mode || 'platform_shared',
    brandName: wc.brandName || agency.name || 'Wedding Studio',
    displayPhoneNumber: wc.displayPhoneNumber || '',
    phoneNumberId: wc.phoneNumberId || '',
    wabaId: wc.wabaId || '',
    hasAccessToken: Boolean(decryptedToken),
    accessTokenMask: decryptedToken ? `••••${decryptedToken.slice(-4)}` : '',
    coExEnabled: wc.coExEnabled !== false,
    portfolioMessagingLimit: wc.portfolioMessagingLimit || 'TIER_250',
    portfolioNumericLimit: parsePortfolioTierNumericLimit(wc.portfolioMessagingLimit),
    verifiedName: wc.verifiedName || null,
    nameStatus: wc.nameStatus || null,
    newNameStatus: wc.newNameStatus || null,
    connectionStatus: wc.connectionStatus || 'connected',
    offboardedAt: wc.offboardedAt || null,
    lastCoexActivityAt: wc.lastCoexActivityAt || null,
    coexDaysSinceActivity: primaryHb.coexDaysSinceActivity,
    coexHeartbeatLevel: primaryHb.coexHeartbeatLevel,
    monthlyServiceReplyMonth: currentMonth,
    monthlyServiceReplyCount: resolveMonthly(wc.monthlyServiceReplyMonth, wc.monthlyServiceReplyCount),
    monthlyFreeServiceLimit: 1000,
    wabaPool: pool,
    metaAppId: process.env.META_APP_ID || null,
    metaConfigId:
      process.env.META_EMBEDDED_SIGNUP_CONFIG_ID ||
      process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_CONFIG_ID ||
      null,
    metaAppIdConfigured: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
  };
}

router.get('/waba-config', async (req: Request, res: Response) => {
  try {
    const agency = await getAgencyModel().findById(req.weddingUser!.agencyId).lean();
    if (!agency) return res.status(404).json({ error: 'Agency not found.' });
    return res.json(formatSafeWabaConfig(agency));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.patch('/waba-config', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const agency = await getAgencyModel().findById(req.weddingUser!.agencyId);
    if (!agency) return res.status(404).json({ error: 'Agency not found.' });
    const prevPhoneId = agency.wabaConfig?.phoneNumberId;
    const nextPhoneNumberId =
      req.body?.phoneNumberId !== undefined
        ? String(req.body.phoneNumberId).trim()
        : agency.wabaConfig?.phoneNumberId;
    await assertWeddingPhoneNumberIdAvailable({
      phoneNumberId: nextPhoneNumberId,
      currentAgencyId: String(agency._id),
      currentCoreTenantId: agency.coreTenantId ? String(agency.coreTenantId) : null,
    });
    const mode =
      req.body?.mode !== undefined
        ? req.body.mode === 'agency_waba'
          ? 'agency_waba'
          : 'platform_shared'
        : agency.wabaConfig?.mode || 'platform_shared';
    const nextTokenInput =
      typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
    const existingToken =
      typeof agency.wabaConfig?.accessToken === 'string' && agency.wabaConfig.accessToken.trim()
        ? encryptSecret(decryptSecret(agency.wabaConfig.accessToken)) || agency.wabaConfig.accessToken
        : undefined;
    const existingWaba = agency.wabaConfig || ({} as any);
    agency.wabaConfig = {
      ...existingWaba,
      mode,
      brandName:
        req.body?.brandName !== undefined
          ? String(req.body.brandName).trim()
          : existingWaba.brandName || agency.name,
      displayPhoneNumber:
        req.body?.displayPhoneNumber !== undefined
          ? String(req.body.displayPhoneNumber).trim()
          : existingWaba.displayPhoneNumber,
      phoneNumberId: nextPhoneNumberId,
      wabaId:
        req.body?.wabaId !== undefined
          ? String(req.body.wabaId).trim()
          : existingWaba.wabaId,
      accessToken: nextTokenInput ? encryptSecret(nextTokenInput) : existingToken,
      coExEnabled:
        req.body?.coExEnabled !== undefined
          ? Boolean(req.body.coExEnabled)
          : existingWaba.coExEnabled !== false,
    };
    agency.markModified('wabaConfig');
    await agency.save();
    await Promise.all([
      invalidateWeddingPhoneCache(prevPhoneId),
      invalidateWeddingPhoneCache(agency.wabaConfig.phoneNumberId),
    ]);
    await syncAgencyToCoreTenant(agency).catch(() => null);
    return res.json(formatSafeWabaConfig(agency));
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.get('/templates', async (req: Request, res: Response) => {
  try {
    const templates = await listWeddingTemplates(req.weddingUser!.agencyId);
    return res.json({ templates });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/templates/header-upload-url', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const mimeType = String(req.body?.mimeType || 'image/webp').trim().toLowerCase();
    if (!['image/webp', 'image/png', 'image/jpeg', 'image/jpg'].includes(mimeType)) {
      return res.status(400).json({ error: 'Only WEBP, PNG, or JPG header photos are supported.' });
    }
    const fileName = String(req.body?.fileName || 'template-header.webp').trim();
    const fileSizeBytes =
      req.body?.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined;
    const upload = await issuePresignedUploadUrl({
      agencyId: req.weddingUser!.agencyId,
      weddingId: req.weddingUser!.agencyId,
      category: 'custom_invite',
      fileName: `tpl-${fileName}`,
      mimeType,
      fileSizeBytes,
    });
    return res.json(upload);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/templates', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const rawCat = String(req.body?.category || 'UTILITY').toUpperCase();
    const category =
      rawCat === 'MARKETING' || rawCat === 'AUTHENTICATION' ? rawCat : 'UTILITY';
    const rawHeaderType = String(req.body?.headerType || 'NONE').toUpperCase();
    const headerType =
      rawHeaderType === 'IMAGE' ? 'IMAGE' : rawHeaderType === 'TEXT' ? 'TEXT' : 'NONE';
    let headerMediaKey = '';
    if (headerType === 'IMAGE' && req.body?.headerMediaKey) {
      headerMediaKey = assertValidWeddingStorageKey(String(req.body.headerMediaKey).trim(), {
        agencyId: req.weddingUser!.agencyId,
      });
    }
    const rawStatus = req.body?.status ? String(req.body.status).toUpperCase() : undefined;
    const status =
      rawStatus && ['DRAFT', 'PENDING_META', 'APPROVED', 'REJECTED'].includes(rawStatus)
        ? (rawStatus as 'DRAFT' | 'PENDING_META' | 'APPROVED' | 'REJECTED')
        : undefined;
    const template = await upsertWeddingTemplate({
      agencyId: req.weddingUser!.agencyId,
      id: req.body?.id ? String(req.body.id) : undefined,
      name: String(req.body?.name || req.body?.title || ''),
      title: String(req.body?.title || ''),
      category,
      status,
      submitToMeta: Boolean(req.body?.submitToMeta),
      language: req.body?.language ? String(req.body.language) : 'en',
      headerType,
      headerText: req.body?.headerText ? String(req.body.headerText) : '',
      headerMediaKey,
      attachPortalLink: req.body?.attachPortalLink !== false,
      body: String(req.body?.body || ''),
      footerText: req.body?.footerText ? String(req.body.footerText) : '',
      buttons: Array.isArray(req.body?.buttons) ? req.body.buttons : [],
    });
    return res.status(201).json({ template });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/templates/:templateId', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const out = await deleteWeddingTemplate(req.weddingUser!.agencyId, String(req.params.templateId));
    return res.json(out);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/templates/sync', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const out = await syncWeddingTemplatesWithMeta(req.weddingUser!.agencyId);
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/campaigns', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const campaigns = await listWeddingCampaigns({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
    });
    return res.json({ campaigns });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/campaigns/:campaignId', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const detail = await getWeddingCampaignDetail({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      campaignId: String(req.params.campaignId),
    });
    return res.json(detail);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/chats/timeline', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await getWeddingChatTimeline({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      householdId: req.query?.householdId ? String(req.query.householdId) : undefined,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/chats/send', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await sendWeddingDirectChatMessage({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      householdId: req.body.householdId ? String(req.body.householdId) : undefined,
      toPhoneE164: req.body.toPhoneE164 ? String(req.body.toPhoneE164) : undefined,
      text: String(req.body.text || ''),
      clientMessageId: req.body.clientMessageId ? String(req.body.clientMessageId) : undefined,
      senderName: req.weddingUser!.name || 'Planner Desk',
      isInternalNote: Boolean(req.body.isInternalNote),
      scheduledFor: req.body.scheduledFor ? new Date(req.body.scheduledFor) : undefined,
      templateName: req.body.templateName ? String(req.body.templateName) : undefined,
      templateVariables: Array.isArray(req.body.templateVariables)
        ? req.body.templateVariables.map((v: any) => String(v || ''))
        : undefined,
      replyToWamid: req.body.replyToWamid ? String(req.body.replyToWamid) : undefined,
      quotedText: req.body.quotedText ? String(req.body.quotedText) : undefined,
      quotedSender: req.body.quotedSender ? String(req.body.quotedSender) : undefined,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/chats/react', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const targetType = req.body?.targetType === 'outbound' ? 'outbound' : 'inbound';
    const out = await sendWeddingChatReaction({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      targetType,
      targetId: String(req.body?.targetId || ''),
      emoji: String(req.body?.emoji || ''),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/replies/:replyId/media', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const replyId = String(req.params.replyId || '').trim();
    if (!Types.ObjectId.isValid(replyId)) {
      return res.status(400).json({ error: 'Invalid reply ID.' });
    }
    const reply = await getInboundReplyModel()
      .findOne({
        _id: replyId,
        agencyId: wedding.agencyId,
        $or: [{ weddingId: wedding._id }, { weddingId: null }, { needsWeddingTag: true }],
      })
      .select('replyType mediaMeta fromPhoneE164')
      .lean();
    if (!reply) {
      return res.status(404).json({ error: 'Inbound message not found.' });
    }
    const mediaMeta = (reply as any).mediaMeta;
    if (!mediaMeta?.mediaId) {
      return res.status(404).json({
        code: 'MEDIA_NOT_AVAILABLE',
        error: 'Media file is unavailable for this message (WhatsApp retains media for ~14 days).',
      });
    }
    const agency = await getAgencyModel().findById(wedding.agencyId).lean();
    const effectiveWaba = resolveEffectiveWabaForWedding(agency, wedding);
    if (!effectiveWaba.accessToken) {
      return res.status(400).json({
        code: 'WABA_TOKEN_MISSING',
        error: 'WhatsApp Business access token is required to stream live media.',
      });
    }
    const media = await fetchWeddingChatMediaFromMeta({
      mediaId: String(mediaMeta.mediaId),
      accessToken: String(effectiveWaba.accessToken),
    });
    const safeFile = String(
      mediaMeta.fileName ||
        (reply.replyType === 'audio'
          ? 'voice-note.ogg'
          : reply.replyType === 'video'
          ? 'video.mp4'
          : reply.replyType === 'image'
          ? 'image.jpg'
          : 'attachment')
    ).replace(/[^a-zA-Z0-9._-]/g, '_');

    res.setHeader('Content-Type', media.mimeType || mediaMeta.mimeType || 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${safeFile}"`
    );
    return res.send(media.buffer);
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message || 'Unable to load WhatsApp media.',
      ...(err.code ? { code: err.code } : {}),
    });
  }
});

router.post('/weddings/:weddingId/households/:householdId/mark-read', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await markWeddingHouseholdRepliesRead({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      householdId: String(req.params.householdId),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/replies/unlinked-action', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const rawPhone = String(req.body?.fromPhoneE164 || '').trim();
    const defaultCountry = resolveCountryIso2((wedding as any).venueCountry);
    const normalizedPhone =
      normalizeToE164(rawPhone, defaultCountry) || normalizeToE164(rawPhone, 'IN') || rawPhone;
    if (!normalizedPhone) {
      return res.status(400).json({ error: 'Phone number is required.' });
    }
    const action = String(req.body?.action || 'mark_read').toLowerCase();
    const last10 = normalizedPhone.replace(/\D/g, '').slice(-10);
    const phoneMatch = last10
      ? { $or: [{ fromPhoneE164: normalizedPhone }, { fromPhoneE164: { $regex: `${last10}$` } }] }
      : { fromPhoneE164: normalizedPhone };
    const updateSet: Record<string, any> =
      action === 'reopen'
        ? { reviewStatus: 'unreviewed', isUnlinkedNumber: true }
        : action === 'resolve'
        ? { reviewStatus: 'dismissed', isUnlinkedNumber: false }
        : { reviewStatus: 'dismissed' };
    const result = await getInboundReplyModel().updateMany(
      {
        agencyId: wedding.agencyId,
        $and: [
          phoneMatch,
          {
            $or: [
              { weddingId: wedding._id },
              { weddingId: null },
              { weddingId: { $exists: false } },
              { needsWeddingTag: true },
            ],
          },
        ],
      },
      { $set: updateSet }
    );
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'chat.message_updated',
      audience: 'planner',
      data: { unlinkedPhone: normalizedPhone, action },
    }).catch(() => null);
    return res.json({ ok: true, action, updatedCount: result.modifiedCount || 0 });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/replies/assign-wedding', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const targetWeddingId = String(req.body?.targetWeddingId || '').trim();
    if (!Types.ObjectId.isValid(targetWeddingId)) {
      return res.status(400).json({ error: 'Valid target wedding ID is required.' });
    }
    const targetWedding = await getWeddingModelDef()
      .findOne({ _id: targetWeddingId, agencyId: wedding.agencyId })
      .lean();
    if (
      !targetWedding ||
      !canUserAccessWedding(req.weddingUser!, String(targetWedding.agencyId), String(targetWedding._id))
    ) {
      return res.status(404).json({ error: 'Target wedding not found or outside access scope.' });
    }

    const rawPhone = String(req.body?.fromPhoneE164 || '').trim();
    const defaultCountry = resolveCountryIso2((targetWedding as any).venueCountry || wedding.venueCountry);
    const normalizedPhone =
      normalizeToE164(rawPhone, defaultCountry) || normalizeToE164(rawPhone, 'IN') || rawPhone;
    if (!normalizedPhone) {
      return res.status(400).json({ error: 'Phone number is required.' });
    }

    const last10 = normalizedPhone.replace(/\D/g, '').slice(-10);
    const phoneMatch = last10
      ? { $or: [{ fromPhoneE164: normalizedPhone }, { fromPhoneE164: { $regex: `${last10}$` } }] }
      : { fromPhoneE164: normalizedPhone };
    const hhPhoneMatch = last10
      ? {
          $or: [
            { primaryPhoneE164: normalizedPhone },
            { primaryPhoneE164: { $regex: `${last10}$` } },
            { 'members.phoneE164': normalizedPhone },
            { 'members.phoneE164': { $regex: `${last10}$` } },
          ],
        }
      : { $or: [{ primaryPhoneE164: normalizedPhone }, { 'members.phoneE164': normalizedPhone }] };

    const matchedHh = await getHouseholdModel()
      .findOne({ weddingId: targetWedding._id, ...hhPhoneMatch })
      .select('_id')
      .lean();

    const existingOldReplies = await getInboundReplyModel()
      .find({
        agencyId: wedding.agencyId,
        $and: [
          phoneMatch,
          {
            $or: [
              { weddingId: wedding._id },
              { weddingId: null },
              { weddingId: { $exists: false } },
              { needsWeddingTag: true },
            ],
          },
        ],
      })
      .select('householdId')
      .lean();
    const oldHhIds = Array.from(
      new Set(existingOldReplies.map((r: any) => (r.householdId ? String(r.householdId) : '')).filter(Boolean))
    );

    const updateDoc: Record<string, any> = {
      $set: {
        weddingId: targetWedding._id,
        needsWeddingTag: false,
        ...(matchedHh ? { householdId: matchedHh._id, isUnlinkedNumber: false } : { isUnlinkedNumber: true }),
      },
      ...(!matchedHh ? { $unset: { householdId: '' } } : {}),
    };

    const result = await getInboundReplyModel().updateMany(
      {
        agencyId: wedding.agencyId,
        $and: [
          phoneMatch,
          {
            $or: [
              { weddingId: wedding._id },
              { weddingId: null },
              { weddingId: { $exists: false } },
              { needsWeddingTag: true },
            ],
          },
        ],
      },
      updateDoc
    );

    if (oldHhIds.length > 0 && String(targetWedding._id) !== String(wedding._id)) {
      for (const oldHhId of oldHhIds) {
        const remainingForOldHh = await getInboundReplyModel().exists({
          agencyId: wedding.agencyId,
          weddingId: wedding._id,
          householdId: oldHhId,
          reviewStatus: { $in: ['unreviewed', 'new', 'needs_follow_up'] },
        });
        if (!remainingForOldHh) {
          await getHouseholdModel()
            .updateOne({ _id: oldHhId, weddingId: wedding._id }, { $set: { hasUnreviewedReply: false } })
            .catch(() => null);
        }
      }
    }
    if (matchedHh) {
      const hasNewOnTarget = await getInboundReplyModel().exists({
        agencyId: wedding.agencyId,
        weddingId: targetWedding._id,
        householdId: matchedHh._id,
        reviewStatus: { $in: ['unreviewed', 'new', 'needs_follow_up'] },
      });
      await getHouseholdModel()
        .updateOne(
          { _id: matchedHh._id, weddingId: targetWedding._id },
          { $set: { hasUnreviewedReply: Boolean(hasNewOnTarget) } }
        )
        .catch(() => null);
    }

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'chat.message_updated',
      audience: 'planner',
      data: { assignedWeddingId: String(targetWedding._id), fromPhoneE164: normalizedPhone },
    }).catch(() => null);
    if (String(targetWedding._id) !== String(wedding._id)) {
      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(targetWedding._id),
        eventName: 'chat.message_updated',
        audience: 'planner',
        data: { assignedWeddingId: String(targetWedding._id), fromPhoneE164: normalizedPhone },
      }).catch(() => null);
    }

    return res.json({
      ok: true,
      assignedWeddingId: String(targetWedding._id),
      linkedHouseholdId: matchedHh ? String(matchedHh._id) : null,
      updatedCount: result.modifiedCount || 0,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Link an unlisted WhatsApp sender phone directly to an existing Household OR create a new Household
 * from WeddingFamilyDrawer, retroactively attaching all inbound replies & messages from that phone.
 */
router.post('/weddings/:weddingId/replies/link-household', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const rawPhone = String(req.body?.fromPhoneE164 || '').trim();
    const defaultCountry = resolveCountryIso2((wedding as any).venueCountry);
    const normalizedPhone =
      normalizeToE164(rawPhone, defaultCountry) || normalizeToE164(rawPhone, 'IN') || rawPhone;
    if (!normalizedPhone) {
      return res.status(400).json({ error: 'Phone number is required.' });
    }
    const mode = String(req.body?.mode || 'link').toLowerCase();
    const Household = getHouseholdModel();
    const InboundReply = getInboundReplyModel();
    const MessageJob = getMessageJobModel();
    const publicCeremonies = await getCeremonyModel()
      .find({ weddingId: wedding._id, isPrivate: { $ne: true } })
      .select('_id')
      .lean();
    const defaultCeremonyIds = publicCeremonies.map((c: any) => c._id as Types.ObjectId);
    const buildPendingRsvps = () =>
      defaultCeremonyIds.map((cid) => ({ ceremonyId: cid, status: 'pending' as const }));

    let household: any = null;
    if (mode === 'create') {
      const householdName = String(req.body?.householdName || '').trim();
      if (!householdName) {
        return res.status(400).json({ error: 'Family / Household name is required.' });
      }
      const memberName = String(req.body?.memberName || householdName).trim();
      const side = ['bride', 'groom', 'both'].includes(String(req.body?.side))
        ? String(req.body.side)
        : 'both';
      const guestOrigin = ['local', 'outstation', 'nri'].includes(String(req.body?.guestOrigin))
        ? String(req.body.guestOrigin)
        : wedding.weddingMode === 'local'
        ? 'local'
        : 'outstation';

      household = await Household.findOne({
        weddingId: wedding._id,
        primaryPhoneE164: normalizedPhone,
      });
      if (!household) {
        const defaultDiet = wedding.rsvpConfig?.dietaryOptions?.[0]?.label || 'Veg';
        household = await Household.create({
          agencyId: wedding.agencyId,
          weddingId: wedding._id,
          householdName,
          salutation: String(req.body?.salutation || 'Dear').trim() || 'Dear',
          side,
          guestOrigin,
          needsRoom: guestOrigin === 'local' ? 'not_needed' : 'unknown',
          needsPickup: guestOrigin === 'local' ? 'not_needed' : 'unknown',
          primaryPhoneE164: normalizedPhone,
          accessToken: generateUrlToken(16),
          familyInviteCode: `FAM-${generateUrlToken(3).toUpperCase().slice(0, 4)}`,
          rsvpStatus: 'pending',
          lastInboundAt: new Date(),
          members: [
            {
              fullName: memberName,
              salutation: String(req.body?.salutation || 'Dear').trim() || 'Dear',
              phoneE164: normalizedPhone,
              whatsappRecipient: true,
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: defaultCeremonyIds,
              ceremonyRsvps: buildPendingRsvps(),
              dietaryTags: [defaultDiet],
              accessibilityTags: [],
              travelLegs: [],
            },
          ],
        });
      }
    } else {
      const targetId = String(req.body?.householdId || '').trim();
      if (!targetId || !Types.ObjectId.isValid(targetId)) {
        return res.status(400).json({ error: 'Select an existing household to link.' });
      }
      household = await Household.findOne({ _id: targetId, weddingId: wedding._id });
      if (!household) {
        return res.status(404).json({ error: 'Household not found in this wedding.' });
      }
      const alreadyHasPhone =
        household.primaryPhoneE164 === normalizedPhone ||
        (household.members || []).some((m: any) => m.phoneE164 === normalizedPhone);
      if (!alreadyHasPhone && req.body?.addAsMember !== false) {
        if (household.members.length >= 30) {
          return res.status(400).json({ error: 'Maximum 30 members per household reached.' });
        }
        const defaultDiet = wedding.rsvpConfig?.dietaryOptions?.[0]?.label || 'Veg';
        const baseCeremonyIds: Types.ObjectId[] = household.members?.[0]?.invitedCeremonyIds?.length
          ? household.members[0].invitedCeremonyIds
          : defaultCeremonyIds;
        household.members.push({
          _id: new Types.ObjectId(),
          fullName: String(req.body?.memberName || `Family Member (${normalizedPhone.slice(-4)})`).trim(),
          phoneE164: normalizedPhone,
          whatsappRecipient: true,
          isPrimary: false,
          ageGroup: 'adult',
          invitedCeremonyIds: baseCeremonyIds,
          ceremonyRsvps: baseCeremonyIds.map((cid) => ({ ceremonyId: cid, status: 'pending' as const })),
          dietaryTags: [defaultDiet],
          accessibilityTags: [],
          travelLegs: [],
        } as any);
        if (household.members.length > (household.invitedSeatCap || 1)) {
          household.invitedSeatCap = Math.min(30, household.members.length);
          household.maxMembersCap = household.invitedSeatCap;
          if (
            (household.inviteScope === 'individual' && household.invitedSeatCap > 1) ||
            (household.inviteScope === 'couple' && household.invitedSeatCap > 2)
          ) {
            household.inviteScope = 'named_only';
          }
        }
      }
      household.lastInboundAt = new Date();
      await household.save();
    }

    const last10 = normalizedPhone.replace(/\D/g, '').slice(-10);
    await syncHouseholdRecipientsToContacts(
      {
        _id: wedding._id,
        agencyId: wedding.agencyId,
        title: wedding.title,
        isDemo: wedding.isDemo,
        venueCountry: wedding.venueCountry,
      },
      household.toObject()
    ).catch(() => null);
    const phoneMatch = last10
      ? { $or: [{ fromPhoneE164: normalizedPhone }, { fromPhoneE164: { $regex: `${last10}$` } }] }
      : { fromPhoneE164: normalizedPhone };

    await Promise.all([
      InboundReply.updateMany(
        {
          agencyId: wedding.agencyId,
          $and: [
            phoneMatch,
            {
              $or: [
                { weddingId: wedding._id },
                { weddingId: null },
                { weddingId: { $exists: false } },
                { needsWeddingTag: true },
              ],
            },
          ],
        },
        {
          $set: {
            weddingId: wedding._id,
            householdId: household._id,
            isUnlinkedNumber: false,
            needsWeddingTag: false,
          },
        }
      ),
      MessageJob.updateMany(
        {
          agencyId: wedding.agencyId,
          weddingId: wedding._id,
          householdId: { $exists: false },
          recipientPhoneE164: normalizedPhone,
        },
        { $set: { householdId: household._id } }
      ),
    ]);

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'chat.message_updated',
      audience: 'planner',
      data: { householdId: String(household._id), linkedPhone: normalizedPhone },
    }).catch(() => null);

    return res.status(mode === 'create' ? 201 : 200).json({
      linked: true,
      mode,
      household,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/households/:householdId/chat-meta', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await updateWeddingChatMeta({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      householdId: String(req.params.householdId),
      deskTag: req.body.deskTag,
      resolved: req.body.resolved,
      chatPinned: req.body.chatPinned,
      chatSnoozedUntil: req.body.chatSnoozedUntil,
      notes: req.body.notes,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/households/:householdId/mark-unread', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await markWeddingHouseholdUnread({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      householdId: String(req.params.householdId),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post(
  '/weddings/:weddingId/chats/ai-draft',
  weddingChatAiDraftLimiter,
  async (req: Request, res: Response) => {
    try {
      const wedding = await loadPlannerScopedWedding(req);
      const rawMode = String(req.body?.mode || 'polish').trim() as WeddingChatAiDraftMode;
      const allowedModes: WeddingChatAiDraftMode[] = [
        'polish',
        'warm',
        'concise',
        'hindi_hinglish',
        'magic_reply',
      ];
      if (!allowedModes.includes(rawMode)) {
        return res.status(400).json({ error: 'Invalid AI draft mode.' });
      }
      const out = await generateWeddingChatAiDraft({
        weddingTitle: wedding.title,
        familyName: String(req.body?.familyName || 'Guest Family'),
        draftText: req.body?.draftText ? String(req.body.draftText) : undefined,
        recentMessages: Array.isArray(req.body?.recentMessages)
          ? req.body.recentMessages.slice(-8)
          : [],
        mode: rawMode,
      });
      return res.json(out);
    } catch (err: any) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  }
);

router.get('/weddings/:weddingId/chats/scheduled', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await listScheduledWeddingMessages({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      householdId: req.query.householdId ? String(req.query.householdId) : undefined,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/chats/scheduled/:jobId', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await cancelScheduledWeddingMessage({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      jobId: String(req.params.jobId),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/chats/forward', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await forwardWeddingChatMessage({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      sourceText: String(req.body?.sourceText || ''),
      targetHouseholdId: req.body?.targetHouseholdId ? String(req.body.targetHouseholdId) : undefined,
      targetPhoneE164: req.body?.targetPhoneE164 ? String(req.body.targetPhoneE164) : undefined,
      senderName: req.weddingUser!.name || 'Planner Desk',
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/chats/remove-item', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const rawType = String(req.body?.itemType || '');
    if (!['internal_note', 'outbound', 'inbound'].includes(rawType)) {
      return res.status(400).json({ error: 'Invalid chat item type.' });
    }
    const out = await removeWeddingChatItem({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      itemType: rawType as 'internal_note' | 'outbound' | 'inbound',
      itemId: String(req.body?.itemId || ''),
      householdId: req.body?.householdId ? String(req.body.householdId) : undefined,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/chats/snippets', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await listWeddingChatSnippets({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/chats/snippets', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await createWeddingChatSnippet({
      agencyId: req.weddingUser!.agencyId,
      weddingId: req.body?.scope === 'agency' ? undefined : String(req.params.weddingId),
      title: String(req.body?.title || ''),
      shortcut: String(req.body?.shortcut || ''),
      body: String(req.body?.body || ''),
      category: req.body?.category ? String(req.body.category) : undefined,
      createdByUserId: req.weddingUser!.userId,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/chats/snippets/:snippetId', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await deleteWeddingChatSnippet({
      agencyId: req.weddingUser!.agencyId,
      snippetId: String(req.params.snippetId),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/replies/triage', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await getPlannerReplyTriage({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/replies/:replyId/apply', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const rawRsvpMode = String(req.body?.mode || 'attending').trim().toLowerCase();
    const safeRsvpMode = (
      rawRsvpMode === 'maybe' || rawRsvpMode === 'declined' ? rawRsvpMode : 'attending'
    ) as 'attending' | 'maybe' | 'declined';
    const out = await applyInboundReplyToOfficialRsvp({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      replyId: String(req.params.replyId),
      householdId: String(req.body.householdId),
      mode: safeRsvpMode,
      plannerUserId: req.weddingUser!.userId,
      memberUpdates: req.body.memberUpdates,
      notes: req.body.notes,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// Retired in Phase 1 (backup: backup/moments-future-scope): memories/zip, archive/*, memories/publish, media moderation, games*.

router.post('/weddings/:weddingId/upload-url', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const out = await issuePresignedUploadUrl({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      category: req.body.category || 'bts_media',
      fileName: req.body.fileName || 'upload.bin',
      mimeType: req.body.mimeType || 'application/octet-stream',
      fileSizeBytes:
        req.body.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

// ---------------------------------------------------------------------------
// Phase 1 Streamlined Core Routes: Walk-In, Caterer Link, Slice H1 3-Mode Hero, Permits, Guest Issues
// ---------------------------------------------------------------------------

async function handlePlannerWalkIn(req: Request, res: Response) {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ceremonies = await getCeremonyModel().find({ weddingId: wedding._id }).sort({ sortOrder: 1 }).lean();
    const Household = getHouseholdModel();
    const mode = req.body?.mode === 'add_plus_one' ? 'add_plus_one' : 'new_walk_in';
    const fullName = String(req.body?.fullName || req.body?.householdName || '').trim();
    if (!fullName) {
      return res.status(400).json({ error: 'Guest name is required for Quick Walk-In.' });
    }

    const countryIso = resolveCountryIso2(wedding.venueCountry);
    const rawPhone = String(req.body?.phoneE164 || '').trim();
    let phoneE164 = '';
    if (rawPhone) {
      const normalized = normalizeToE164(rawPhone, countryIso);
      if (!normalized) {
        return res.status(400).json({ error: 'Invalid WhatsApp phone number.' });
      }
      phoneE164 = normalized;
    }

    const validCeremonySet = new Set(ceremonies.map((c: any) => String(c._id)));
    const reqCeremonyIds: Types.ObjectId[] = Array.isArray(req.body?.ceremonyIds)
      ? req.body.ceremonyIds
          .map((id: any) => String(id))
          .filter((id: string) => validCeremonySet.has(id))
          .map((id: string) => new Types.ObjectId(id))
      : [];
    const targetCeremonyIds =
      reqCeremonyIds.length > 0
        ? reqCeremonyIds
        : wedding.activeCeremonyId && validCeremonySet.has(String(wedding.activeCeremonyId))
        ? [new Types.ObjectId(String(wedding.activeCeremonyId))]
        : ceremonies.map((c: any) => c._id);

    const dietaryTags = Array.isArray(req.body?.dietaryTags)
      ? req.body.dietaryTags.map((d: any) => String(d).trim()).filter(Boolean)
      : ['Vegetarian'];
    const relationLabel = String(req.body?.relationLabel || 'Walk-In +1').trim().slice(0, 60);
    const parsedAge =
      req.body?.age !== undefined && req.body?.age !== '' && Number.isFinite(Number(req.body.age))
        ? Math.max(0, Math.min(120, Math.round(Number(req.body.age))))
        : undefined;
    const ageGroup: 'adult' | 'child' | 'elder' =
      ['adult', 'child', 'elder'].includes(String(req.body?.ageGroup || ''))
        ? req.body.ageGroup
        : parsedAge !== undefined && parsedAge <= 12
        ? 'child'
        : parsedAge !== undefined && parsedAge >= 60
        ? 'elder'
        : 'adult';

    let savedHh: any;

    if (mode === 'add_plus_one') {
      const householdId = String(req.body?.householdId || '').trim();
      if (!Types.ObjectId.isValid(householdId)) {
        return res.status(400).json({ error: 'Valid householdId is required to add on-spot +1.' });
      }
      const hh = await Household.findOne({ _id: householdId, weddingId: wedding._id });
      if (!hh) return res.status(404).json({ error: 'Household not found.' });
      if (hh.members.length >= 30) {
        return res.status(400).json({ error: 'Maximum 30 members per household reached.' });
      }
      const baseInvites =
        hh.members[0]?.invitedCeremonyIds?.length ? hh.members[0].invitedCeremonyIds : targetCeremonyIds;
      const targetSet = new Set(targetCeremonyIds.map((id) => String(id)));
      const mergedInvites = Array.from(
        new Map<string, Types.ObjectId>(
          [...baseInvites, ...targetCeremonyIds].map((id) => [String(id), id])
        ).values()
      );
      hh.members.push({
        _id: new Types.ObjectId(),
        fullName,
        salutation: String(req.body?.salutation || 'Ji').trim() || 'Ji',
        relationLabel,
        age: parsedAge,
        ageGroup,
        ...(phoneE164 ? { phoneE164 } : {}),
        whatsappRecipient: Boolean(phoneE164),
        isPrimary: false,
        isPlusOne: true,
        invitedCeremonyIds: mergedInvites,
        ceremonyRsvps: mergedInvites.map((cid) => ({
          ceremonyId: cid,
          status: targetSet.has(String(cid)) ? 'attending' : 'pending',
        })),
        dietaryTags,
        accessibilityNeeds: [],
        travelLegs: [],
      } as any);
      if (hh.members.length > (hh.invitedSeatCap || 1)) {
        hh.invitedSeatCap = Math.min(30, hh.members.length);
        hh.maxMembersCap = hh.invitedSeatCap;
      }
      hh.elderlyFlag = hh.members.some((m: any) => m.ageGroup === 'elder');
      recomputeHouseholdRsvpStatusFromMembers(hh);
      await hh.save();
      savedHh = hh;
    } else {
      if (phoneE164) {
        const dup = await Household.findOne({ weddingId: wedding._id, primaryPhoneE164: phoneE164 })
          .select('_id householdName')
          .lean();
        if (dup) {
          return res.status(409).json({
            error: `A household (${dup.householdName}) already uses this phone. Use "+1 to Existing Family" mode instead.`,
          });
        }
      }
      const cleanHouseholdName = String(req.body?.householdName || fullName).trim();
      const customTags = Array.from(
        new Set([
          'walk_in',
          ...(Array.isArray(req.body?.customTags)
            ? req.body.customTags.map((t: any) => String(t).trim()).filter(Boolean)
            : []),
        ])
      ).slice(0, 12);
      let familyInviteCode = generateFamilyInviteCode(cleanHouseholdName);
      for (let i = 0; i < 6; i++) {
        const exists = await Household.findOne({ weddingId: wedding._id, familyInviteCode })
          .select('_id')
          .lean();
        if (!exists) break;
        familyInviteCode = generateFamilyInviteCode(cleanHouseholdName);
      }
      const tokenBase = cleanHouseholdName.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 10) || 'walkin';
      savedHh = await Household.create({
        agencyId: wedding.agencyId,
        weddingId: wedding._id,
        householdName: cleanHouseholdName,
        isIndividualGuest: true,
        salutation: String(req.body?.salutation || 'Ji').trim() || 'Ji',
        accessToken: `${tokenBase}-${generateUrlToken(8).toLowerCase()}`,
        familyInviteCode,
        momentsViewerCode: generateMomentsViewerCode(cleanHouseholdName),
        inviteScope: 'individual',
        invitedSeatCap: 1,
        maxMembersCap: 1,
        customTags,
        side: ['bride', 'groom', 'both'].includes(String(req.body?.side || ''))
          ? req.body.side
          : 'both',
        guestOrigin: ['local', 'outstation', 'nri'].includes(String(req.body?.guestOrigin || ''))
          ? req.body.guestOrigin
          : 'local',
        primaryPhoneE164: phoneE164,
        rsvpStatus: 'confirmed',
        inviteStatus: 'opened',
        members: [
          {
            fullName,
            salutation: String(req.body?.salutation || 'Ji').trim() || 'Ji',
            relationLabel: 'Walk-In Guest',
            age: parsedAge,
            ageGroup,
            ...(phoneE164 ? { phoneE164 } : {}),
            whatsappRecipient: Boolean(phoneE164),
            isPrimary: true,
            isPlusOne: false,
            invitedCeremonyIds: targetCeremonyIds,
            ceremonyRsvps: targetCeremonyIds.map((cid) => ({
              ceremonyId: cid,
              status: 'attending',
            })),
            dietaryTags,
            accessibilityNeeds: [],
            travelLegs: [],
          },
        ],
        elderlyFlag: ageGroup === 'elder',
      });
    }

    await syncHouseholdRecipientsToContacts(
      {
        _id: wedding._id,
        agencyId: wedding.agencyId,
        title: wedding.title,
        isDemo: wedding.isDemo,
        venueCountry: wedding.venueCountry,
      },
      savedHh.toObject()
    ).catch(() => null);

    const catering = await computeWeddingCateringSummary(String(wedding._id));
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'all',
      householdId: String(savedHh._id),
      data: { householdId: String(savedHh._id), action: `walk_in_${mode}` },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name,
        summary: `Added walk-in guest "${fullName}" to "${savedHh.householdName}"`,
        entityType: 'household',
        entityId: String(savedHh._id),
        hostVisible: true,
      },
    }).catch(() => null);

    return res.status(201).json({ household: savedHh, catering });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
}

router.post('/weddings/:weddingId/households/walk-in', handlePlannerWalkIn);
router.post('/weddings/:weddingId/walk-in', handlePlannerWalkIn);

router.post('/weddings/:weddingId/caterer-link', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    if (typeof req.body?.enabled === 'boolean') {
      wedding.catererLinkEnabled = req.body.enabled;
    } else if (!wedding.catererLinkEnabled) {
      wedding.catererLinkEnabled = true;
    }
    if (req.body?.rotateToken === true || !wedding.catererLinkToken) {
      wedding.catererLinkToken = generateUrlToken(24);
    }
    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => {});
    return res.json({
      enabled: Boolean(wedding.catererLinkEnabled),
      token: wedding.catererLinkToken,
      sharePath: `/weds/${wedding.subdomainSlug}/caterer?t=${encodeURIComponent(
        wedding.catererLinkToken || ''
      )}`,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/households/:householdId/reset-initial-rsvp', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const hh = await getHouseholdModel().findOne({
      _id: req.params.householdId,
      weddingId: wedding._id,
    });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });
    hh.rsvpStatus = 'pending';
    hh.initialRsvpSubmittedAt = null;
    hh.rsvpSubmittedByName = undefined;
    hh.rsvpSubmittedByMemberId = undefined;
    hh.declineBlessingNote = undefined;
    for (const m of hh.members || []) {
      const invited = Array.isArray(m.invitedCeremonyIds) ? m.invitedCeremonyIds : [];
      m.ceremonyRsvps = invited.map((cid) => ({ ceremonyId: cid, status: 'pending' as const }));
    }
    await hh.save();
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'all',
      householdId: String(hh._id),
      data: { householdId: String(hh._id), action: 'reset_initial_rsvp' },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name,
        summary: `Reset initial one-shot RSVP link for "${hh.householdName}"`,
        entityType: 'household',
        entityId: String(hh._id),
        hostVisible: false,
      },
    }).catch(() => {});
    return res.json({ ok: true, household: hh });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

function collectHeroKeys(weddingLike: any): Set<string> {
  const keys = new Set<string>();
  const add = (k?: string | null) => {
    const clean = String(k || '').trim();
    if (clean) keys.add(clean);
  };
  add(weddingLike?.inviteHeroVideo?.storageKey);
  add(weddingLike?.inviteHeroVideo?.posterStorageKey);
  for (const s of weddingLike?.inviteHeroSlides || []) add(s?.storageKey);
  for (const ov of weddingLike?.inviteHeroOverrides || []) {
    add(ov?.video?.storageKey);
    add(ov?.video?.posterStorageKey);
    for (const s of ov?.slides || []) add(s?.storageKey);
  }
  add(weddingLike?.inviteHeroHostDraft?.video?.storageKey);
  add(weddingLike?.inviteHeroHostDraft?.video?.posterStorageKey);
  for (const s of weddingLike?.inviteHeroHostDraft?.slides || []) add(s?.storageKey);
  add(weddingLike?.customInviteMedia?.storageKey);
  return keys;
}

router.post('/weddings/:weddingId/invite-hero/upload-url', async (req: Request, res: Response) => {
  try {
    await loadPlannerScopedWedding(req);
    const kind = String(req.body?.kind || req.body?.category || '').trim();
    if (
      kind !== 'invite_hero_video' &&
      kind !== 'invite_hero_poster' &&
      kind !== 'invite_hero_slide'
    ) {
      return res.status(400).json({
        error: 'Invalid kind. Must be invite_hero_video, invite_hero_poster, or invite_hero_slide.',
      });
    }
    const out = await issuePresignedUploadUrl({
      agencyId: req.weddingUser!.agencyId,
      weddingId: String(req.params.weddingId),
      category: kind,
      fileName: String(req.body?.fileName || (kind === 'invite_hero_video' ? 'hero.mp4' : 'hero.webp')),
      mimeType: String(req.body?.mimeType || (kind === 'invite_hero_video' ? 'video/mp4' : 'image/webp')),
      fileSizeBytes:
        req.body?.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.patch('/weddings/:weddingId/invite-hero', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const storage = getStorageAdapter();
    const oldKeys = collectHeroKeys(wedding);
    const scope = { agencyId: String(wedding.agencyId), weddingId: String(wedding._id) };

    const validateHeroAsset = async (
      storageKey: string,
      maxBytes: number,
      kind: 'video' | 'image'
    ) => {
      assertValidWeddingStorageKey(storageKey, scope);
      const head = await storage.headObject(storageKey);
      if (!head.exists) {
        const err: any = new Error(`Uploaded hero asset not found in storage: ${storageKey}`);
        err.status = 400;
        err.code = 'HERO_ASSET_NOT_FOUND';
        throw err;
      }
      if (head.contentLength && head.contentLength > maxBytes) {
        const err: any = new Error(`Hero asset exceeds max allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`);
        err.status = 400;
        err.code = 'HERO_ASSET_TOO_LARGE';
        throw err;
      }
      if (head.contentType) {
        const ct = head.contentType.toLowerCase();
        if (kind === 'video' && !ct.startsWith('video/mp4')) {
          const err: any = new Error('Hero video must be video/mp4.');
          err.status = 400;
          err.code = 'INVALID_HERO_MIME';
          throw err;
        }
        if (kind === 'image' && !ct.startsWith('image/')) {
          const err: any = new Error('Hero poster/slide must be an image (WebP/PNG/JPEG).');
          err.status = 400;
          err.code = 'INVALID_HERO_MIME';
          throw err;
        }
      }
      return head;
    };

    const { inviteHeroMode, inviteHeroVideo, inviteHeroSlides, inviteHeroOverrides } = req.body || {};

    if (inviteHeroMode !== undefined) {
      if (!['video', 'image_carousel', 'web_theme'].includes(String(inviteHeroMode))) {
        return res.status(400).json({ error: 'Invalid inviteHeroMode.' });
      }
      wedding.inviteHeroMode = inviteHeroMode;
    }

    if (inviteHeroVideo !== undefined) {
      if (inviteHeroVideo === null) {
        wedding.inviteHeroVideo = null;
      } else {
        await validateHeroAsset(String(inviteHeroVideo.storageKey || ''), 20 * 1024 * 1024, 'video');
        if (inviteHeroVideo.posterStorageKey) {
          await validateHeroAsset(String(inviteHeroVideo.posterStorageKey), 1 * 1024 * 1024, 'image');
        }
        wedding.inviteHeroVideo = {
          storageKey: String(inviteHeroVideo.storageKey),
          posterStorageKey: String(inviteHeroVideo.posterStorageKey || ''),
          mimeType: 'video/mp4',
          sizeBytes: Number(inviteHeroVideo.sizeBytes || 0),
          ...(inviteHeroVideo.durationSec !== undefined ? { durationSec: Number(inviteHeroVideo.durationSec) } : {}),
          ...(inviteHeroVideo.width !== undefined ? { width: Number(inviteHeroVideo.width) } : {}),
          ...(inviteHeroVideo.height !== undefined ? { height: Number(inviteHeroVideo.height) } : {}),
          aspectRatio: ['9:16', '4:5', '16:9'].includes(String(inviteHeroVideo.aspectRatio))
            ? inviteHeroVideo.aspectRatio
            : '9:16',
          hasAudio: Boolean(inviteHeroVideo.hasAudio),
          deliveryMode: inviteHeroVideo.deliveryMode === 'hls_r2' ? 'hls_r2' : 'progressive_mp4',
          ...(inviteHeroVideo.hlsManifestKey ? { hlsManifestKey: String(inviteHeroVideo.hlsManifestKey) } : {}),
        };
      }
    }

    if (Array.isArray(inviteHeroSlides)) {
      const nextSlides: any[] = [];
      for (let i = 0; i < Math.min(inviteHeroSlides.length, 20); i++) {
        const s = inviteHeroSlides[i];
        await validateHeroAsset(String(s?.storageKey || ''), 2 * 1024 * 1024, 'image');
        nextSlides.push({
          id: String(s?.id || `slide-${i + 1}`).trim().slice(0, 64),
          order: Number.isFinite(Number(s?.order)) ? Number(s.order) : i,
          storageKey: String(s.storageKey),
          mimeType: String(s?.mimeType || 'image/webp'),
          ...(s?.width !== undefined ? { width: Number(s.width) } : {}),
          ...(s?.height !== undefined ? { height: Number(s.height) } : {}),
          ...(s?.sizeBytes !== undefined ? { sizeBytes: Number(s.sizeBytes) } : {}),
          scope: ['all', 'cover', 'ceremony', 'closing'].includes(String(s?.scope))
            ? s.scope
            : 'all',
          ceremonyId:
            s?.scope === 'ceremony' && s?.ceremonyId && Types.ObjectId.isValid(String(s.ceremonyId))
              ? new Types.ObjectId(String(s.ceremonyId))
              : null,
          ...(s?.altText ? { altText: String(s.altText).trim().slice(0, 140) } : {}),
        });
      }
      wedding.inviteHeroSlides = nextSlides;
      wedding.markModified('inviteHeroSlides');
    }

    if (Array.isArray(inviteHeroOverrides)) {
      const nextOverrides: any[] = [];
      for (let i = 0; i < Math.min(inviteHeroOverrides.length, 30); i++) {
        const ov = inviteHeroOverrides[i];
        const cleanTargetType = sanitizeHeroOverrideTargetType(ov?.targetType);
        if (!ov || !cleanTargetType || !ov.targetId) continue;
        if (!['video', 'image_carousel'].includes(String(ov.heroMode))) continue;
        let ovVideo: any = null;
        if (ov.heroMode === 'video' && ov.video?.storageKey) {
          await validateHeroAsset(String(ov.video.storageKey), 20 * 1024 * 1024, 'video');
          if (ov.video.posterStorageKey) {
            await validateHeroAsset(String(ov.video.posterStorageKey), 1 * 1024 * 1024, 'image');
          }
          ovVideo = {
            storageKey: String(ov.video.storageKey),
            posterStorageKey: String(ov.video.posterStorageKey || ''),
            mimeType: 'video/mp4',
            sizeBytes: Number(ov.video.sizeBytes || 0),
            aspectRatio: ['9:16', '4:5', '16:9'].includes(String(ov.video.aspectRatio))
              ? ov.video.aspectRatio
              : '9:16',
            hasAudio: Boolean(ov.video.hasAudio),
            deliveryMode: ov.video.deliveryMode === 'hls_r2' ? 'hls_r2' : 'progressive_mp4',
          };
        }
        const ovSlides: any[] = [];
        if (ov.heroMode === 'image_carousel' && Array.isArray(ov.slides)) {
          for (let j = 0; j < Math.min(ov.slides.length, 20); j++) {
            const s = ov.slides[j];
            await validateHeroAsset(String(s?.storageKey || ''), 2 * 1024 * 1024, 'image');
            ovSlides.push({
              id: String(s?.id || `ov-${i}-slide-${j + 1}`).trim().slice(0, 64),
              order: Number.isFinite(Number(s?.order)) ? Number(s.order) : j,
              storageKey: String(s.storageKey),
              mimeType: String(s?.mimeType || 'image/webp'),
              scope: ['all', 'cover', 'ceremony', 'closing'].includes(String(s?.scope))
                ? s.scope
                : 'all',
              ceremonyId:
                s?.scope === 'ceremony' && s?.ceremonyId && Types.ObjectId.isValid(String(s.ceremonyId))
                  ? new Types.ObjectId(String(s.ceremonyId))
                  : null,
              ...(s?.altText ? { altText: String(s.altText).trim().slice(0, 140) } : {}),
            });
          }
        }
        nextOverrides.push({
          id: String(ov.id || `ov-${i + 1}`).trim().slice(0, 64),
          targetType: cleanTargetType,
          targetId: String(ov.targetId).trim().slice(0, 80),
          priority: Number.isFinite(Number(ov.priority)) ? Number(ov.priority) : 999,
          heroMode: ov.heroMode,
          video: ovVideo,
          slides: ovSlides,
          updatedAt: new Date(),
        });
      }
      wedding.inviteHeroOverrides = nextOverrides;
      wedding.markModified('inviteHeroOverrides');
    }

    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => {});

    // Safe orphan cleanup ONLY AFTER save succeeds and key is unreferenced anywhere
    const newKeys = collectHeroKeys(wedding);
    for (const oldKey of oldKeys) {
      if (!newKeys.has(oldKey)) {
        await storage.deleteObject(oldKey).catch(() => {});
      }
    }

    return res.json({
      ok: true,
      inviteHeroMode: wedding.inviteHeroMode,
      inviteHeroVideo: wedding.inviteHeroVideo,
      inviteHeroSlides: wedding.inviteHeroSlides,
      inviteHeroOverrides: wedding.inviteHeroOverrides,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/invite-hero/preview-resolve', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ceremonies = await getCeremonyModel().find({ weddingId: wedding._id }).sort({ sortOrder: 1 }).lean();
    const householdId = String(req.body?.householdId || '').trim();
    const household =
      householdId && Types.ObjectId.isValid(householdId)
        ? await getHouseholdModel().findOne({ _id: householdId, weddingId: wedding._id }).lean()
        : null;
    const functionGroupId = req.body?.functionGroupId
      ? String(req.body.functionGroupId).trim()
      : req.body?.tierId
      ? String(req.body.tierId).trim()
      : null;
    const guestGroupId = req.body?.guestGroupId
      ? String(req.body.guestGroupId).trim()
      : req.body?.groupId
      ? String(req.body.groupId).trim()
      : null;
    const hero = await resolveInviteHeroForHousehold({
      wedding,
      ceremonies: ceremonies as any[],
      household,
      previewFunctionGroupId: functionGroupId,
      previewGroupIds: guestGroupId ? [guestGroupId] : [],
      allowAllCeremonies: !household,
    });
    return res.json({ hero });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/invite-cover-asset', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const slides = Array.isArray((wedding as any).inviteHeroSlides) ? (wedding as any).inviteHeroSlides : [];
    const customMedia = (wedding as any).customInviteMedia;
    let storageKey = '';
    let sourceType: 'video_poster' | 'carousel_slide_1' | 'theme_cover' | null = null;
    let sourceLabel = '';
    let directUrl = '';

    if (
      (wedding as any).inviteHeroMode === 'video' &&
      String((wedding as any).inviteHeroVideo?.posterStorageKey || '').trim()
    ) {
      storageKey = String((wedding as any).inviteHeroVideo.posterStorageKey).trim();
      sourceType = 'video_poster';
      sourceLabel = 'Invite Video Poster';
    } else if (
      (wedding as any).inviteHeroMode === 'image_carousel' &&
      String(slides[0]?.storageKey || '').trim()
    ) {
      storageKey = String(slides[0].storageKey).trim();
      sourceType = 'carousel_slide_1';
      sourceLabel = 'Invite Card Slide 1';
    } else if (
      customMedia?.mediaType === 'image' &&
      (String(customMedia?.storageKey || '').trim() || String(customMedia?.url || '').trim())
    ) {
      storageKey = String(customMedia.storageKey || '').trim();
      directUrl = String(customMedia.url || '').trim();
      sourceType = 'theme_cover';
      sourceLabel = 'Wedding Invite Cover';
    } else if (String((wedding as any).backdropWebpKey || '').trim()) {
      storageKey = String((wedding as any).backdropWebpKey).trim();
      sourceType = 'theme_cover';
      sourceLabel = 'Theme Cover Artwork';
    } else if (String((wedding as any).customCoverBannerUrl || '').trim()) {
      directUrl = String((wedding as any).customCoverBannerUrl).trim();
      sourceType = 'theme_cover';
      sourceLabel = 'Wedding Invite Cover';
    }

    if (!storageKey && !directUrl) {
      return res.json({ available: false, reason: 'NO_COVER_ARTWORK' });
    }

    const signedUrl = storageKey
      ? await getStorageAdapter()
          .createPresignedDownloadUrl(storageKey, 1800)
          .catch(() => directUrl)
      : directUrl;

    if (!signedUrl && !storageKey) {
      return res.json({ available: false, reason: 'NO_COVER_ARTWORK' });
    }

    return res.json({
      available: true,
      sourceType,
      sourceLabel,
      storageKey: storageKey || undefined,
      signedUrl,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// Permits CRUD
router.get('/weddings/:weddingId/permits', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    return res.json({ permits: wedding.permits || [] });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/permits', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const permitType = String(req.body?.permitType || '').trim().slice(0, 100);
    if (!permitType) return res.status(400).json({ error: 'permitType is required.' });
    const permits = Array.isArray(wedding.permits) ? [...wedding.permits] : [];
    const entry = {
      id: `permit-${generateUrlToken(8).toLowerCase()}`,
      permitType,
      referenceNo: req.body?.referenceNo ? String(req.body.referenceNo).trim().slice(0, 80) : '',
      validUntil: req.body?.validUntil ? new Date(req.body.validUntil) : null,
      cutoffTime: req.body?.cutoffTime ? String(req.body.cutoffTime).trim().slice(0, 20) : '',
      fileStorageKey: req.body?.fileStorageKey ? String(req.body.fileStorageKey).trim().slice(0, 300) : '',
      notes: req.body?.notes ? String(req.body.notes).trim().slice(0, 500) : '',
    };
    permits.push(entry);
    wedding.permits = permits as any;
    wedding.markModified('permits');
    await wedding.save();
    return res.status(201).json({ permit: entry, permits: wedding.permits });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/permits/:permitId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const permits = Array.isArray(wedding.permits) ? [...wedding.permits] : [];
    const idx = permits.findIndex((p: any) => String(p.id) === String(req.params.permitId));
    if (idx === -1) return res.status(404).json({ error: 'Permit not found.' });
    const cur = { ...(permits[idx] as any) };
    if (req.body?.permitType !== undefined) cur.permitType = String(req.body.permitType).trim().slice(0, 100);
    if (req.body?.referenceNo !== undefined) cur.referenceNo = String(req.body.referenceNo).trim().slice(0, 80);
    if (req.body?.validUntil !== undefined) cur.validUntil = req.body.validUntil ? new Date(req.body.validUntil) : null;
    if (req.body?.cutoffTime !== undefined) cur.cutoffTime = String(req.body.cutoffTime).trim().slice(0, 20);
    if (req.body?.fileStorageKey !== undefined) cur.fileStorageKey = String(req.body.fileStorageKey).trim().slice(0, 300);
    if (req.body?.notes !== undefined) cur.notes = String(req.body.notes).trim().slice(0, 500);
    permits[idx] = cur;
    wedding.permits = permits as any;
    wedding.markModified('permits');
    await wedding.save();
    return res.json({ permit: cur, permits: wedding.permits });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/permits/:permitId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const permits = Array.isArray(wedding.permits) ? wedding.permits : [];
    const next = permits.filter((p: any) => String(p.id) !== String(req.params.permitId));
    if (next.length === permits.length) return res.status(404).json({ error: 'Permit not found.' });
    wedding.permits = next as any;
    wedding.markModified('permits');
    await wedding.save();
    return res.json({ ok: true, permits: wedding.permits });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// Agency-scoped WeddingGuestIssue list (powers Notification Center Issues tab)
router.get('/issues', async (req: Request, res: Response) => {
  try {
    const user = req.weddingUser!;
    const agencyId = user.agencyId;
    const isSuperAdmin = (user.agencyRole || 'super_admin') === 'super_admin';
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 120)));
    const weddingIdParam = typeof req.query.weddingId === 'string' ? req.query.weddingId.trim() : '';

    const query: Record<string, any> = { agencyId };
    if (weddingIdParam && Types.ObjectId.isValid(weddingIdParam)) {
      if (!canUserAccessWedding(user, agencyId, weddingIdParam)) {
        return res.status(403).json({ code: 'WEDDING_ACCESS_DENIED', error: 'Forbidden.' });
      }
      query.weddingId = new Types.ObjectId(weddingIdParam);
    } else if (!isSuperAdmin) {
      const scopedIds = Array.from(
        new Set([
          ...(user.allowedWeddingIds || []),
          ...((user.weddingPermissions || []).map((p) => p.weddingId)),
        ])
      )
        .filter((id) => Types.ObjectId.isValid(String(id)))
        .map((id) => new Types.ObjectId(String(id)));
      query.weddingId = { $in: scopedIds };
    }

    const rawIssues = await getWeddingGuestIssueModel()
      .find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    const hhIds = Array.from(
      new Set(
        rawIssues
          .map((i: any) => (i.householdId ? String(i.householdId) : ''))
          .filter((id) => Types.ObjectId.isValid(id))
      )
    );
    const hhDocs =
      hhIds.length > 0
        ? await getHouseholdModel()
            .find({ _id: { $in: hhIds.map((id) => new Types.ObjectId(id)) } })
            .select('_id householdName')
            .lean()
        : [];
    const hhNameById = new Map<string, string>(
      hhDocs.map((h: any) => [String(h._id), String(h.householdName || '')])
    );

    const issues = rawIssues.map((i: any) => ({
      ...i,
      _id: String(i._id),
      weddingId: String(i.weddingId),
      householdId: i.householdId ? String(i.householdId) : null,
      roomId: i.roomId ? String(i.roomId) : null,
      pickupBatchId: i.pickupBatchId ? String(i.pickupBatchId) : null,
      familyName: i.householdId ? hhNameById.get(String(i.householdId)) || undefined : undefined,
      resolvedAt: i.resolvedAt || null,
      createdAt: i.createdAt || null,
      updatedAt: i.updatedAt || null,
    }));
    return res.json({ issues });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// WeddingGuestIssue CRUD
router.get('/weddings/:weddingId/issues', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const statusFilter = String(req.query.status || '').trim();
    const query: Record<string, any> = { weddingId: wedding._id };
    if (['open', 'in_progress', 'resolved'].includes(statusFilter)) {
      query.status = statusFilter;
    }
    const rawIssues = await getWeddingGuestIssueModel()
      .find(query)
      .sort({ priority: -1, createdAt: -1 })
      .limit(300)
      .lean();
    const hhIds = Array.from(
      new Set(
        rawIssues
          .map((i: any) => (i.householdId ? String(i.householdId) : ''))
          .filter((id) => Types.ObjectId.isValid(id))
      )
    );
    const hhDocs =
      hhIds.length > 0
        ? await getHouseholdModel()
            .find({ _id: { $in: hhIds.map((id) => new Types.ObjectId(id)) } })
            .select('_id householdName')
            .lean()
        : [];
    const hhNameById = new Map<string, string>(
      hhDocs.map((h: any) => [String(h._id), String(h.householdName || '')])
    );
    const issues = rawIssues.map((i: any) => ({
      ...i,
      _id: String(i._id),
      weddingId: String(i.weddingId),
      householdId: i.householdId ? String(i.householdId) : null,
      roomId: i.roomId ? String(i.roomId) : null,
      pickupBatchId: i.pickupBatchId ? String(i.pickupBatchId) : null,
      familyName: i.householdId ? hhNameById.get(String(i.householdId)) || undefined : undefined,
      resolvedAt: i.resolvedAt || null,
      createdAt: i.createdAt || null,
      updatedAt: i.updatedAt || null,
    }));
    return res.json({ issues });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/issues', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const title = String(req.body?.title || '').trim().slice(0, 180);
    if (!title) return res.status(400).json({ error: 'Issue title is required.' });
    const allowedCats = new Set([
      'room_housekeeping',
      'airport_delay',
      'dietary_meal',
      'elder_medical',
      'rsvp_pass',
      'other',
    ]);
    const side: 'bride' | 'groom' | 'both' = ['bride', 'groom', 'both'].includes(String(req.body?.side || ''))
      ? req.body.side
      : 'both';
    const issue = await getWeddingGuestIssueModel().create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      householdId:
        req.body?.householdId && Types.ObjectId.isValid(String(req.body.householdId))
          ? new Types.ObjectId(String(req.body.householdId))
          : null,
      roomId:
        req.body?.roomId && Types.ObjectId.isValid(String(req.body.roomId))
          ? new Types.ObjectId(String(req.body.roomId))
          : null,
      pickupBatchId:
        req.body?.pickupBatchId && Types.ObjectId.isValid(String(req.body.pickupBatchId))
          ? new Types.ObjectId(String(req.body.pickupBatchId))
          : null,
      category: allowedCats.has(String(req.body?.category || '')) ? String(req.body.category) : 'other',
      priority: req.body?.priority === 'urgent' ? 'urgent' : 'normal',
      title,
      notes: req.body?.notes ? String(req.body.notes).trim().slice(0, 1000) : undefined,
      status: ['open', 'in_progress', 'resolved'].includes(String(req.body?.status || ''))
        ? req.body.status
        : 'open',
      resolvedAt: String(req.body?.status || '') === 'resolved' ? new Date() : null,
      loggedByRole: 'planner',
      loggedByName: req.weddingUser?.name || 'Planner',
      assignedToName: req.body?.assignedToName ? String(req.body.assignedToName).trim().slice(0, 120) : undefined,
      side,
    });
    const familyDoc = issue.householdId
      ? await getHouseholdModel().findById(issue.householdId).select('householdName').lean()
      : null;
    const familyName = familyDoc?.householdName ? String(familyDoc.householdName) : undefined;
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'issue.created',
      audience: 'all',
      side,
      data: {
        issueId: String(issue._id),
        weddingId: String(wedding._id),
        title: issue.title,
        status: issue.status,
        priority: issue.priority,
        category: issue.category,
        ...(familyName ? { familyName } : {}),
        createdAt: issue.createdAt || new Date(),
      },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Planner',
        summary: `${issue.priority === 'urgent' ? 'Urgent issue' : 'Guest issue'}${familyName ? ` (${familyName})` : ''}: ${title}`,
        entityType: 'issue',
        entityId: String(issue._id),
        hostVisible: true,
      },
    }).catch(() => {});
    return res.status(201).json({ issue });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/issues/:issueId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const issue = await getWeddingGuestIssueModel().findOne({
      _id: req.params.issueId,
      weddingId: wedding._id,
    });
    if (!issue) return res.status(404).json({ error: 'Issue not found.' });
    const prevPriority = issue.priority;
    if (req.body?.title !== undefined) issue.title = String(req.body.title).trim().slice(0, 180);
    if (req.body?.notes !== undefined) issue.notes = String(req.body.notes || '').trim().slice(0, 1000);
    if (req.body?.priority === 'normal' || req.body?.priority === 'urgent') issue.priority = req.body.priority;
    if (['open', 'in_progress', 'resolved'].includes(String(req.body?.status || ''))) {
      issue.status = req.body.status;
      issue.resolvedAt = req.body.status === 'resolved' ? new Date() : null;
    }
    if (req.body?.assignedToName !== undefined) {
      issue.assignedToName = String(req.body.assignedToName || '').trim().slice(0, 120);
    }
    if (req.body?.resolvedNote !== undefined) {
      issue.resolvedNote = String(req.body.resolvedNote || '').trim().slice(0, 600);
    }
    if (['bride', 'groom', 'both'].includes(String(req.body?.side || ''))) {
      issue.side = req.body.side;
    }
    await issue.save();
    const escalatedToUrgent = prevPriority !== 'urgent' && issue.priority === 'urgent';
    const familyDoc = issue.householdId
      ? await getHouseholdModel().findById(issue.householdId).select('householdName').lean()
      : null;
    const familyName = familyDoc?.householdName ? String(familyDoc.householdName) : undefined;
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'issue.updated',
      audience: 'all',
      side: issue.side,
      data: {
        issueId: String(issue._id),
        weddingId: String(wedding._id),
        title: issue.title,
        status: issue.status,
        priority: issue.priority,
        category: issue.category,
        ...(familyName ? { familyName } : {}),
        escalatedToUrgent,
        createdAt: new Date(),
      },
      ...(escalatedToUrgent
        ? {
            activity: {
              actorRole: 'planner' as const,
              actorId: req.weddingUser!.userId,
              actorName: req.weddingUser!.name || 'Planner',
              summary: `Issue escalated to Urgent${familyName ? ` (${familyName})` : ''}: ${issue.title}`,
              entityType: 'issue',
              entityId: String(issue._id),
              hostVisible: true,
            },
          }
        : {}),
    }).catch(() => {});
    return res.json({ issue });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/issues/:issueId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const deleted = await getWeddingGuestIssueModel().findOneAndDelete({
      _id: req.params.issueId,
      weddingId: wedding._id,
    });
    if (!deleted) return res.status(404).json({ error: 'Issue not found.' });
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'issue.updated',
      audience: 'all',
      side: deleted.side,
      data: { issueId: String(deleted._id), deleted: true },
    }).catch(() => {});
    return res.json({ ok: true, issueId: String(deleted._id) });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/preview-link', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const planner = req.weddingUser!;
    const previewToken = signWeddingPreviewToken({
      userId: planner.userId,
      agencyId: planner.agencyId,
      weddingId: String(wedding._id),
    });
    // Refresh the first-party `wed_planner_sid` cookie simultaneously so client CSR calls inside the
    // opened Guest / Host preview tab stay cleanly authenticated to this exact agency workspace.
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    res.cookie(
      PLANNER_COOKIE_NAME,
      signWeddingUserJwt(planner),
      buildFirstPartyCookieOptions(expiresAt, req)
    );
    return res.json({
      weddingId: String(wedding._id),
      slug: wedding.subdomainSlug,
      isDemo: Boolean(wedding.isDemo),
      previewToken,
      guestSubpath: `?preview=${encodeURIComponent(previewToken)}`,
      hostSubpath: `host?preview=${encodeURIComponent(previewToken)}`,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/preview-household/:householdId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const [household, ceremonies] = await Promise.all([
      getHouseholdModel().findOne({ _id: req.params.householdId, weddingId: wedding._id }).lean(),
      getCeremonyModel().find({ weddingId: wedding._id }).lean(),
    ]);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const state = await resolvePortalCeremonyStateForHousehold(wedding, ceremonies, household as any);
    return res.json({ readOnlyPreview: true, wedding: { title: wedding.title, coupleNames: wedding.coupleNames, isDemo: wedding.isDemo }, household, state });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/notifications', async (req: Request, res: Response) => {
  try {
    const user = req.weddingUser!;
    const agencyId = user.agencyId;
    const isSuperAdmin = (user.agencyRole || 'super_admin') === 'super_admin';
    const limit = Math.min(100, Math.max(5, Number(req.query.limit || 40)));
    const weddingIdParam = typeof req.query.weddingId === 'string' ? req.query.weddingId.trim() : '';

    const query: Record<string, any> = { agencyId };
    if (weddingIdParam && Types.ObjectId.isValid(weddingIdParam)) {
      if (!canUserAccessWedding(user, agencyId, weddingIdParam)) {
        return res.status(403).json({ code: 'WEDDING_ACCESS_DENIED', error: 'Forbidden.' });
      }
      query.weddingId = new Types.ObjectId(weddingIdParam);
    } else if (!isSuperAdmin) {
      const scopedIds = Array.from(
        new Set([
          ...(user.allowedWeddingIds || []),
          ...((user.weddingPermissions || []).map((p) => p.weddingId)),
        ])
      )
        .filter((id) => Types.ObjectId.isValid(String(id)))
        .map((id) => new Types.ObjectId(String(id)));
      query.weddingId = { $in: scopedIds };
    }

    const logs = await getActivityLogModel()
      .find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.json({
      notifications: logs.map((l: any) => ({
        id: String(l._id),
        weddingId: String(l.weddingId),
        action: l.action,
        summary: l.summary,
        actorRole: l.actorRole,
        actorName: l.actorName,
        entityType: l.entityType,
        entityId: l.entityId || null,
        metadata: l.metadata || {},
        hostVisible: Boolean(l.hostVisible),
        createdAt: l.createdAt,
      })),
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/events/stream', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const channelKey = `wed:${String(wedding._id)}:planner`;
    const writeSseFrame = (payload: any) => {
      if (payload?.eventId) res.write(`id: ${payload.eventId}\n`);
      res.write(`event: ${payload.eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ role: 'planner', weddingId: String(wedding._id) })}\n\n`);

    const lastEventId =
      (typeof req.headers['last-event-id'] === 'string' && req.headers['last-event-id']) ||
      (typeof req.query.lastEventId === 'string' && req.query.lastEventId) ||
      null;
    const missed = await replayWeddingSseEvents(channelKey, lastEventId);
    for (const ev of missed) {
      writeSseFrame(ev);
    }

    const unsub = subscribeWeddingSse(channelKey, writeSseFrame);
    const hb = setInterval(() => res.write(`: heartbeat ${Date.now()}\n\n`), 25000);
    req.on('close', () => {
      clearInterval(hb);
      unsub();
    });
  } catch (err: any) {
    return res.status(err.status || 403).json({ error: err.message });
  }
});

/**
 * List Host Co-Pilot Guest Suggestions (`GET /weddings/:weddingId/guest-requests`)
 */
router.get('/weddings/:weddingId/guest-requests', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const guestRequests = await getHostGuestRequestModel()
      .find({ weddingId: wedding._id, agencyId: wedding.agencyId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return res.json({ guestRequests });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Atomic Single-Approve / Decline Review for Host Guest Request (`POST /weddings/:weddingId/guest-requests/:requestId/review`):
 * Uses conditional status transition (`status: 'pending_review'`) so concurrent/double clicks never create duplicate households.
 */
router.post('/weddings/:weddingId/guest-requests/:requestId/review', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const decision = req.body?.decision;
    if (!['approve', 'decline'].includes(decision)) {
      return res.status(400).json({ error: 'decision must be "approve" or "decline".' });
    }
    const plannerNote = req.body?.plannerNote ? String(req.body.plannerNote).trim().slice(0, 300) : undefined;
    const HostGuestRequest = getHostGuestRequestModel();

    if (decision === 'decline') {
      const declinedReq = await HostGuestRequest.findOneAndUpdate(
        {
          _id: req.params.requestId,
          weddingId: wedding._id,
          agencyId: wedding.agencyId,
          status: 'pending_review',
        },
        {
          $set: {
            status: 'declined',
            reviewedByUserId: req.weddingUser!.userId,
            reviewedByName: req.weddingUser!.name || 'Wedding Planner',
            reviewedAt: new Date(),
            ...(plannerNote ? { plannerNote } : {}),
          },
        },
        { new: true }
      );
      if (!declinedReq) {
        return res.status(409).json({
          error: 'Guest suggestion not found or already reviewed.',
          code: 'REQUEST_ALREADY_REVIEWED',
        });
      }
      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        eventName: 'host.guest_request_reviewed',
        audience: 'host',
        data: {
          requestId: String(declinedReq._id),
          decision: 'decline',
          householdName: declinedReq.householdName,
          plannerNote: declinedReq.plannerNote,
        },
        activity: {
          actorRole: 'planner',
          actorId: req.weddingUser!.userId,
          actorName: req.weddingUser!.name || 'Wedding Planner',
          summary: `Planner declined host guest suggestion "${declinedReq.householdName}"`,
          entityType: 'host_guest_request',
          entityId: String(declinedReq._id),
          hostVisible: true,
        },
      });
      return res.json({ guestRequest: declinedReq });
    }

    // Atomic conditional lock on `status: 'pending_review'` prevents double-click duplicate creation
    const approvedReq = await HostGuestRequest.findOneAndUpdate(
      {
        _id: req.params.requestId,
        weddingId: wedding._id,
        agencyId: wedding.agencyId,
        status: 'pending_review',
      },
      {
        $set: {
          status: 'approved',
          reviewedByUserId: req.weddingUser!.userId,
          reviewedByName: req.weddingUser!.name || 'Wedding Planner',
          reviewedAt: new Date(),
          ...(plannerNote ? { plannerNote } : {}),
        },
      },
      { new: true }
    );
    if (!approvedReq) {
      return res.status(409).json({
        error: 'Guest suggestion not found or already approved/declined.',
        code: 'REQUEST_ALREADY_REVIEWED',
      });
    }

    const Household = getHouseholdModel();

    // Handle '+1 / Extra Seat' requests cleanly by expanding invitedSeatCap on targetHouseholdId
    if (approvedReq.requestType === 'extra_seat' && approvedReq.targetHouseholdId) {
      const targetHh = await Household.findOne({
        _id: approvedReq.targetHouseholdId,
        weddingId: wedding._id,
        agencyId: wedding.agencyId,
      });
      if (!targetHh) {
        return res.status(404).json({ error: 'Target household not found for extra seat request.' });
      }
      const addSeats = Math.max(1, Math.min(10, Number(approvedReq.estimatedSeats || 1)));
      const nextCap = Math.min(30, (targetHh.invitedSeatCap || targetHh.members.length || 1) + addSeats);
      targetHh.invitedSeatCap = nextCap;
      targetHh.maxMembersCap = nextCap;
      if (targetHh.inviteScope === 'individual' && nextCap > 1) {
        targetHh.inviteScope = nextCap === 2 ? 'couple' : 'sahparivar';
      } else if (targetHh.inviteScope === 'couple' && nextCap > 2) {
        targetHh.inviteScope = 'sahparivar';
      }
      await targetHh.save();
      await HostGuestRequest.updateOne(
        { _id: approvedReq._id },
        { $set: { createdHouseholdId: targetHh._id } }
      );
      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        eventName: 'host.guest_request_reviewed',
        audience: 'all',
        data: {
          requestId: String(approvedReq._id),
          decision: 'approve',
          requestType: 'extra_seat',
          householdId: String(targetHh._id),
          invitedSeatCap: nextCap,
        },
        activity: {
          actorRole: 'planner',
          actorId: req.weddingUser!.userId,
          actorName: req.weddingUser!.name || 'Wedding Planner',
          summary: `Approved +${addSeats} extra seat(s) for "${targetHh.householdName}" (new cap: ${nextCap})`,
          entityType: 'host_guest_request',
          entityId: String(approvedReq._id),
          hostVisible: true,
        },
      });
      return res.json({ guestRequest: approvedReq, household: targetHh });
    }

    const existingPhoneMatch = await Household.findOne({
      weddingId: wedding._id,
      $or: [
        { primaryPhoneE164: approvedReq.primaryPhoneE164 },
        { 'members.phoneE164': approvedReq.primaryPhoneE164 },
      ],
    })
      .select('_id householdName')
      .lean();
    if (existingPhoneMatch) {
      await HostGuestRequest.updateOne(
        { _id: approvedReq._id },
        { $set: { createdHouseholdId: existingPhoneMatch._id } }
      );
      return res.status(409).json({
        error: `A household (${existingPhoneMatch.householdName}) already uses this phone number.`,
        code: 'DUPLICATE_HOUSEHOLD_PHONE',
      });
    }

    const ceremonies = await getCeremonyModel().find({ weddingId: wedding._id }).lean();
    const requestedGroupId =
      req.body?.functionGroupId || req.body?.inviteTierId || readSuggestedFunctionGroupId(approvedReq);
    const matchedGroup = requestedGroupId
      ? findWeddingFunctionGroupById(wedding, requestedGroupId)
      : null;
    const scope =
      req.body?.inviteScope ||
      matchedGroup?.defaultInviteScope ||
      approvedReq.suggestedInviteScope ||
      'sahparivar';
    const rawCap = Number(req.body?.invitedSeatCap ?? matchedGroup?.defaultSeatCap ?? approvedReq.estimatedSeats ?? 2);
    const resolvedCap =
      scope === 'individual'
        ? 1
        : scope === 'couple'
        ? Math.min(2, Math.max(1, rawCap))
        : Math.max(1, Math.min(30, rawCap));

    const resolvedCeremonyIds = matchedGroup?.ceremonyIds?.length
      ? matchedGroup.ceremonyIds.map((cid) => new Types.ObjectId(cid))
      : ceremonies.map((c) => c._id);
    const effectiveRsvp = resolveEffectiveRsvpConfigForWedding(wedding);
    const defaultDiet = effectiveRsvp.dietaryOptions.find((d) => d.enabled)?.label || 'Vegetarian';
    const names =
      approvedReq.memberNames && approvedReq.memberNames.length > 0
        ? approvedReq.memberNames
        : [approvedReq.householdName];

    let familyInviteCode = generateFamilyInviteCode(approvedReq.householdName);
    for (let i = 0; i < 10; i++) {
      const exists = await Household.findOne({ weddingId: wedding._id, familyInviteCode }).select('_id').lean();
      if (!exists) break;
      familyInviteCode = generateFamilyInviteCode(approvedReq.householdName);
    }

    const tokenBase = approvedReq.householdName.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 10) || 'guest';
    let household;
    try {
      household = await Household.create({
        agencyId: wedding.agencyId,
        weddingId: wedding._id,
        householdName: approvedReq.householdName,
        salutation: approvedReq.salutation || 'Dear',
        accessToken: `${tokenBase}-${generateUrlToken(8).toLowerCase()}`,
        familyInviteCode,
        momentsViewerCode: generateMomentsViewerCode(approvedReq.householdName),
        functionGroupId: matchedGroup?.groupId || requestedGroupId || undefined,
        inviteScope: scope,
        invitedSeatCap: resolvedCap,
        maxMembersCap: resolvedCap,
        side: approvedReq.side,
        primaryPhoneE164: approvedReq.primaryPhoneE164,
        primaryEmail: approvedReq.primaryEmail,
        internalNotes: approvedReq.notes
          ? `Host suggestion (${approvedReq.submittedByName}): ${approvedReq.notes}`
          : `Added via Host suggestion (${approvedReq.submittedByName})`,
        members: names.map((fullName, idx) => ({
          fullName: String(fullName || approvedReq.householdName).trim(),
          salutation: approvedReq.salutation || 'Ji',
          isPrimary: idx === 0,
          ...(idx === 0 ? { phoneE164: approvedReq.primaryPhoneE164 } : {}),
          ageGroup: 'adult' as const,
          joinSource: 'manual' as const,
          invitedCeremonyIds: resolvedCeremonyIds,
          ceremonyRsvps: resolvedCeremonyIds.map((cid) => ({ ceremonyId: cid, status: 'pending' as const })),
          dietaryTags: [defaultDiet],
          accessibilityTags: [],
          travelLegs: [],
        })),
      });
    } catch (createErr: any) {
      // Revert status to pending_review if Household creation fails unexpectedly so Planner can retry
      await HostGuestRequest.updateOne(
        { _id: approvedReq._id },
        { $set: { status: 'pending_review' }, $unset: { reviewedAt: 1, reviewedByUserId: 1, reviewedByName: 1 } }
      );
      throw createErr;
    }

    approvedReq.createdHouseholdId = household._id as Types.ObjectId;
    await approvedReq.save();
    if (wedding.wabaOverride?.phoneNumberId) {
      await invalidateWeddingPhoneCache(wedding.wabaOverride.phoneNumberId).catch(() => null);
    }

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'host.guest_request_reviewed',
      audience: 'host',
      householdId: String(household._id),
      data: {
        requestId: String(approvedReq._id),
        decision: 'approve',
        householdId: String(household._id),
        householdName: household.householdName,
        functionGroupId: household.functionGroupId,
      },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Wedding Planner',
        summary: `Approved host guest "${household.householdName}" into guest list`,
        entityType: 'household',
        entityId: String(household._id),
        hostVisible: true,
      },
    });

    return res.json({ guestRequest: approvedReq, household });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Multi-WABA Number Pool & Per-Wedding WABA Sender Override
// ---------------------------------------------------------------------------
router.post('/waba-pool', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const agency = await getAgencyModel().findById(req.weddingUser!.agencyId);
    if (!agency) return res.status(404).json({ error: 'Agency not found.' });
    const phoneNumberId = String(req.body?.phoneNumberId || '').trim();
    const wabaId = String(req.body?.wabaId || '').trim();
    const displayPhoneNumber = String(req.body?.displayPhoneNumber || '').trim();
    const label = String(req.body?.label || req.body?.brandName || displayPhoneNumber || '').trim();
    if (!phoneNumberId || !wabaId || !displayPhoneNumber) {
      return res.status(400).json({ error: 'label, displayPhoneNumber, phoneNumberId and wabaId are required.' });
    }
    await assertWeddingPhoneNumberIdAvailable({
      phoneNumberId,
      currentAgencyId: String(agency._id),
      currentCoreTenantId: agency.coreTenantId ? String(agency.coreTenantId) : null,
    });
    const rawToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
    const entryId = `waba_${generateUrlToken(6).toLowerCase()}`;
    const currentPool = Array.isArray(agency.wabaPool) ? agency.wabaPool : [];
    const makeDefault = Boolean(req.body?.isDefault) || currentPool.length === 0;
    if (makeDefault) {
      for (const item of currentPool) item.isDefault = false;
    }
    currentPool.push({
      entryId,
      label: label || 'Connected WABA',
      brandName: String(req.body?.brandName || label || agency.name).trim(),
      displayPhoneNumber,
      phoneNumberId,
      wabaId,
      accessToken: rawToken ? encryptSecret(rawToken) : undefined,
      coExEnabled: req.body?.coExEnabled !== false,
      isDefault: makeDefault,
      connectedAt: new Date(),
    });
    agency.wabaPool = currentPool;
    agency.markModified('wabaPool');
    await agency.save();
    await invalidateWeddingPhoneCache(phoneNumberId);
    await syncAgencyToCoreTenant(agency).catch(() => null);
    return res.status(201).json(formatSafeWabaConfig(agency));
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.delete('/waba-pool/:entryId', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const agency = await getAgencyModel().findById(req.weddingUser!.agencyId);
    if (!agency) return res.status(404).json({ error: 'Agency not found.' });
    const entryId = String(req.params.entryId);
    const removed = (agency.wabaPool || []).find((p) => p.entryId === entryId);
    agency.wabaPool = (agency.wabaPool || []).filter((p) => p.entryId !== entryId);
    agency.markModified('wabaPool');
    await agency.save();
    if (removed?.phoneNumberId) await invalidateWeddingPhoneCache(removed.phoneNumberId);
    await syncAgencyToCoreTenant(agency, {
      removedPhoneNumberIds: removed?.phoneNumberId ? [removed.phoneNumberId] : [],
    }).catch(() => null);
    return res.json(formatSafeWabaConfig(agency));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/embedded-signup', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
    const weddingId = typeof req.body?.weddingId === 'string' ? req.body.weddingId.trim() : '';
    const isDefault = Boolean(req.body?.isDefault || req.body?.setAsPrimary);
    if (code.length < 5 || !label) {
      return res.status(400).json({ error: 'Valid authorization code and channel label are required.' });
    }

    const agency = await getAgencyModel().findById(req.weddingUser!.agencyId);
    if (!agency) return res.status(404).json({ error: 'Agency not found.' });

    const coreTenant = await syncAgencyToCoreTenant(agency);
    if (!coreTenant) {
      return res.status(503).json({ error: 'Core workspace synchronization unavailable.' });
    }

    const normalizedSessionMeta = normalizeEmbeddedSignupSessionMeta(req.body?.sessionMeta);
    if (normalizedSessionMeta?.phoneNumberId) {
      await assertWeddingPhoneNumberIdAvailable({
        phoneNumberId: normalizedSessionMeta.phoneNumberId,
        currentAgencyId: String(agency._id),
        currentCoreTenantId: String(coreTenant._id),
      });
    }

    const result = await connectEmbeddedSignupChannelToTenant({
      tenant: coreTenant,
      code,
      label,
      isDefault,
      sessionMeta: normalizedSessionMeta,
    });

    await assertWeddingPhoneNumberIdAvailable({
      phoneNumberId: result.channel.phoneNumberId,
      currentAgencyId: String(agency._id),
      currentCoreTenantId: String(coreTenant._id),
    });

    if (weddingId && Types.ObjectId.isValid(weddingId)) {
      const Wedding = getWeddingModelDef();
      const targetWedding = await Wedding.findOne({ _id: weddingId, agencyId: agency._id });
      if (targetWedding) {
        const prevPid = targetWedding.wabaOverride?.phoneNumberId;
        const senderMode = result.detectedMode === 'coex' ? 'host_coex' : 'dedicated_cloud_api';
        const nowConn = new Date();
        targetWedding.wabaOverride = {
          useAgencyDefault: false,
          senderMode,
          wabaEntryId: result.channel.channelId,
          label: result.channel.label,
          displayPhoneNumber: result.channel.displayPhoneNumber,
          phoneNumberId: result.channel.phoneNumberId,
          wabaId: result.channel.wabaId,
          coExEnabled: result.detectedMode === 'coex',
          connectionStatus: 'connected',
          ...(senderMode === 'host_coex' ? { lastCoexActivityAt: nowConn } : {}),
        };
        targetWedding.markModified('wabaOverride');
        await targetWedding.save();
        await Promise.all([
          invalidateWeddingPhoneCache(prevPid),
          invalidateWeddingPhoneCache(result.channel.phoneNumberId),
          cacheDel(`wed:slug:${targetWedding.subdomainSlug}`),
        ]);
      }
    }

    const refreshedAgency = await getAgencyModel().findById(agency._id).lean();
    return res.status(result.reauthenticated ? 200 : 201).json({
      channel: result.channel,
      detectedMode: result.detectedMode,
      wabaConfig: refreshedAgency ? formatSafeWabaConfig(refreshedAgency) : formatSafeWabaConfig(agency),
    });
  } catch (err: any) {
    const status = Number(err?.status) || Number(err?.response?.status) || 400;
    const metaMessage = err?.response?.data?.error?.message;
    return res.status(status >= 400 && status < 600 ? status : 400).json({
      error: metaMessage || err.message || 'Wedding Embedded Signup failed.',
      ...(err?.code ? { code: err.code } : {}),
    });
  }
});

/**
 * Planner-scoped Host Invite endpoint (`POST /api/wedding/planner/host-invites`):
 * Works seamlessly with `wed_planner_sid` cookie OR Core SSO so planners on `weds.tharo.tech`
 * can invite a couple/family host to connect their own WhatsApp Business App number.
 */
router.post('/host-invites', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email : '';
    const cleanEmail = normalizeInviteEmail(rawEmail);
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Valid host email address is required.' });
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : undefined;
    const weddingId = typeof req.body?.weddingId === 'string' ? req.body.weddingId.trim() : '';

    const agency = await getAgencyModel().findById(req.weddingUser!.agencyId);
    if (!agency) return res.status(404).json({ error: 'Agency not found.' });

    const coreTenant = await syncAgencyToCoreTenant(agency);
    if (!coreTenant) {
      return res.status(503).json({ error: 'Core workspace synchronization unavailable.' });
    }

    if (weddingId && Types.ObjectId.isValid(weddingId)) {
      const targetWedding = await getWeddingModelDef()
        .findOne({ _id: weddingId, agencyId: agency._id })
        .select('_id')
        .lean();
      if (!targetWedding) {
        return res.status(404).json({ error: 'Wedding not found for this agency.' });
      }
    }

    const existingMemberUser = await User.findOne({ email: cleanEmail }).select('_id').lean();
    if (existingMemberUser) {
      const activeMembership = await Membership.findOne({
        userId: existingMemberUser._id,
        tenantId: coreTenant._id,
        status: 'active',
      }).lean();
      if (activeMembership) {
        return res.status(409).json({
          error: 'This host is already an active member of your workspace.',
          code: 'ALREADY_WORKSPACE_MEMBER',
        });
      }
    }

    const { invite, rawToken, replacedCount } = await createOrReplacePendingInvite({
      tenantId: coreTenant._id,
      email: cleanEmail,
      name,
      role: 'event_host',
      subEntityId: weddingId || undefined,
      invitedBy: Types.ObjectId.isValid(String(req.weddingUser?.userId || ''))
        ? String(req.weddingUser!.userId)
        : undefined,
    });

    const inviteUrl = resolveVerticalAppUrl(
      coreTenant.vertical,
      `/accept-invite?token=${encodeURIComponent(rawToken)}`
    );

    return res.status(201).json({
      success: true,
      replacedPreviousCount: replacedCount,
      invite: {
        id: invite._id.toString(),
        email: invite.email,
        name: invite.name,
        role: invite.role,
        status: invite.status,
        subEntityId: invite.subEntityId || null,
        expiresAt: invite.expiresAt,
      },
      inviteUrl,
    });
  } catch (err: any) {
    return res.status(err?.status || 500).json({ error: err?.message || 'Unable to create host invite.' });
  }
});

router.get('/weddings/:weddingId/sender-status', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const agency = await getAgencyModel().findById(wedding.agencyId);
    let effective = resolveEffectiveWabaForWedding(agency, wedding);
    const force = req.query?.refresh === '1' || req.query?.force === '1';
    const staleMs = 10 * 60 * 1000;
    const isStale =
      !effective.portfolioMessagingLimitUpdatedAt ||
      Date.now() - new Date(effective.portfolioMessagingLimitUpdatedAt).getTime() > staleMs;
    if ((force || isStale) && effective.phoneNumberId && effective.phoneNumberId !== 'wedding_shared_channel') {
      await fetchWeddingPortfolioMessagingLimit({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        phoneNumberId: effective.phoneNumberId,
        accessToken: effective.accessToken,
        force,
      }).catch(() => null);
      const [freshAgency, freshWedding] = await Promise.all([
        getAgencyModel().findById(wedding.agencyId).lean(),
        getWeddingModelDef().findById(wedding._id).lean(),
      ]);
      effective = resolveEffectiveWabaForWedding(freshAgency, freshWedding);
    }

    const { accessToken: _hiddenToken, ...safeSender } = effective;
    return res.json({
      sender: safeSender,
      wabaConfig: agency ? formatSafeWabaConfig(agency) : null,
      pipoConfig: wedding.pipoConfig || {
        conciergeEnabled: false,
        culturalTone: 'warm_en',
        allowGuestRsvpUpdates: true,
        quietHoursEnabled: false,
      },
      dailyHostDigestEnabled: Boolean(wedding.dailyHostDigestEnabled),
      dailyHostDigestTime: wedding.dailyHostDigestTime || '20:00',
      dailyHostDigestLastSentDateKey: wedding.dailyHostDigestLastSentDateKey || null,
      vendorSnapshots: wedding.vendorSnapshots || {
        catererPhoneE164: '',
        catererT24Enabled: false,
        catererT6Enabled: false,
        hotelDeskSnapshotsEnabled: false,
      },
      galleryOptInCount: Array.isArray(wedding.galleryOptInPhones)
        ? wedding.galleryOptInPhones.length
        : 0,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/waba-override', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const agency = await getAgencyModel().findById(wedding.agencyId);
    const prevPid = wedding.wabaOverride?.phoneNumberId;

    if (req.body?.detachToPool === true) {
      const ov = wedding.wabaOverride;
      if (ov?.phoneNumberId && agency) {
        const pool = Array.isArray(agency.wabaPool) ? agency.wabaPool : [];
        const existingIdx = pool.findIndex(
          (p) => p.phoneNumberId === ov.phoneNumberId || (ov.wabaEntryId && p.entryId === ov.wabaEntryId)
        );
        if (existingIdx < 0) {
          pool.push({
            entryId: ov.wabaEntryId || `waba_${generateUrlToken(6).toLowerCase()}`,
            label: ov.label || wedding.title || 'Reusable Pool SIM',
            brandName: ov.brandName || agency.name,
            wabaId: ov.wabaId || agency.wabaConfig?.wabaId || 'waba_pool',
            phoneNumberId: ov.phoneNumberId,
            displayPhoneNumber: ov.displayPhoneNumber || ov.phoneNumberId,
            ...(ov.accessToken ? { accessToken: ov.accessToken } : {}),
            coExEnabled: ov.senderMode === 'host_coex' ? true : false,
            senderMode: ov.senderMode === 'host_coex' ? 'host_coex' : 'dedicated_cloud_api',
            portfolioMessagingLimit: ov.portfolioMessagingLimit,
            verifiedName: ov.verifiedName,
            connectionStatus: ov.connectionStatus || 'connected',
            monthlyServiceReplyMonth: getCurrentUtcMonthKey(),
            monthlyServiceReplyCount: 0,
            isDefault: false,
            connectedAt: new Date(),
          });
          agency.wabaPool = pool;
          agency.markModified('wabaPool');
          await agency.save();
          await syncAgencyToCoreTenant(agency).catch(() => null);
        }
      }
      wedding.wabaOverride = { useAgencyDefault: true, senderMode: 'agency_default', connectionStatus: 'connected' };
      wedding.markModified('wabaOverride');
      await wedding.save();
      await Promise.all([
        invalidateWeddingPhoneCache(prevPid),
        cacheDel(`wed:slug:${wedding.subdomainSlug}`),
      ]);
      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        eventName: 'sender.updated',
        audience: 'planner',
        data: { detachedToPool: true, senderMode: 'agency_default' },
      }).catch(() => null);
      return res.json({
        detachedToPool: true,
        wedding,
        wabaConfig: agency ? formatSafeWabaConfig(agency) : null,
      });
    }

    const useAgencyDefault = req.body?.useAgencyDefault !== false;
    if (useAgencyDefault) {
      wedding.wabaOverride = { useAgencyDefault: true, senderMode: 'agency_default', connectionStatus: 'connected' };
    } else {
      let nextPhoneNumberId = req.body?.phoneNumberId
        ? String(req.body.phoneNumberId).trim()
        : undefined;
      let nextWabaId = req.body?.wabaId ? String(req.body.wabaId).trim() : undefined;
      let nextDisplayPhone = req.body?.displayPhoneNumber
        ? String(req.body.displayPhoneNumber).trim()
        : undefined;
      let nextLabel = req.body?.label ? String(req.body.label).trim() : undefined;
      let nextBrand = req.body?.brandName ? String(req.body.brandName).trim() : undefined;
      let poolMatch: any = null;
      if (req.body?.wabaEntryId && Array.isArray(agency?.wabaPool)) {
        poolMatch = agency!.wabaPool.find((p: any) => p.entryId === String(req.body.wabaEntryId).trim());
        if (poolMatch) {
          nextPhoneNumberId = nextPhoneNumberId || poolMatch.phoneNumberId;
          nextWabaId = nextWabaId || poolMatch.wabaId;
          nextDisplayPhone = nextDisplayPhone || poolMatch.displayPhoneNumber;
          nextLabel = nextLabel || poolMatch.label;
          nextBrand = nextBrand || poolMatch.brandName;
        }
      }

      if (nextPhoneNumberId) {
        await assertWeddingPhoneNumberIdAvailable({
          phoneNumberId: nextPhoneNumberId,
          currentAgencyId: String(wedding.agencyId),
          currentCoreTenantId: agency?.coreTenantId ? String(agency.coreTenantId) : null,
        });
      }
      const nextToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
      const existingToken =
        wedding.wabaOverride?.accessToken && wedding.wabaOverride.accessToken.trim()
          ? encryptSecret(decryptSecret(wedding.wabaOverride.accessToken)) || wedding.wabaOverride.accessToken
          : poolMatch?.accessToken;
      const requestedMode = req.body?.senderMode;
      const resolvedSenderMode: 'agency_default' | 'dedicated_cloud_api' | 'host_coex' =
        requestedMode === 'host_coex'
          ? 'host_coex'
          : requestedMode === 'dedicated_cloud_api'
          ? 'dedicated_cloud_api'
          : req.body?.coExEnabled === true
          ? 'host_coex'
          : 'dedicated_cloud_api';

      wedding.wabaOverride = {
        useAgencyDefault: false,
        senderMode: resolvedSenderMode,
        wabaEntryId: req.body?.wabaEntryId ? String(req.body.wabaEntryId).trim() : undefined,
        label: nextLabel || wedding.title,
        brandName: nextBrand,
        displayPhoneNumber: nextDisplayPhone,
        phoneNumberId: nextPhoneNumberId,
        wabaId: nextWabaId,
        accessToken: nextToken ? encryptSecret(nextToken) : existingToken,
        coExEnabled: resolvedSenderMode === 'host_coex',
        connectionStatus: 'connected',
        ...(resolvedSenderMode === 'host_coex' ? { lastCoexActivityAt: new Date() } : {}),
        ...(poolMatch?.verifiedName ? { verifiedName: poolMatch.verifiedName } : {}),
        ...(poolMatch?.portfolioMessagingLimit ? { portfolioMessagingLimit: poolMatch.portfolioMessagingLimit } : {}),
      };
    }
    wedding.markModified('wabaOverride');
    await wedding.save();
    await Promise.all([
      invalidateWeddingPhoneCache(prevPid),
      invalidateWeddingPhoneCache(wedding.wabaOverride?.phoneNumberId),
      cacheDel(`wed:slug:${wedding.subdomainSlug}`),
    ]);
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'sender.updated',
      audience: 'planner',
      data: { senderMode: wedding.wabaOverride?.senderMode || 'agency_default' },
    }).catch(() => null);
    return res.json({ wedding });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.patch('/weddings/:weddingId/sender-profile', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const agency = await getAgencyModel().findById(wedding.agencyId).lean();
    const effective = resolveEffectiveWabaForWedding(agency, wedding);
    if (effective.senderMode === 'host_coex' || (effective.mode === 'wedding_override' && effective.coExEnabled)) {
      return res.status(403).json({
        code: 'COEX_PROFILE_MANAGED_IN_PHONE_APP',
        error: 'CoEx phone numbers update their DP and bio directly inside WhatsApp Business App.',
      });
    }
    if (!effective.phoneNumberId || effective.phoneNumberId === 'wedding_shared_channel') {
      return res.status(400).json({ error: 'Assign a dedicated Pure Cloud API phone number first.' });
    }

    const about = req.body?.about !== undefined ? String(req.body.about).trim().slice(0, 139) : undefined;
    const description =
      req.body?.description !== undefined ? String(req.body.description).trim().slice(0, 512) : undefined;
    const profilePictureUrl =
      req.body?.profilePictureUrl !== undefined ? String(req.body.profilePictureUrl).trim() : undefined;

    const tok = effective.accessToken;
    let syncedWithMeta = false;
    if (tok && tok.length > 15 && !tok.startsWith('mock_') && !tok.startsWith('demo_')) {
      try {
        await axios.post(
          `${getWeddingMetaGraphBaseUrl()}/${encodeURIComponent(effective.phoneNumberId)}/whatsapp_business_profile`,
          {
            messaging_product: 'whatsapp',
            ...(about !== undefined ? { about } : {}),
            ...(description !== undefined ? { description } : {}),
          },
          { headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, timeout: 8000 }
        );
        syncedWithMeta = true;
      } catch (metaErr: any) {
        return res.status(400).json({
          error: metaErr?.response?.data?.error?.message || metaErr.message || 'Meta profile update failed.',
        });
      }
    }

    wedding.wabaOverride = {
      ...(wedding.wabaOverride || { useAgencyDefault: false }),
      businessProfile: {
        about: about ?? wedding.wabaOverride?.businessProfile?.about,
        description: description ?? wedding.wabaOverride?.businessProfile?.description,
        profilePictureUrl: profilePictureUrl ?? wedding.wabaOverride?.businessProfile?.profilePictureUrl,
        updatedAt: new Date(),
      },
    };
    wedding.markModified('wabaOverride');
    await wedding.save();
    return res.json({ syncedWithMeta, businessProfile: wedding.wabaOverride.businessProfile });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/sender-display-name', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const agency = await getAgencyModel().findById(wedding.agencyId).lean();
    const effective = resolveEffectiveWabaForWedding(agency, wedding);
    if (effective.senderMode === 'host_coex' || (effective.mode === 'wedding_override' && effective.coExEnabled)) {
      return res.status(403).json({
        code: 'COEX_DISPLAY_NAME_MANAGED_IN_PHONE_APP',
        error: 'CoEx display names are managed inside the WhatsApp Business App.',
      });
    }
    const displayName = String(req.body?.displayName || '').trim();
    if (displayName.length < 2 || displayName.length > 120) {
      return res.status(400).json({ error: 'Display name must be 2–120 characters.' });
    }
    if (!effective.phoneNumberId || effective.phoneNumberId === 'wedding_shared_channel') {
      return res.status(400).json({ error: 'Assign a dedicated Pure Cloud API phone number first.' });
    }

    const tok = effective.accessToken;
    let submittedToMeta = false;
    if (tok && tok.length > 15 && !tok.startsWith('mock_') && !tok.startsWith('demo_')) {
      try {
        await axios.post(
          `${getWeddingMetaGraphBaseUrl()}/${encodeURIComponent(effective.phoneNumberId)}`,
          { new_display_name: displayName },
          { headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, timeout: 8000 }
        );
        submittedToMeta = true;
      } catch (metaErr: any) {
        return res.status(400).json({
          error: metaErr?.response?.data?.error?.message || metaErr.message || 'Display name submit failed.',
        });
      }
    }

    wedding.wabaOverride = {
      ...(wedding.wabaOverride || { useAgencyDefault: false, senderMode: 'dedicated_cloud_api' }),
      pendingDisplayName: displayName,
      newNameStatus: 'PENDING_REVIEW',
      nameStatus: wedding.wabaOverride?.nameStatus || 'PENDING_REVIEW',
    };
    wedding.markModified('wabaOverride');
    await wedding.save();
    return res.json({
      submittedToMeta,
      pendingDisplayName: wedding.wabaOverride.pendingDisplayName,
      newNameStatus: wedding.wabaOverride.newNameStatus,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/sender-activate-name', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const agency = await getAgencyModel().findById(wedding.agencyId).lean();
    const effective = resolveEffectiveWabaForWedding(agency, wedding);
    if (effective.senderMode === 'host_coex' || (effective.mode === 'wedding_override' && effective.coExEnabled)) {
      return res.status(403).json({
        code: 'COEX_REGISTER_BLOCKED',
        error: 'CoEx lines never call Cloud API /register.',
      });
    }
    const pin = String(req.body?.pin || '').trim();
    if (!/^\d{6}$/.test(pin)) {
      return res.status(400).json({ error: 'Enter your 6-digit two-step verification PIN.' });
    }
    if (!effective.phoneNumberId || effective.phoneNumberId === 'wedding_shared_channel') {
      return res.status(400).json({ error: 'Assign a dedicated Pure Cloud API phone number first.' });
    }

    const tok = effective.accessToken;
    let registeredWithMeta = false;
    if (tok && tok.length > 15 && !tok.startsWith('mock_') && !tok.startsWith('demo_')) {
      try {
        await axios.post(
          `${getWeddingMetaGraphBaseUrl()}/${encodeURIComponent(effective.phoneNumberId)}/register`,
          { messaging_product: 'whatsapp', pin },
          { headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, timeout: 10000 }
        );
        registeredWithMeta = true;
      } catch (metaErr: any) {
        return res.status(400).json({
          error: metaErr?.response?.data?.error?.message || metaErr.message || 'Meta /register failed.',
        });
      }
    }

    const nextVerifiedName = wedding.wabaOverride?.pendingDisplayName || wedding.wabaOverride?.verifiedName;
    wedding.wabaOverride = {
      ...(wedding.wabaOverride || { useAgencyDefault: false, senderMode: 'dedicated_cloud_api' }),
      verifiedName: nextVerifiedName,
      pendingDisplayName: undefined,
      nameStatus: 'APPROVED',
      newNameStatus: 'NONE',
      displayNameApprovedAt: new Date(),
    };
    wedding.markModified('wabaOverride');
    await wedding.save();
    return res.json({
      registeredWithMeta,
      verifiedName: wedding.wabaOverride.verifiedName,
      nameStatus: wedding.wabaOverride.nameStatus,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Flat Agency RBAC (`1 Super Admin + N Admins`) & `Request Edit Access`
// ---------------------------------------------------------------------------
router.get('/team', async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const isSuperAdmin = (req.weddingUser!.agencyRole || 'super_admin') === 'super_admin';
    const [agency, planners, weddings, editRequests] = await Promise.all([
      getAgencyModel().findById(agencyId).lean(),
      getWeddingUserModel()
        .find({ agencyId, role: 'planner' })
        .select('_id name phoneE164 email agencyRole weddingPermissions allowedWeddingIds isActive lastLoginAt createdAt')
        .sort({ createdAt: 1 })
        .lean(),
      getWeddingModelDef()
        .find(buildScopedWeddingMongoQuery(req.weddingUser!, { includeDemo: false }))
        .select('_id title subdomainSlug isDemo status startDate')
        .sort({ createdAt: -1 })
        .lean(),
      getEditAccessRequestModel()
        .find({
          agencyId,
          ...(isSuperAdmin ? {} : { requesterUserId: req.weddingUser!.userId }),
        })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);

    const maxAdminSeats = getAgencyMaxAdminSeats(agency?.entitlements);
    const superAdmins = planners.filter((p) => (p.agencyRole || 'super_admin') === 'super_admin');
    const admins = planners.filter((p) => p.agencyRole === 'admin');
    const usedAdminSeats = admins.filter((a) => a.isActive !== false).length;

    return res.json({
      superAdmin: superAdmins[0] ? normalizeWeddingUserPayload(superAdmins[0] as any) : null,
      admins: admins.map((a) => ({
        ...normalizeWeddingUserPayload(a as any),
        phoneE164: a.phoneE164 || '',
        email: a.email || '',
        isActive: a.isActive !== false,
        lastLoginAt: a.lastLoginAt || null,
      })),
      maxAdminSeats,
      usedAdminSeats,
      weddings: weddings.map((w) => ({
        _id: String(w._id),
        title: w.title,
        subdomainSlug: w.subdomainSlug,
        isDemo: Boolean(w.isDemo),
        status: w.status,
      })),
      editRequests: editRequests.map((r) => ({
        _id: String(r._id),
        weddingId: String(r.weddingId),
        weddingTitle: r.weddingTitle,
        requesterUserId: String(r.requesterUserId),
        requesterName: r.requesterName,
        requesterContact: r.requesterContact,
        note: r.note || '',
        status: r.status,
        reviewNote: r.reviewNote || '',
        reviewedByName: r.reviewedByName || '',
        reviewedAt: r.reviewedAt || null,
        createdAt: r.createdAt,
      })),
      isDevMode: process.env.NODE_ENV !== 'production',
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/team/admins', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const name = String(req.body?.name || '').trim();
    const rawPhone = req.body?.phone ? String(req.body.phone).trim() : '';
    const rawEmail = req.body?.email ? String(req.body.email).trim().toLowerCase() : '';
    if (!name) return res.status(400).json({ error: 'Admin name is required.' });
    const phoneE164 = rawPhone ? normalizeToE164(rawPhone, 'IN') || undefined : undefined;
    if (!phoneE164 && !rawEmail) {
      return res.status(400).json({ error: 'Provide a valid mobile number or email for this Event Lead.' });
    }

    const [agency, WeddingUser] = await Promise.all([
      getAgencyModel().findById(agencyId).lean(),
      Promise.resolve(getWeddingUserModel()),
    ]);
    const maxAdminSeats = getAgencyMaxAdminSeats(agency?.entitlements);
    const currentActiveAdmins = await WeddingUser.countDocuments({
      agencyId,
      role: 'planner',
      agencyRole: 'admin',
      isActive: true,
    });
    if (currentActiveAdmins >= maxAdminSeats) {
      return res.status(402).json({
        code: 'ADMIN_SEAT_LIMIT_REACHED',
        error: `Admin seat limit reached (${currentActiveAdmins}/${maxAdminSeats}). Upgrade your plan to invite more Event Leads.`,
      });
    }

    const existing = await WeddingUser.findOne({
      agencyId,
      role: 'planner',
      $or: [
        ...(phoneE164 ? [{ phoneE164 }] : []),
        ...(rawEmail ? [{ email: rawEmail }] : []),
      ],
    });
    if (existing) {
      return res.status(409).json({ error: 'A team member with this phone or email already exists.' });
    }

    const perms = normalizeAdminWeddingPermissions(req.body?.weddingPermissions, req.weddingUser!.userId);

    const admin = await WeddingUser.create({
      agencyId,
      role: 'planner',
      agencyRole: 'admin',
      name,
      ...(phoneE164 ? { phoneE164 } : {}),
      ...(rawEmail ? { email: rawEmail } : {}),
      weddingPermissions: perms,
      allowedWeddingIds: perms.map((p: any) => p.weddingId),
      invitedByUserId: new Types.ObjectId(req.weddingUser!.userId),
      isActive: true,
    });

    await syncWeddingUserToCoreMembership(admin).catch(() => null);

    return res.status(201).json({
      admin: {
        ...normalizeWeddingUserPayload(admin as any),
        phoneE164: admin.phoneE164 || '',
        email: admin.email || '',
        isActive: true,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/team/admins/:userId', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const WeddingUser = getWeddingUserModel();
    const admin = await WeddingUser.findOne({
      _id: req.params.userId,
      agencyId,
      role: 'planner',
      agencyRole: 'admin',
    });
    if (!admin) return res.status(404).json({ error: 'Admin user not found.' });

    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      admin.name = req.body.name.trim().slice(0, 100);
    }
    if (req.body?.phone !== undefined) {
      const rawPhone = String(req.body.phone || '').trim();
      if (!rawPhone) {
        admin.phoneE164 = undefined;
      } else {
        const nextPhone = normalizeToE164(rawPhone, 'IN');
        if (!nextPhone) return res.status(400).json({ error: 'Invalid mobile phone format.' });
        const collision = await WeddingUser.findOne({
          _id: { $ne: admin._id },
          agencyId,
          role: 'planner',
          phoneE164: nextPhone,
        }).lean();
        if (collision) {
          return res.status(409).json({ error: 'Another team member already uses this phone number.' });
        }
        admin.phoneE164 = nextPhone;
      }
    }
    if (req.body?.email !== undefined) {
      const nextEmail = String(req.body.email || '').trim().toLowerCase();
      if (!nextEmail) {
        admin.email = undefined;
      } else {
        const collision = await WeddingUser.findOne({
          _id: { $ne: admin._id },
          agencyId,
          role: 'planner',
          email: nextEmail,
        }).lean();
        if (collision) {
          return res.status(409).json({ error: 'Another team member already uses this email address.' });
        }
        admin.email = nextEmail;
      }
    }
    if (!admin.phoneE164 && !admin.email) {
      return res.status(400).json({ error: 'Event Lead must keep a mobile number or email.' });
    }
    if (typeof req.body?.isActive === 'boolean') {
      if (admin.isActive === false && req.body.isActive === true) {
        const agency = await getAgencyModel().findById(agencyId).lean();
        const maxAdminSeats = getAgencyMaxAdminSeats(agency?.entitlements);
        const currentActiveAdmins = await WeddingUser.countDocuments({
          _id: { $ne: admin._id },
          agencyId,
          role: 'planner',
          agencyRole: 'admin',
          isActive: true,
        });
        if (currentActiveAdmins >= maxAdminSeats) {
          return res.status(402).json({
            code: 'ADMIN_SEAT_LIMIT_REACHED',
            error: `Admin seat limit reached (${currentActiveAdmins}/${maxAdminSeats}). Upgrade your plan before reactivating.`,
          });
        }
      }
      admin.isActive = req.body.isActive;
    }
    if (Array.isArray(req.body?.weddingPermissions)) {
      const nextPerms = normalizeAdminWeddingPermissions(req.body.weddingPermissions, req.weddingUser!.userId);
      admin.weddingPermissions = nextPerms;
      admin.allowedWeddingIds = nextPerms.map((p: any) => p.weddingId);
    }

    await admin.save();
    if (admin.isActive === false) {
      await revokeWeddingUserFromCoreMembership(agencyId, admin).catch(() => null);
    } else {
      await syncWeddingUserToCoreMembership(admin).catch(() => null);
    }
    return res.json({
      admin: {
        ...normalizeWeddingUserPayload(admin as any),
        phoneE164: admin.phoneE164 || '',
        email: admin.email || '',
        isActive: admin.isActive !== false,
        lastLoginAt: admin.lastLoginAt || null,
      },
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.delete('/team/admins/:userId', requireWeddingSuperAdmin, async (req: Request, res: Response) => {
  try {
    const WeddingUser = getWeddingUserModel();
    const targetAdmin = await WeddingUser.findOne({
      _id: req.params.userId,
      agencyId: req.weddingUser!.agencyId,
      role: 'planner',
      agencyRole: 'admin',
    });
    if (!targetAdmin) return res.status(404).json({ error: 'Admin user not found.' });
    await WeddingUser.deleteOne({ _id: targetAdmin._id });
    await revokeWeddingUserFromCoreMembership(req.weddingUser!.agencyId, targetAdmin).catch(() => null);
    return res.json({ deleted: true });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/request-edit-access', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const currentAccess = getUserWeddingAccessLevel(
      req.weddingUser!,
      String(wedding.agencyId),
      String(wedding._id)
    );
    if (currentAccess === 'edit') {
      return res.json({ alreadyHasEdit: true });
    }
    const EditAccessRequest = getEditAccessRequestModel();
    const userDoc = await getWeddingUserModel()
      .findById(req.weddingUser!.userId)
      .select('name phoneE164 email')
      .lean();
    const contact = userDoc?.phoneE164 || userDoc?.email || req.weddingUser!.name;
    const note = req.body?.note ? String(req.body.note).trim().slice(0, 400) : '';

    let reqDoc = await EditAccessRequest.findOne({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      requesterUserId: req.weddingUser!.userId,
      status: 'pending',
    });
    if (reqDoc) {
      if (note) reqDoc.note = note;
      await reqDoc.save();
    } else {
      reqDoc = await EditAccessRequest.create({
        agencyId: wedding.agencyId,
        weddingId: wedding._id,
        weddingTitle: wedding.title,
        requesterUserId: new Types.ObjectId(req.weddingUser!.userId),
        requesterName: userDoc?.name || req.weddingUser!.name,
        requesterContact: contact,
        note,
        status: 'pending',
      });
    }

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'edit_access.requested',
      audience: 'planner',
      data: {
        requestId: String(reqDoc._id),
        weddingId: String(wedding._id),
        weddingTitle: wedding.title,
        requesterName: reqDoc.requesterName,
      },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: reqDoc.requesterName,
        summary: `${reqDoc.requesterName} requested Edit access for ${wedding.title}`,
        entityType: 'wedding',
        entityId: String(wedding._id),
      },
    }).catch(() => null);

    return res.status(201).json({ editRequest: reqDoc });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post(
  '/team/edit-requests/:requestId/resolve',
  requireWeddingSuperAdmin,
  async (req: Request, res: Response) => {
    try {
      const decision = req.body?.decision === 'approved' ? 'approved' : 'declined';
      const reviewNote = req.body?.reviewNote ? String(req.body.reviewNote).trim().slice(0, 400) : '';
      const EditAccessRequest = getEditAccessRequestModel();
      const requestDoc = await EditAccessRequest.findOne({
        _id: req.params.requestId,
        agencyId: req.weddingUser!.agencyId,
      });
      if (!requestDoc) return res.status(404).json({ error: 'Edit request not found.' });

      requestDoc.status = decision;
      requestDoc.reviewedByUserId = new Types.ObjectId(req.weddingUser!.userId);
      requestDoc.reviewedByName = req.weddingUser!.name;
      requestDoc.reviewedAt = new Date();
      if (reviewNote) requestDoc.reviewNote = reviewNote;
      await requestDoc.save();

      if (decision === 'approved') {
        const targetAdmin = await getWeddingUserModel().findOne({
          _id: requestDoc.requesterUserId,
          agencyId: req.weddingUser!.agencyId,
          role: 'planner',
        });
        if (targetAdmin) {
          const perms = targetAdmin.weddingPermissions || [];
          const idx = perms.findIndex((p) => String(p.weddingId) === String(requestDoc.weddingId));
          if (idx >= 0) {
            perms[idx].access = 'edit';
            perms[idx].grantedAt = new Date();
            perms[idx].grantedByUserId = new Types.ObjectId(req.weddingUser!.userId);
          } else {
            perms.push({
              weddingId: requestDoc.weddingId,
              access: 'edit',
              grantedAt: new Date(),
              grantedByUserId: new Types.ObjectId(req.weddingUser!.userId),
            });
          }
          targetAdmin.weddingPermissions = perms;
          if (!targetAdmin.allowedWeddingIds.some((id) => String(id) === String(requestDoc.weddingId))) {
            targetAdmin.allowedWeddingIds.push(requestDoc.weddingId);
          }
          await targetAdmin.save();
        }
      }

      await emitWeddingDomainEvent({
        agencyId: String(requestDoc.agencyId),
        weddingId: String(requestDoc.weddingId),
        eventName: 'edit_access.resolved',
        audience: 'planner',
        data: {
          requestId: String(requestDoc._id),
          decision,
          requesterUserId: String(requestDoc.requesterUserId),
          weddingId: String(requestDoc.weddingId),
        },
        activity: {
          actorRole: 'planner',
          actorId: req.weddingUser!.userId,
          actorName: req.weddingUser!.name,
          summary: `${decision === 'approved' ? 'Approved' : 'Declined'} Edit access for ${requestDoc.requesterName} (${requestDoc.weddingTitle})`,
          entityType: 'wedding',
          entityId: String(requestDoc.weddingId),
        },
      }).catch(() => null);

      return res.json({ editRequest: requestDoc });
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }
  }
);

/**
 * Local-Dev-Only RBAC Persona Switcher (`POST /api/wedding/planner/dev/switch-persona`):
 * Strictly returns 403 in production. Switches between super_admin / admin_edit / admin_view.
 */
router.post('/dev/switch-persona', async (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Dev persona switching is disabled in production.' });
  }
  try {
    const persona = String(req.body?.persona || 'super_admin');
    const agencyId = req.weddingUser!.agencyId;
    const WeddingUser = getWeddingUserModel();
    const weddings = await getWeddingModelDef()
      .find({ agencyId })
      .sort({ isDemo: 1, createdAt: -1 })
      .select('_id')
      .lean();
    const allWeddingIds = weddings.map((w) => w._id as Types.ObjectId);

    let targetUser = null as any;
    if (persona === 'super_admin') {
      targetUser = await WeddingUser.findOne({
        agencyId,
        role: 'planner',
        $or: [{ agencyRole: 'super_admin' }, { agencyRole: { $exists: false } }],
      }).sort({ createdAt: 1 });
    } else if (persona === 'admin_edit' || persona === 'admin_view') {
      const accessMode = persona === 'admin_edit' ? 'edit' : 'view';
      const email =
        persona === 'admin_edit'
          ? 'lead.edit@tharoevents.dev'
          : 'coordinator.view@tharoevents.dev';
      const name =
        persona === 'admin_edit'
          ? 'Priya Nair (Event Lead · Edit)'
          : 'Karan Malhotra (Coordinator · View)';
      targetUser = await WeddingUser.findOne({ agencyId, role: 'planner', email });
      if (!targetUser) {
        targetUser = await WeddingUser.create({
          agencyId,
          role: 'planner',
          agencyRole: 'admin',
          name,
          email,
          weddingPermissions: allWeddingIds.map((wid) => ({
            weddingId: wid,
            access: accessMode,
            grantedAt: new Date(),
          })),
          allowedWeddingIds: allWeddingIds,
          isActive: true,
        });
      } else {
        targetUser.agencyRole = 'admin';
        targetUser.weddingPermissions = allWeddingIds.map((wid) => ({
          weddingId: wid,
          access: accessMode,
          grantedAt: new Date(),
        }));
        targetUser.allowedWeddingIds = allWeddingIds;
        await targetUser.save();
      }
    }

    if (!targetUser) {
      return res.status(404).json({ error: 'Target dev persona not found.' });
    }
    await syncWeddingUserToCoreMembership(targetUser).catch(() => null);
    const payload = normalizeWeddingUserPayload(targetUser);
    const token = signWeddingUserJwt(payload);
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    res.cookie(PLANNER_COOKIE_NAME, token, buildFirstPartyCookieOptions(expiresAt, req));
    return res.json({ user: payload });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/**
 * Planner Apply Host Kickoff Intake (`POST /weddings/:weddingId/host-intake/apply`):
 * Applies parent spellings, crest, and gift policy submitted via Host Lounge Kickoff Checklist.
 */
router.post('/weddings/:weddingId/host-intake/apply', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const intake = wedding.hostIntake;
    if (!intake || intake.status === 'not_started') {
      return res.status(400).json({ error: 'No Host Kickoff intake submission found to apply.' });
    }
    if (intake.brideFather || intake.brideMother || intake.groomFather || intake.groomMother || intake.brideParents || intake.groomParents) {
      const nextParents = normalizeSplitParentsInput(intake, wedding.parentsNames);
      wedding.parentsNames = nextParents || {};
      wedding.markModified('parentsNames');
    }
    if (intake.sacredCrest) {
      wedding.sacredCrest = intake.sacredCrest;
    }
    if (intake.giftPolicy) {
      const currentRsvp = wedding.rsvpConfig || ({} as any);
      wedding.rsvpConfig = {
        ...currentRsvp,
        giftPolicy: intake.giftPolicy,
        ...(intake.giftPolicyNote ? { giftPolicyNote: intake.giftPolicyNote } : {}),
      };
      wedding.markModified('rsvpConfig');
    }

    if (req.body?.royalHaveliEtiquette && typeof req.body.royalHaveliEtiquette === 'object') {
      const sanitizedEtiquette = sanitizeRoyalHaveliEtiquetteInput(req.body.royalHaveliEtiquette);
      wedding.royalHaveliEtiquette = {
        ...(wedding.royalHaveliEtiquette || {}),
        ...sanitizedEtiquette,
      };
      wedding.markModified('royalHaveliEtiquette');
    }
    wedding.hostIntake = {
      ...intake,
      status: 'applied',
      appliedAt: new Date(),
    };
    wedding.markModified('hostIntake');
    await wedding.save();
    return res.json({ wedding });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Agency-Wide Master Contacts Phonebook (`GET/POST/PATCH/DELETE /planner/contacts` + Promote to Wedding).
 */
router.get('/contacts', async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const q = String(req.query.q || '').trim();
    const sourceFile = String(req.query.sourceFile || '').trim();
    const familyTag = String(req.query.familyTag || '').trim();
    const customTag = String(req.query.customTag || '').trim();
    const weddingId = String(req.query.weddingId || '').trim();
    const statusFilter = String(req.query.status || 'all').trim(); // 'all' | 'unpromoted' | 'promoted'
    const sortBy = String(req.query.sort || 'az').trim(); // 'az' | 'newest'

    const WeddingContact = getWeddingContactModel();
    let isDemoContext = false;
    if (weddingId && Types.ObjectId.isValid(weddingId)) {
      const targetWedding = await getWeddingModelDef()
        .findOne({ _id: weddingId, agencyId })
        .select('_id isDemo')
        .lean();
      if (targetWedding?.isDemo) {
        isDemoContext = true;
        if (isWeddingDemoModeAvailable()) {
          await ensureDemoContactsSeeded(agencyId, targetWedding._id as Types.ObjectId);
        }
      }
    }

    const scopeMatch: Record<string, any> = isDemoContext
      ? { agencyId, isDemo: true }
      : { agencyId, isDemo: { $ne: true } };

    const filter: Record<string, any> = { ...scopeMatch };
    if (sourceFile && sourceFile !== 'all') filter.sourceFile = sourceFile;
    if (familyTag && familyTag !== 'all') filter.familyTag = familyTag;
    if (customTag && customTag !== 'all') filter.customTags = customTag;
    if (weddingId && Types.ObjectId.isValid(weddingId)) {
      const widObj = new Types.ObjectId(weddingId);
      if (statusFilter === 'promoted') filter.linkedWeddingIds = widObj;
      else if (statusFilter === 'unpromoted') filter.linkedWeddingIds = { $ne: widObj };
    }
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { fullName: { $regex: escaped, $options: 'i' } },
        { phoneE164: { $regex: escaped, $options: 'i' } },
        { familyTag: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } },
      ];
    }

    const [contacts, sourceFiles, familyTags, customTags, totalCount] = await Promise.all([
      WeddingContact.find(filter)
        .sort(sortBy === 'newest' ? { createdAt: -1 } : { fullName: 1 })
        .limit(500)
        .lean(),
      WeddingContact.distinct('sourceFile', { ...scopeMatch, sourceFile: { $nin: [null, ''] } }),
      WeddingContact.distinct('familyTag', { ...scopeMatch, familyTag: { $nin: [null, ''] } }),
      WeddingContact.distinct('customTags', { ...scopeMatch, customTags: { $nin: [null, ''] } }),
      WeddingContact.countDocuments(scopeMatch),
    ]);

    return res.json({
      contacts,
      sourceFiles: sourceFiles.filter(Boolean).sort(),
      familyTags: familyTags.filter(Boolean).sort(),
      customTags: customTags.filter(Boolean).sort(),
      totalCount,
      isDemoContext,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/contacts', async (req: Request, res: Response) => {
  try {
    const agencyId = req.weddingUser!.agencyId;
    const fullName = String(req.body?.fullName || '').trim();
    const phoneE164 = normalizeToE164(String(req.body?.phone || req.body?.phoneE164 || ''), 'IN');
    if (!fullName || !phoneE164) {
      return res.status(400).json({ error: 'Valid contact name and phone number are required.' });
    }
    const WeddingContact = getWeddingContactModel();
    const contact = await WeddingContact.findOneAndUpdate(
      { agencyId, phoneE164, fullName },
      {
        $set: {
          salutation: String(req.body?.salutation || 'Dear').trim() || 'Dear',
          email: req.body?.email ? String(req.body.email).trim().toLowerCase() : undefined,
          sourceFile: req.body?.sourceFile ? String(req.body.sourceFile).trim() : 'Manual Entry',
          sourceType: 'manual',
          defaultSide: ['bride', 'groom', 'both'].includes(req.body?.defaultSide)
            ? req.body.defaultSide
            : 'bride',
          defaultOrigin: ['local', 'outstation', 'nri'].includes(req.body?.defaultOrigin)
            ? req.body.defaultOrigin
            : 'outstation',
          familyTag: req.body?.familyTag ? String(req.body.familyTag).trim().slice(0, 80) : undefined,
          customTags: Array.isArray(req.body?.customTags)
            ? Array.from(new Set(req.body.customTags.map((t: any) => String(t || '').trim()).filter(Boolean))).slice(0, 12)
            : [],
          notes: req.body?.notes ? String(req.body.notes).trim().slice(0, 400) : undefined,
          isDemo:
            Boolean(req.body?.isDemo) &&
            (process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO_IN_PROD === '1'),
        },
        $setOnInsert: { linkedWeddingIds: [] },
      },
      { upsert: true, new: true }
    );
    return res.status(201).json({ contact });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/contacts/import/stage', upload.single('file'), async (req: Request, res: Response) => {
  try {
    if (!req.file?.buffer) {
      return res.status(400).json({ error: 'Upload a .vcf, .csv, or .xlsx contact file.' });
    }
    const staged = await stageAgencyContactsImport({
      agencyId: req.weddingUser!.agencyId,
      weddingId: req.body?.weddingId ? String(req.body.weddingId) : undefined,
      fileBuffer: req.file.buffer,
      fileName: req.file.originalname || 'contacts.csv',
      defaultSide: ['bride', 'groom', 'both'].includes(req.body?.defaultSide)
        ? req.body.defaultSide
        : undefined,
      defaultOrigin: ['local', 'outstation', 'nri'].includes(req.body?.defaultOrigin)
        ? req.body.defaultOrigin
        : undefined,
      defaultFamilyTag: req.body?.defaultFamilyTag ? String(req.body.defaultFamilyTag).trim() : undefined,
    });
    return res.json(staged);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/contacts/import/commit', async (req: Request, res: Response) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (rows.length === 0) {
      return res.status(400).json({ error: 'No valid contact rows provided to commit.' });
    }
    const summary = await commitAgencyContactsImport({
      agencyId: req.weddingUser!.agencyId,
      sourceFile: req.body?.sourceFile ? String(req.body.sourceFile).trim() : undefined,
      sourceType: req.body?.sourceType,
      isDemo:
        Boolean(req.body?.isDemo) &&
        (process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO_IN_PROD === '1'),
      rows,
    });
    return res.status(201).json(summary);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/contacts/:contactId', async (req: Request, res: Response) => {
  try {
    const contact = await getWeddingContactModel().findOne({
      _id: req.params.contactId,
      agencyId: req.weddingUser!.agencyId,
    });
    if (!contact) return res.status(404).json({ error: 'Contact not found.' });
    if (req.body?.fullName !== undefined && String(req.body.fullName).trim()) {
      contact.fullName = String(req.body.fullName).trim();
    }
    const rawPhoneInput =
      req.body?.phoneE164 !== undefined ? req.body.phoneE164 : req.body?.phone;
    if (rawPhoneInput !== undefined) {
      const normPhone = normalizeToE164(String(rawPhoneInput), 'IN');
      if (!normPhone) {
        return res.status(400).json({ error: 'Valid phone number is required.' });
      }
      contact.phoneE164 = normPhone;
    }
    if (req.body?.salutation !== undefined) contact.salutation = String(req.body.salutation).trim();
    if (req.body?.email !== undefined) {
      contact.email = String(req.body.email || '').trim().toLowerCase() || undefined;
    }
    if (['bride', 'groom', 'both'].includes(req.body?.defaultSide)) {
      contact.defaultSide = req.body.defaultSide;
    }
    if (['local', 'outstation', 'nri'].includes(req.body?.defaultOrigin)) {
      contact.defaultOrigin = req.body.defaultOrigin;
    }
    if (req.body?.familyTag !== undefined) {
      contact.familyTag = String(req.body.familyTag || '').trim().slice(0, 80) || undefined;
    }
    if (Array.isArray(req.body?.customTags)) {
      const cleanedTags: string[] = Array.from(
        new Set(req.body.customTags.map((t: any) => String(t || '').trim()).filter((t: string) => Boolean(t)))
      );
      contact.customTags = cleanedTags.slice(0, 12);
    }
    if (req.body?.notes !== undefined) {
      contact.notes = String(req.body.notes || '').trim().slice(0, 400) || undefined;
    }
    await contact.save();
    return res.json({ contact });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'Another contact with this phone number and name already exists.' });
    }
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/contacts/:contactId', async (req: Request, res: Response) => {
  try {
    const deleted = await getWeddingContactModel().findOneAndDelete({
      _id: req.params.contactId,
      agencyId: req.weddingUser!.agencyId,
    });
    if (!deleted) return res.status(404).json({ error: 'Contact not found.' });
    return res.json({ deleted: true, contactId: String(deleted._id) });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/contacts/promote', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const contactIds = Array.isArray(req.body?.contactIds) ? req.body.contactIds.map(String) : [];
    const summary = await promoteContactsToHouseholds({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      contactIds,
      functionGroupId: req.body?.functionGroupId
        ? String(req.body.functionGroupId)
        : req.body?.inviteTierId
        ? String(req.body.inviteTierId)
        : undefined,
      sideOverride: ['bride', 'groom', 'both'].includes(req.body?.sideOverride)
        ? req.body.sideOverride
        : undefined,
      originOverride: normalizeGuestOriginInput(req.body?.originOverride) || undefined,
      groupSharedPhones: req.body?.groupSharedPhones !== false,
    });
    return res.status(201).json(summary);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

// Table QR route retired in Phase 1 (backup: backup/moments-future-scope).

// ---------------------------------------------------------------------------
// Phase 8B: Check-In & ID Pack ZIP, Hospitality Desk Links & OCR Review Queue
// ---------------------------------------------------------------------------
router.post('/weddings/:weddingId/exports/hotel-id-zip', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const rawScope = String(req.body?.rowScope || '').trim() as HospitalityRowScope;
    const rowScope = VALID_HOSPITALITY_ROW_SCOPES.includes(rawScope) ? rawScope : undefined;
    const configOverride =
      req.body?.configOverride && typeof req.body.configOverride === 'object'
        ? req.body.configOverride
        : undefined;
    await streamHotelReadyIdZip({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      hotelName: typeof req.body?.hotelName === 'string' ? req.body.hotelName : undefined,
      tower: typeof req.body?.tower === 'string' ? req.body.tower : undefined,
      rowScope,
      configOverride,
      actorUserId: req.weddingUser?.userId,
      actorName: req.weddingUser?.name || 'Planner',
      res,
    });
  } catch (err: any) {
    if (!res.headersSent) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    res.end();
  }
});

router.patch('/weddings/:weddingId/hospitality-config', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const nextConfig = sanitizeHospitalityConfig(
      req.body?.hospitalityConfig || req.body,
      resolveEffectiveHospitalityConfig(wedding)
    );
    wedding.hospitalityConfig = nextConfig;
    wedding.markModified('hospitalityConfig');
    await wedding.save();

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'hospitality_config.updated',
      audience: 'all',
      data: { updated: true },
    }).catch(() => {});

    return res.json({ hospitalityConfig: nextConfig });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/hotel-desk-links', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const rooms = await getRoomModel()
      .find({ weddingId: wedding._id })
      .select('hotelName wing visibility')
      .lean();
    const hotelNames = Array.from(
      new Set(rooms.map((r: any) => String(r.hotelName || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    const wingsByHotel: Record<string, string[]> = {};
    for (const r of rooms as any[]) {
      const h = String(r.hotelName || '').trim();
      const w = String(r.wing || '').trim();
      if (!h || !w) continue;
      if (!wingsByHotel[h]) wingsByHotel[h] = [];
      if (!wingsByHotel[h].includes(w)) wingsByHotel[h].push(w);
    }
    for (const h of Object.keys(wingsByHotel)) {
      wingsByHotel[h].sort((a, b) => a.localeCompare(b));
    }
    const weddingConfig = resolveEffectiveHospitalityConfig(wedding);
    const links = (wedding.hotelDeskLinks || []).map((l: any) => ({
      _id: String(l._id),
      hotelName: l.hotelName,
      token: l.enabled ? l.token : undefined,
      hasPin: Boolean(l.hasPin || l.pinHash),
      enabled: Boolean(l.enabled),
      useWeddingDefault: l.useWeddingDefault !== false,
      customConfig: l.customConfig ? sanitizeHospitalityConfig(l.customConfig, weddingConfig) : undefined,
      createdAt: l.createdAt,
      rotatedAt: l.rotatedAt || null,
      revokedAt: l.revokedAt || null,
    }));
    return res.json({ hotelNames, wingsByHotel, hospitalityConfig: weddingConfig, links });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/hotel-desk-links', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const hotelName = String(req.body?.hotelName || '').trim().slice(0, 140);
    if (!hotelName) {
      return res.status(400).json({ error: 'hotelName is required.' });
    }
    if (!Array.isArray(wedding.hotelDeskLinks)) wedding.hotelDeskLinks = [];
    let existing = wedding.hotelDeskLinks.find(
      (l: any) => String(l.hotelName || '').toLowerCase() === hotelName.toLowerCase()
    );
    const pinRaw = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (pinRaw && !/^\d{4}$/.test(pinRaw)) {
      return res.status(400).json({ error: 'Hotel Desk PIN must be exactly 4 digits.' });
    }
    const weddingConfig = resolveEffectiveHospitalityConfig(wedding);
    const hasUseDefaultFlag = typeof req.body?.useWeddingDefault === 'boolean';
    const hasCustomConfig = req.body?.customConfig && typeof req.body.customConfig === 'object';

    if (!existing) {
      const useDefault = hasUseDefaultFlag ? req.body.useWeddingDefault : true;
      const created: any = {
        _id: new Types.ObjectId(),
        hotelName,
        token: generateUrlToken(24),
        hasPin: Boolean(pinRaw),
        pinHash: pinRaw ? hashWeddingSecret(pinRaw, 'hotel_desk_pin_v1') : undefined,
        enabled: req.body?.enabled !== false,
        useWeddingDefault: useDefault,
        ...(hasCustomConfig
          ? { customConfig: sanitizeHospitalityConfig(req.body.customConfig, weddingConfig) }
          : {}),
        createdAt: new Date(),
      };
      wedding.hotelDeskLinks.push(created);
      existing = wedding.hotelDeskLinks[wedding.hotelDeskLinks.length - 1];
    } else {
      existing.hotelName = hotelName;
      if (typeof req.body?.enabled === 'boolean') {
        existing.enabled = req.body.enabled;
        if (existing.enabled) existing.revokedAt = undefined;
        else existing.revokedAt = new Date();
      }
      if (req.body?.rotate === true || !existing.token) {
        existing.token = generateUrlToken(24);
        existing.rotatedAt = new Date();
        existing.enabled = req.body?.enabled !== false;
        if (existing.enabled) existing.revokedAt = undefined;
      }
      if (req.body?.clearPin === true) {
        existing.pinHash = undefined;
        existing.hasPin = false;
      } else if (pinRaw) {
        existing.pinHash = hashWeddingSecret(pinRaw, 'hotel_desk_pin_v1');
        existing.hasPin = true;
      }
      if (hasUseDefaultFlag) {
        existing.useWeddingDefault = req.body.useWeddingDefault;
      }
      if (hasCustomConfig) {
        existing.customConfig = sanitizeHospitalityConfig(req.body.customConfig, weddingConfig);
      }
    }

    wedding.markModified('hotelDeskLinks');
    await wedding.save();

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'hotel_desk_link.updated',
      audience: 'all',
      data: { hotelName: existing.hotelName, enabled: Boolean(existing.enabled) },
    }).catch(() => {});

    return res.status(200).json({
      link: {
        _id: String(existing._id),
        hotelName: existing.hotelName,
        token: existing.enabled ? existing.token : undefined,
        hasPin: Boolean(existing.hasPin || existing.pinHash),
        enabled: Boolean(existing.enabled),
        useWeddingDefault: existing.useWeddingDefault !== false,
        customConfig: existing.customConfig
          ? sanitizeHospitalityConfig(existing.customConfig, weddingConfig)
          : undefined,
        createdAt: existing.createdAt,
        rotatedAt: existing.rotatedAt || null,
        revokedAt: existing.revokedAt || null,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/hotel-desk-links/:linkId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const link = (wedding.hotelDeskLinks || []).find((l: any) => String(l._id) === String(req.params.linkId));
    if (!link) return res.status(404).json({ error: 'Hotel desk link not found.' });
    link.enabled = false;
    link.revokedAt = new Date();
    wedding.markModified('hotelDeskLinks');
    await wedding.save();

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'hotel_desk_link.updated',
      audience: 'all',
      data: { hotelName: link.hotelName, enabled: false },
    }).catch(() => {});

    return res.json({ ok: true, linkId: String(link._id) });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/ocr-status', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    return res.json(getWeddingOcrEngineStatus(wedding));
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post(
  '/weddings/:weddingId/households/:householdId/ocr-upload',
  upload.array('files', 10),
  async (req: Request, res: Response) => {
    try {
      const wedding = await loadPlannerScopedWedding(req);
      const Household = getHouseholdModel();
      const hh = await Household.findOne({
        _id: req.params.householdId,
        weddingId: wedding._id,
        agencyId: wedding.agencyId,
      });
      if (!hh) return res.status(404).json({ error: 'Household not found.' });

      const uploadedFiles = Array.isArray((req as any).files)
        ? ((req as any).files as Array<{ originalname: string; mimetype: string; buffer: Buffer; size?: number }>)
        : [];
      const out = await processPlannerHouseholdDocumentBatch({
        wedding,
        household: hh,
        files: uploadedFiles,
      });
      return res.status(201).json(out);
    } catch (err: any) {
      return res.status(err.status || 400).json({ error: err.message, code: err.code });
    }
  }
);

router.get('/weddings/:weddingId/ocr-review-queue', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const households = await getHouseholdModel()
      .find({
        weddingId: wedding._id,
        agencyId: wedding.agencyId,
        'ocrReviewQueue.0': { $exists: true },
      })
      .select('householdName side members._id members.fullName ocrReviewQueue')
      .lean();

    const items: any[] = [];
    let needsReviewCount = 0;
    for (const hh of households) {
      for (const q of hh.ocrReviewQueue || []) {
        if (q.status === 'discarded' || q.status === 'undone') continue;
        if (q.status === 'needs_review') needsReviewCount += 1;
        const hydratedItem = hydrateOcrReviewItemForPlanner(q, wedding);
        items.push({
          _id: String(q._id),
          householdId: String(hh._id),
          householdName: hh.householdName,
          side: hh.side,
          members: (hh.members || []).map((m: any) => ({ _id: String(m._id), fullName: m.fullName })),
          kind: q.kind,
          status: q.status,
          confidence: q.confidence,
          sourceChannel: q.sourceChannel,
          fileName: q.fileName || '',
          mimeType: q.mimeType || '',
          hasFile: Boolean(q.storageKey),
          matchedMemberIds: (q.matchedMemberIds || []).map(String),
          extractedTicket: hydratedItem.extractedTicket || null,
          extractedId: hydratedItem.extractedId || null,
          createdAt: q.createdAt,
          reviewedAt: q.reviewedAt || null,
        });
      }
    }
    items.sort((a, b) => {
      if (a.status === 'needs_review' && b.status !== 'needs_review') return -1;
      if (b.status === 'needs_review' && a.status !== 'needs_review') return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return res.json({ needsReviewCount, items, venueTimezone: wedding.venueTimezone || 'Asia/Kolkata' });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/households/:householdId/ocr-review/:itemId/preview', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const hh = await getHouseholdModel()
      .findOne({ _id: req.params.householdId, weddingId: wedding._id, agencyId: wedding.agencyId })
      .lean();
    if (!hh) return res.status(404).json({ error: 'Household not found.' });
    const item = (hh.ocrReviewQueue || []).find((q: any) => String(q._id) === String(req.params.itemId));
    if (!item?.storageKey) return res.status(404).json({ error: 'Preview file not available.' });

    assertValidWeddingStorageKey(item.storageKey, {
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
    });

    if (item.kind === 'id_doc') {
      const objStream = await getStorageAdapter().getObjectStream(item.storageKey);
      if (!objStream) return res.status(404).json({ error: 'Document not found.' });
      const chunks: Buffer[] = [];
      for await (const chunk of objStream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const wm = await buildWatermarkedIdAsset(
        Buffer.concat(chunks),
        item.mimeType || item.storageKey,
        `Planner Review - ${wedding.title}`,
        wedding.maskSensitiveIds === false ? 'GUEST ID PROOF' : 'MASKED GUEST ID PROOF'
      );
      res.setHeader('Content-Type', wm.contentType);
      res.setHeader('Cache-Control', 'no-store');
      return res.send(wm.buffer);
    }

    const url = await getStorageAdapter().createPresignedDownloadUrl(item.storageKey, 180, item.fileName);
    return res.json({ url, fileName: item.fileName, mimeType: item.mimeType });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/households/:householdId/ocr-review/:itemId/confirm', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await confirmOcrReviewItem({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      householdId: String(req.params.householdId),
      itemId: String(req.params.itemId),
      actorUserId: req.weddingUser!.userId,
      edits: req.body?.edits || req.body || {},
    });
    return res.json({ ok: true, item: out.item });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/households/:householdId/ocr-review/:itemId/discard', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await discardOcrReviewItem({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      householdId: String(req.params.householdId),
      itemId: String(req.params.itemId),
      actorUserId: req.weddingUser!.userId,
    });
    return res.json({ ok: true, item: out.item });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/households/:householdId/ocr-review/:itemId/undo', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await undoAutoAppliedOcrItem({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      householdId: String(req.params.householdId),
      itemId: String(req.params.itemId),
      actorUserId: req.weddingUser!.userId,
    });
    return res.json({ ok: true, item: out.item });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Phase 8.1: Host Magic Links, Daily 8 PM Host Digest, Vendor Snapshots & Crew Briefing
// ---------------------------------------------------------------------------
router.post('/weddings/:weddingId/hosts/:hostUserId/magic-link', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await issueHostMagicLink({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      hostUserId: String(req.params.hostUserId),
      ttlHours: req.body?.ttlHours ? Number(req.body.ttlHours) : 72,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/hosts/:hostUserId/magic-link', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await revokeHostMagicLink({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      hostUserId: String(req.params.hostUserId),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// Daily 8 PM Host Digest routes retired in Phase 1 (backup: backup/moments-future-scope).

router.patch('/weddings/:weddingId/vendor-snapshots/config', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const cur = wedding.vendorSnapshots || {};
    const country = resolveCountryIso2(wedding.venueCountry);
    let cleanPhone = cur.catererPhoneE164 || '';
    if (req.body?.catererPhoneE164 !== undefined) {
      const raw = String(req.body.catererPhoneE164 || '').trim();
      cleanPhone = raw ? normalizeToE164(raw, country) || raw : '';
    }
    wedding.vendorSnapshots = {
      ...cur,
      catererPhoneE164: cleanPhone || undefined,
      ...(req.body?.catererT24Enabled !== undefined
        ? { catererT24Enabled: Boolean(req.body.catererT24Enabled) }
        : {}),
      ...(req.body?.catererT6Enabled !== undefined
        ? { catererT6Enabled: Boolean(req.body.catererT6Enabled) }
        : {}),
      ...(req.body?.hotelDeskSnapshotsEnabled !== undefined
        ? { hotelDeskSnapshotsEnabled: Boolean(req.body.hotelDeskSnapshotsEnabled) }
        : {}),
    };
    wedding.markModified('vendorSnapshots');
    await wedding.save();
    await syncWeddingConfigToAutomationRules(wedding).catch(() => null);
    return res.json({ vendorSnapshots: wedding.vendorSnapshots });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/vendor-snapshots/send', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const target = req.body?.target;
    if (!['caterer_t24', 'caterer_t6', 'hotel_desk_t24'].includes(String(target || ''))) {
      return res.status(400).json({ error: 'Invalid vendor snapshot target.' });
    }
    const out = await triggerVendorSnapshotDispatch({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      target,
      phoneE164: req.body?.phoneE164,
      hotelName: req.body?.hotelName,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Phase 8.2: Wedding Automate Engine (8 Seeded Blueprints, Custom Rules, Preview, Test Send & Run Logs)
// ---------------------------------------------------------------------------
const VALID_AUTOMATION_CATEGORIES = new Set<WeddingAutomationCategory>([
  'rsvp',
  'ceremonies',
  'logistics',
  'vendors_hosts',
  'post_wedding',
]);

const VALID_AUTOMATION_TRIGGERS = new Set<WeddingAutomationTriggerType>([
  'rsvp_pending_chaser',
  'ceremony_briefing',
  'missing_travel_nudge',
  'missing_id_nudge',
  'room_reveal_alert',
  'vendor_snapshots',
  'custom_schedule',
]);

const RETIRED_AUTOMATION_RULE_KEYS = new Set(['daily_host_digest', 'post_wedding_album_blast']);

router.get('/weddings/:weddingId/automations', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const [allRules, agency, ceremonies] = await Promise.all([
      ensureWeddingAutomationRulesSeeded(String(wedding.agencyId), String(wedding._id)),
      getAgencyModel().findById(wedding.agencyId).lean(),
      getCeremonyModel().find({ weddingId: wedding._id, agencyId: wedding.agencyId }).lean(),
    ]);
    const rules = allRules.filter((r) => !RETIRED_AUTOMATION_RULE_KEYS.has(String(r.ruleKey || '')));

    const activeRules = rules.filter((r) => r.enabled).length;
    const scheduledRuns = rules.filter((r) => r.enabled && Boolean(r.nextRunAt)).length;
    const messagesSent = rules.reduce((sum, r) => sum + Number(r.sentCount || 0), 0);
    const skippedProtected = rules.reduce((sum, r) => sum + Number(r.skippedCount || 0), 0);
    const sender = resolveEffectiveWabaForWedding(agency, wedding);

    return res.json({
      rules: rules.map((r) => ({
        ...r.toObject(),
        _id: String(r._id),
        agencyId: String(r.agencyId),
        weddingId: String(r.weddingId),
        nextRunAt: r.nextRunAt || computeNextRunAt(wedding, r, ceremonies) || null,
      })),
      kpis: {
        activeRules,
        scheduledRuns,
        messagesSent,
        skippedProtected,
      },
      venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
      officialAlbumUrl: wedding.officialAlbumUrl || '',
      senderStatus: {
        senderMode: sender.senderMode,
        connectionStatus: sender.connectionStatus,
        label: sender.label,
        displayPhoneNumber: sender.displayPhoneNumber,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/automations/sync', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const force = req.body?.force === true;
    const dispatchNow = req.body?.dispatchNow === true;
    const [legacySync, autoSweep] = await Promise.all([
      syncWeddingAutomatedReminders({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
      }),
      runWeddingAutomationSweep(new Date(), {
        weddingId: String(wedding._id),
        force,
      }),
    ]);
    const dispatchOut = dispatchNow
      ? await dispatchDueWeddingMessageJobs(
          Number(req.body?.limit || 50),
          String(wedding._id)
        )
      : null;
    return res.json({ legacySync, autoSweep, dispatchOut });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/automations', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const name = String(req.body?.name || '').trim().slice(0, 120);
    if (name.length < 2) {
      return res.status(400).json({ error: 'Automation rule name must be at least 2 characters.' });
    }
    const category = VALID_AUTOMATION_CATEGORIES.has(req.body?.category)
      ? (req.body.category as WeddingAutomationCategory)
      : 'ceremonies';
    const triggerType = VALID_AUTOMATION_TRIGGERS.has(req.body?.triggerType)
      ? (req.body.triggerType as WeddingAutomationTriggerType)
      : 'custom_schedule';

    const ceremonies = await getCeremonyModel()
      .find({ weddingId: wedding._id, agencyId: wedding.agencyId })
      .lean();
    const rawFilter = req.body?.audienceFilter && typeof req.body.audienceFilter === 'object' ? req.body.audienceFilter : {};
    const rawQuiet = req.body?.quietHours && typeof req.body.quietHours === 'object' ? req.body.quietHours : {};
    const enabled = req.body?.enabled === true;
    const offsetHours = Math.max(-720, Math.min(720, Number(req.body?.offsetHours ?? -24) || 0));
    const scheduleTimeLocal = /^\d{2}:\d{2}$/.test(String(req.body?.scheduleTimeLocal || ''))
      ? String(req.body.scheduleTimeLocal)
      : '10:00';

    const draftRule = {
      triggerType,
      enabled,
      offsetHours,
      scheduleTimeLocal,
      audienceFilter: {
        rsvpStatus: ['all', 'pending', 'maybe', 'confirmed'].includes(rawFilter.rsvpStatus)
          ? rawFilter.rsvpStatus
          : 'all',
        side: ['all', 'bride', 'groom'].includes(rawFilter.side) ? rawFilter.side : 'all',
        ceremonyId:
          rawFilter.ceremonyId && Types.ObjectId.isValid(String(rawFilter.ceremonyId))
            ? String(rawFilter.ceremonyId)
            : '',
        functionGroupId: rawFilter.functionGroupId
          ? String(rawFilter.functionGroupId).trim().slice(0, 80)
          : '',
        outstationOnly: Boolean(rawFilter.outstationOnly),
        missingTravel: Boolean(rawFilter.missingTravel),
        missingId: Boolean(rawFilter.missingId),
      },
    };

    const Rule = getWeddingAutomationRuleModel();
    const created = await Rule.create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      ruleKey: `custom_${generateUrlToken(5).toLowerCase()}`,
      isSystemBlueprint: false,
      category,
      name,
      description: String(req.body?.description || '').trim().slice(0, 500),
      enabled,
      triggerType,
      offsetHours,
      scheduleTimeLocal,
      audienceFilter: draftRule.audienceFilter,
      templateName: String(req.body?.templateName || 'tharo_wedding_utility_v1').trim().slice(0, 120),
      templateLanguage: String(req.body?.templateLanguage || 'en').trim().slice(0, 16) || 'en',
      customVariables:
        req.body?.customVariables && typeof req.body.customVariables === 'object'
          ? req.body.customVariables
          : {},
      messageBodyOverride: String(req.body?.messageBodyOverride || '').trim().slice(0, 1200),
      quietHours: {
        enabled: rawQuiet.enabled !== false,
        startLocal: /^\d{2}:\d{2}$/.test(String(rawQuiet.startLocal || ''))
          ? String(rawQuiet.startLocal)
          : '22:00',
        endLocal: /^\d{2}:\d{2}$/.test(String(rawQuiet.endLocal || ''))
          ? String(rawQuiet.endLocal)
          : '07:00',
      },
      respectOptOut: true,
      respectPrivateVenues: true,
      respectRoomVisibility: true,
      targetSubTab: String(req.body?.targetSubTab || 'households').trim().slice(0, 40) || 'households',
      nextRunAt: computeNextRunAt(wedding, draftRule, ceremonies),
    });

    return res.status(201).json({ rule: created });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/automations/:ruleId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ruleId = String(req.params.ruleId || '');
    if (!Types.ObjectId.isValid(ruleId)) {
      return res.status(404).json({ error: 'Automation rule not found.' });
    }
    const Rule = getWeddingAutomationRuleModel();
    const rule = await Rule.findOne({
      _id: ruleId,
      weddingId: wedding._id,
      agencyId: wedding.agencyId,
    });
    if (!rule) return res.status(404).json({ error: 'Automation rule not found.' });

    const body = req.body || {};
    if (typeof body.enabled === 'boolean') rule.enabled = body.enabled;
    if (typeof body.name === 'string' && body.name.trim().length >= 2) {
      rule.name = body.name.trim().slice(0, 120);
    }
    if (typeof body.description === 'string') {
      rule.description = body.description.trim().slice(0, 500);
    }
    if (body.offsetHours !== undefined && Number.isFinite(Number(body.offsetHours))) {
      rule.offsetHours = Math.max(-720, Math.min(720, Number(body.offsetHours)));
    }
    if (typeof body.scheduleTimeLocal === 'string' && /^\d{2}:\d{2}$/.test(body.scheduleTimeLocal.trim())) {
      rule.scheduleTimeLocal = body.scheduleTimeLocal.trim();
    }
    if (body.audienceFilter && typeof body.audienceFilter === 'object') {
      const f = body.audienceFilter;
      rule.audienceFilter = {
        rsvpStatus: ['all', 'pending', 'maybe', 'confirmed'].includes(f.rsvpStatus)
          ? f.rsvpStatus
          : rule.audienceFilter?.rsvpStatus || 'all',
        side: ['all', 'bride', 'groom'].includes(f.side)
          ? f.side
          : rule.audienceFilter?.side || 'all',
        ceremonyId:
          f.ceremonyId === ''
            ? ''
            : f.ceremonyId && Types.ObjectId.isValid(String(f.ceremonyId))
            ? String(f.ceremonyId)
            : rule.audienceFilter?.ceremonyId || '',
        functionGroupId:
          f.functionGroupId === ''
            ? ''
            : typeof f.functionGroupId === 'string' && f.functionGroupId.trim()
            ? f.functionGroupId.trim().slice(0, 80)
            : rule.audienceFilter?.functionGroupId || '',
        outstationOnly:
          f.outstationOnly !== undefined
            ? Boolean(f.outstationOnly)
            : Boolean(rule.audienceFilter?.outstationOnly),
        missingTravel:
          f.missingTravel !== undefined
            ? Boolean(f.missingTravel)
            : Boolean(rule.audienceFilter?.missingTravel),
        missingId:
          f.missingId !== undefined ? Boolean(f.missingId) : Boolean(rule.audienceFilter?.missingId),
      };
    }
    if (typeof body.templateName === 'string' && body.templateName.trim()) {
      rule.templateName = body.templateName.trim().slice(0, 120);
    }
    if (typeof body.templateLanguage === 'string' && body.templateLanguage.trim()) {
      rule.templateLanguage = body.templateLanguage.trim().slice(0, 16);
    }
    if (body.customVariables && typeof body.customVariables === 'object') {
      rule.customVariables = body.customVariables;
      rule.markModified('customVariables');
    }
    if (typeof body.messageBodyOverride === 'string') {
      rule.messageBodyOverride = body.messageBodyOverride.trim().slice(0, 1200);
    }
    if (body.quietHours && typeof body.quietHours === 'object') {
      const q = body.quietHours;
      rule.quietHours = {
        enabled: q.enabled !== undefined ? Boolean(q.enabled) : Boolean(rule.quietHours?.enabled),
        startLocal:
          typeof q.startLocal === 'string' && /^\d{2}:\d{2}$/.test(q.startLocal.trim())
            ? q.startLocal.trim()
            : rule.quietHours?.startLocal || '22:00',
        endLocal:
          typeof q.endLocal === 'string' && /^\d{2}:\d{2}$/.test(q.endLocal.trim())
            ? q.endLocal.trim()
            : rule.quietHours?.endLocal || '07:00',
      };
    }

    // Privacy & opt-out guardrails are immutable
    rule.respectOptOut = true;
    rule.respectPrivateVenues = true;
    rule.respectRoomVisibility = true;

    const ceremonies = await getCeremonyModel()
      .find({ weddingId: wedding._id, agencyId: wedding.agencyId })
      .lean();
    rule.nextRunAt = computeNextRunAt(wedding, rule, ceremonies);
    await rule.save();
    await syncRuleChangesToWeddingConfig(wedding, rule);

    return res.json({ rule });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/weddings/:weddingId/automations/:ruleId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ruleId = String(req.params.ruleId || '');
    if (!Types.ObjectId.isValid(ruleId)) {
      return res.status(404).json({ error: 'Automation rule not found.' });
    }
    const Rule = getWeddingAutomationRuleModel();
    const rule = await Rule.findOne({
      _id: ruleId,
      weddingId: wedding._id,
      agencyId: wedding.agencyId,
    });
    if (!rule) return res.status(404).json({ error: 'Automation rule not found.' });
    if (rule.isSystemBlueprint) {
      return res.status(403).json({
        code: 'SYSTEM_BLUEPRINT_PROTECTED',
        error: 'Built-in wedding blueprints cannot be deleted — pause the rule instead.',
      });
    }
    await Promise.all([
      Rule.deleteOne({ _id: rule._id, weddingId: wedding._id, agencyId: wedding.agencyId }),
      getWeddingAutomationRunLogModel().deleteMany({
        ruleId: rule._id,
        weddingId: wedding._id,
        agencyId: wedding.agencyId,
      }),
    ]);
    return res.json({ deleted: true });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/automations/:ruleId/audience-preview', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ruleId = String(req.params.ruleId || '');
    if (!Types.ObjectId.isValid(ruleId)) {
      return res.status(404).json({ error: 'Automation rule not found.' });
    }
    const rule = await getWeddingAutomationRuleModel()
      .findOne({ _id: ruleId, weddingId: wedding._id, agencyId: wedding.agencyId })
      .lean();
    if (!rule) return res.status(404).json({ error: 'Automation rule not found.' });

    const preview = await previewWeddingAutomationAudience({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      rule,
    });
    return res.json(preview);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/automations/:ruleId/test-send', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ruleId = String(req.params.ruleId || '');
    if (!Types.ObjectId.isValid(ruleId)) {
      return res.status(404).json({ error: 'Automation rule not found.' });
    }
    let targetPhone = String(req.body?.phone || '').trim();
    if (!targetPhone && req.weddingUser?.userId) {
      const me = await getWeddingUserModel()
        .findById(req.weddingUser.userId)
        .select('phoneE164')
        .lean();
      targetPhone = String(me?.phoneE164 || '').trim();
    }
    if (!targetPhone) {
      return res.status(400).json({ error: 'Provide a destination WhatsApp phone number for test preview.' });
    }
    const out = await sendWeddingAutomationTestPreview({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      ruleId,
      targetPhone,
      plannerName: req.weddingUser?.name || 'Planner Preview',
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/automations/:ruleId/logs', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const ruleId = String(req.params.ruleId || '');
    if (!Types.ObjectId.isValid(ruleId)) {
      return res.status(404).json({ error: 'Automation rule not found.' });
    }
    const rule = await getWeddingAutomationRuleModel()
      .findOne({ _id: ruleId, weddingId: wedding._id, agencyId: wedding.agencyId })
      .select('_id')
      .lean();
    if (!rule) return res.status(404).json({ error: 'Automation rule not found.' });

    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 15) || 15));
    const RunLog = getWeddingAutomationRunLogModel();
    const filter = { ruleId: rule._id, weddingId: wedding._id, agencyId: wedding.agencyId };
    const [logs, total] = await Promise.all([
      RunLog.find(filter)
        .sort({ triggeredAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      RunLog.countDocuments(filter),
    ]);
    return res.json({ logs, total, page, limit });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// ── PHASE 8.3: DUAL-MODE PIPO AI (CONCIERGE CONFIG, MANUAL MODE, COPILOT & CONFIRM) ──

const VALID_PIPO_CULTURAL_TONES = new Set<WeddingCulturalTone>([
  'warm_en',
  'marwari_en',
  'jain_en',
  'gujarati_en',
  'punjabi_en',
  'hi',
]);

router.patch('/weddings/:weddingId/pipo/config', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const current = wedding.pipoConfig || {
      conciergeEnabled: false,
      culturalTone: 'warm_en' as WeddingCulturalTone,
      allowGuestRsvpUpdates: true,
      quietHoursEnabled: false,
    };

    const nextConfig = {
      conciergeEnabled:
        typeof req.body?.conciergeEnabled === 'boolean'
          ? req.body.conciergeEnabled
          : Boolean(current.conciergeEnabled),
      culturalTone: VALID_PIPO_CULTURAL_TONES.has(String(req.body?.culturalTone || '') as any)
        ? (String(req.body.culturalTone) as WeddingCulturalTone)
        : (current.culturalTone || 'warm_en'),
      allowGuestRsvpUpdates:
        typeof req.body?.allowGuestRsvpUpdates === 'boolean'
          ? req.body.allowGuestRsvpUpdates
          : current.allowGuestRsvpUpdates !== false,
      quietHoursEnabled:
        typeof req.body?.quietHoursEnabled === 'boolean'
          ? req.body.quietHoursEnabled
          : Boolean(current.quietHoursEnabled),
    };

    wedding.pipoConfig = nextConfig;
    wedding.markModified('pipoConfig');
    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => null);

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'wedding.updated',
      audience: 'all',
      data: { pipoConfig: nextConfig },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser?.userId,
        actorName: req.weddingUser?.name || 'Planner',
        summary: `Updated Pipo Guest Concierge (${nextConfig.conciergeEnabled ? 'Enabled' : 'Paused'}, tone: ${nextConfig.culturalTone})`,
        entityType: 'wedding',
        entityId: String(wedding._id),
        hostVisible: true,
      },
    }).catch(() => null);

    return res.json({ pipoConfig: wedding.pipoConfig });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/weddings/:weddingId/households/:householdId/pipo-mode', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const householdId = String(req.params.householdId || '');
    if (!Types.ObjectId.isValid(householdId)) {
      return res.status(404).json({ error: 'Household not found.' });
    }
    const mode = req.body?.mode === 'human' ? 'human' : req.body?.mode === 'pipo' ? 'pipo' : null;
    if (!mode) {
      return res.status(400).json({ error: 'mode must be "pipo" or "human".' });
    }

    if (mode === 'human') {
      const reason = String(req.body?.reason || 'Switched manually by Planner').trim();
      const updated = await handOffHouseholdToHuman({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        householdId,
        reason,
        actorRole: 'planner',
        actorName: req.weddingUser?.name || 'Planner Desk',
      });
      if (!updated) return res.status(404).json({ error: 'Household not found.' });
      return res.json({
        householdId: String(updated._id),
        pipoChatMode: 'human',
        pipoHandedOffReason: updated.pipoHandedOffReason || reason,
        pipoHandedOffAt: updated.pipoHandedOffAt || null,
      });
    }

    const updated = await getHouseholdModel()
      .findOneAndUpdate(
        { _id: householdId, agencyId: wedding.agencyId, weddingId: wedding._id },
        {
          $set: { pipoChatMode: 'pipo', pipoHandedOffAt: null },
          $unset: { pipoHandedOffReason: 1 },
        },
        { new: true }
      )
      .lean();
    if (!updated) return res.status(404).json({ error: 'Household not found.' });

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'chat.pipo_mode_changed',
      audience: 'planner',
      data: {
        householdId: String(updated._id),
        householdName: updated.householdName,
        pipoChatMode: 'pipo',
        reason: null,
        handedOffAt: null,
      },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser?.userId,
        actorName: req.weddingUser?.name || 'Planner Desk',
        summary: `Re-enabled Pipo 24x7 Concierge on ${updated.householdName}`,
        entityType: 'household',
        entityId: String(updated._id),
        hostVisible: false,
      },
    }).catch(() => null);

    return res.json({
      householdId: String(updated._id),
      pipoChatMode: 'pipo',
      pipoHandedOffReason: null,
      pipoHandedOffAt: null,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/pipo/chat', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const message = String(req.body?.message || '').trim();
    if (!message) {
      return res.status(400).json({ error: 'Message is required.' });
    }
    const history = Array.isArray(req.body?.history)
      ? req.body.history
          .slice(-8)
          .map((h: any) => ({
            role: (h?.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
            text: String(h?.text || '').slice(0, 1200),
          }))
      : [];

    const access = getUserWeddingAccessLevel(
      req.weddingUser!,
      String(wedding.agencyId),
      String(wedding._id)
    );
    const result = await runWeddingPipoCopilotChat(
      {
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        actorUserId: String(req.weddingUser!.userId),
        actorName: req.weddingUser!.name || 'Planner',
        actorRole: 'planner',
        canEdit: access === 'edit',
      },
      message,
      history
    );
    return res.json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/pipo/confirm-action', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const confirmToken = String(req.body?.confirmToken || '').trim();
    const access = getUserWeddingAccessLevel(
      req.weddingUser!,
      String(wedding.agencyId),
      String(wedding._id)
    );
    const out = await confirmWeddingPipoAction(
      {
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        actorUserId: String(req.weddingUser!.userId),
        actorName: req.weddingUser!.name || 'Planner',
        actorRole: 'planner',
        canEdit: access === 'edit',
      },
      confirmToken
    );
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

// ── PHASE 8.4: COUPLE STORY & FAMILY TREE + OPTIONAL AI FUZZY CONTACT CLEANER ──

router.post(
  '/weddings/:weddingId/couple-story/upload',
  upload.single('file'),
  async (req: Request, res: Response) => {
    try {
      const wedding = await loadPlannerScopedWedding(req);
      if (!req.file?.buffer) {
        return res.status(400).json({ error: 'Attach a JPG, PNG, or WEBP photo file.' });
      }
      const kind = req.body?.kind === 'person' ? 'person' : 'milestone';
      const uploaded = await uploadAndOptimizeStoryPhoto({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        kind,
        buffer: req.file.buffer,
        fileName: req.file.originalname || `${kind}.webp`,
        mimeType: req.file.mimetype || 'image/jpeg',
      });
      return res.json(uploaded);
    } catch (err: any) {
      return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
    }
  }
);

router.post('/weddings/:weddingId/couple-story/upload-url', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const kind = req.body?.kind === 'person' ? 'person' : 'milestone';
    const mimeType = String(req.body?.mimeType || 'image/webp').trim().toLowerCase();
    if (!['image/webp', 'image/png', 'image/jpeg', 'image/jpg'].includes(mimeType)) {
      return res.status(400).json({ error: 'Only WEBP, PNG, or JPG photos are supported.' });
    }
    const fileName = String(req.body?.fileName || `${kind}.webp`).trim();
    const fileSizeBytes =
      req.body?.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined;
    const uploadInfo = await issuePresignedUploadUrl({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      category: 'story',
      fileName: `${kind}-${fileName}`,
      mimeType,
      fileSizeBytes,
    });
    return res.json({ ...uploadInfo, kind });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.patch('/weddings/:weddingId/couple-story', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const nextStory = validateAndBuildUpdatedCoupleStory({
      existing: wedding.coupleStory,
      rawBody: req.body || {},
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
    });

    wedding.coupleStory = nextStory;
    wedding.markModified('coupleStory');
    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => null);

    const signed = await resolveSignedCoupleStory(wedding);
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'wedding.updated',
      audience: 'all',
      data: { coupleStoryUpdated: true, enabled: Boolean(signed?.enabled) },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser?.userId,
        actorName: req.weddingUser?.name || 'Planner',
        summary: `Updated Couple Story & Family Tree (${signed?.milestones?.length || 0} milestones, ${signed?.keyPeople?.length || 0} family members)`,
        entityType: 'wedding',
        entityId: String(wedding._id),
        hostVisible: true,
      },
    }).catch(() => null);

    return res.json({ coupleStory: signed });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/contacts/ai-clean-preview', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (rows.length === 0) {
      return res.status(400).json({ error: 'Provide staged contact rows to analyze.' });
    }
    const preview = await previewContactFuzzyCleaning({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      actorUserId: String(req.weddingUser!.userId),
      venueCountry: (wedding as any).venueCountry,
      rows,
    });
    return res.json(preview);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/contacts/ai-clean-apply', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const previewSessionId = String(req.body?.previewSessionId || '').trim();
    const selectedSuggestionIds = Array.isArray(req.body?.selectedSuggestionIds)
      ? req.body.selectedSuggestionIds.map(String)
      : [];
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const result = await applyContactFuzzyCleaning({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      actorUserId: String(req.weddingUser!.userId),
      previewSessionId,
      selectedSuggestionIds,
      rows,
    });
    return res.json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

// ── PHASE 8.2B: VISUAL WORKFLOW CANVAS & DAG ENGINE ───────────────────────────

router.get('/weddings/:weddingId/workflows', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await listWeddingWorkflows({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

// Mounted BEFORE `:workflowId` routes so `"events"` never collides with `:workflowId`
router.get('/weddings/:weddingId/workflows/events', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await listWeddingWorkflowRuns({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      status: req.query.status ? String(req.query.status) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 25,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/workflows', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await createWeddingWorkflow({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      userName: req.weddingUser?.name || 'Planner',
      name: req.body?.name,
      description: req.body?.description,
      category: req.body?.category,
      starterKey: req.body?.starterKey,
      nodes: req.body?.nodes,
      edges: req.body?.edges,
    });
    return res.status(201).json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message,
      ...(err.code ? { code: err.code } : {}),
      ...(err.validation ? { validation: err.validation } : {}),
    });
  }
});

router.patch('/weddings/:weddingId/workflows/:workflowId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await updateWeddingWorkflow({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      workflowId: String(req.params.workflowId || ''),
      userName: req.weddingUser?.name || 'Planner',
      name: req.body?.name,
      description: req.body?.description,
      category: req.body?.category,
      status: req.body?.status,
      nodes: req.body?.nodes,
      edges: req.body?.edges,
      viewport: req.body?.viewport,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message,
      ...(err.code ? { code: err.code } : {}),
      ...(err.validation ? { validation: err.validation } : {}),
    });
  }
});

router.delete('/weddings/:weddingId/workflows/:workflowId', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await deleteWeddingWorkflow({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      workflowId: String(req.params.workflowId || ''),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/workflows/:workflowId/validate', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const wfId = String(req.params.workflowId || '');
    if (!Types.ObjectId.isValid(wfId)) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }
    const wf = await getWeddingWorkflowModel()
      .findOne({ _id: wfId, agencyId: wedding.agencyId, weddingId: wedding._id })
      .lean();
    if (!wf) return res.status(404).json({ error: 'Workflow not found.' });

    const validation = await validateWeddingWorkflowGraph({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      nodes: Array.isArray(req.body?.nodes) ? req.body.nodes : wf.nodes,
      edges: Array.isArray(req.body?.edges) ? req.body.edges : wf.edges,
    });
    return res.json(validation);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/workflows/:workflowId/test-run', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const wfId = String(req.params.workflowId || '');
    if (!Types.ObjectId.isValid(wfId)) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }
    const wf = await getWeddingWorkflowModel()
      .findOne({ _id: wfId, agencyId: wedding.agencyId, weddingId: wedding._id })
      .lean();
    if (!wf) return res.status(404).json({ error: 'Workflow not found.' });

    const draftNodes = Array.isArray(req.body?.nodes) ? req.body.nodes : wf.nodes;
    const draftEdges = Array.isArray(req.body?.edges) ? req.body.edges : wf.edges;
    const validation = await validateWeddingWorkflowGraph({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      nodes: draftNodes,
      edges: draftEdges,
    });
    if (!validation.valid) {
      return res.status(400).json({
        code: validation.errors[0]?.code || 'INVALID_WORKFLOW',
        error: validation.errors[0]?.message || 'Workflow graph has validation errors.',
        validation,
      });
    }

    const mode = req.body?.mode === 'live' ? 'live' : 'dry_run';
    const nowDate = req.body?.nowIso ? new Date(String(req.body.nowIso)) : new Date();
    const out = await executeWeddingWorkflow({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      workflow: { ...wf, nodes: draftNodes, edges: draftEdges },
      mode,
      householdId: req.body?.householdId ? String(req.body.householdId) : undefined,
      now: Number.isNaN(nowDate.getTime()) ? new Date() : nowDate,
      runWindowKey: req.body?.runWindowKey ? String(req.body.runWindowKey) : undefined,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.get('/weddings/:weddingId/workflows/:workflowId/events', async (req: Request, res: Response) => {
  try {
    const wedding = await loadPlannerScopedWedding(req);
    const out = await listWeddingWorkflowRuns({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      workflowId: String(req.params.workflowId || ''),
      status: req.query.status ? String(req.query.status) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 25,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

export default router;
