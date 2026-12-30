import { Types } from 'mongoose';
import { getStorageAdapter } from '../adapters';
import { assertValidWeddingStorageKey } from '../adapters/storage/PrivateR2WeddingAdapter';
import { cacheDel } from '../../core/resilience/redisClient';
import {
  getActivityLogModel,
  getCeremonyModel,
  getCrewPassModel,
  getCrewSyncReceiptModel,
  getEditAccessRequestModel,
  getGuestGroupModel,
  getGuestSessionModel,
  getHostGuestRequestModel,
  getHouseholdModel,
  getInboundReplyModel,
  getMediaPostModel,
  getMessageJobModel,
  getPendingMediaUploadModel,
  getRoomModel,
  getTravelBatchModel,
  getWebhookSubscriptionModel,
  getWeddingAutomationRuleModel,
  getWeddingAutomationRunLogModel,
  getWeddingBlessingModel,
  getWeddingGameModel,
  getWeddingGuestIssueModel,
  getWeddingModelDef,
  getWeddingUserModel,
  getWeddingWorkflowModel,
  getWeddingWorkflowRunModel,
} from '../models';
import { refundCreditForWeddingCreation } from './entitlementService';
import { invalidateWeddingPhoneCache } from './inboundReplyService';

export interface SplitParentsShape {
  brideFather?: string;
  brideMother?: string;
  groomFather?: string;
  groomMother?: string;
  brideParents?: string;
  groomParents?: string;
}

export interface WeddingLiveStats {
  ceremoniesCount: number;
  householdsCount: number;
  confirmedGuests: number;
  pendingGuests: number;
  declinedGuests: number;
  totalGuests: number;
  roomsAssigned: number;
  roomsTotal: number;
  pickupsTotal: number;
}

export function composeSideParentDisplay(
  father?: string,
  mother?: string,
  legacy?: string
): string | undefined {
  const f = String(father || '').trim();
  const m = String(mother || '').trim();
  if (m && f) return `${m} & ${f}`;
  if (m) return m;
  if (f) return f;
  const leg = String(legacy || '').trim();
  return leg || undefined;
}

function cleanStr(val: unknown, maxLen = 100): string | undefined {
  if (val === undefined || val === null) return undefined;
  const trimmed = String(val).trim().slice(0, maxLen);
  return trimmed || undefined;
}

/**
 * Normalizes split Father/Mother inputs alongside legacy `brideParents`/`groomParents` fallbacks
 * so create, edit, host intake, and guest themes stay 100% consistent.
 */
export function normalizeSplitParentsInput(
  raw: any,
  existing?: SplitParentsShape | null
): SplitParentsShape | undefined {
  if (!raw || typeof raw !== 'object') {
    return existing || undefined;
  }

  const pick = (key: keyof SplitParentsShape, maxLen = 100): string | undefined => {
    if (raw[key] !== undefined) {
      return cleanStr(raw[key], maxLen);
    }
    return existing?.[key] ? cleanStr(existing[key], maxLen) : undefined;
  };

  const brideFather = pick('brideFather', 100);
  const brideMother = pick('brideMother', 100);
  const groomFather = pick('groomFather', 100);
  const groomMother = pick('groomMother', 100);

  const rawBrideParents =
    raw.brideParents !== undefined ? cleanStr(raw.brideParents, 140) : existing?.brideParents;
  const rawGroomParents =
    raw.groomParents !== undefined ? cleanStr(raw.groomParents, 140) : existing?.groomParents;

  const hasSplitBrideInput = raw.brideFather !== undefined || raw.brideMother !== undefined;
  const hasSplitGroomInput = raw.groomFather !== undefined || raw.groomMother !== undefined;

  const brideParents = hasSplitBrideInput
    ? composeSideParentDisplay(brideFather, brideMother)
    : composeSideParentDisplay(brideFather, brideMother, rawBrideParents);
  const groomParents = hasSplitGroomInput
    ? composeSideParentDisplay(groomFather, groomMother)
    : composeSideParentDisplay(groomFather, groomMother, rawGroomParents);

  if (
    !brideFather &&
    !brideMother &&
    !groomFather &&
    !groomMother &&
    !brideParents &&
    !groomParents
  ) {
    return undefined;
  }

  return {
    ...(brideFather ? { brideFather } : {}),
    ...(brideMother ? { brideMother } : {}),
    ...(groomFather ? { groomFather } : {}),
    ...(groomMother ? { groomMother } : {}),
    ...(brideParents ? { brideParents } : {}),
    ...(groomParents ? { groomParents } : {}),
  };
}

export function normalizeWeddingHashtag(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const compact = String(raw)
    .replace(/\s+/g, '')
    .replace(/^#+/, '')
    .trim()
    .slice(0, 62);
  return compact ? `#${compact}` : undefined;
}

export function normalizeEstimatedInt(raw: unknown, max: number): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.min(max, Math.round(num));
}

export function computeInclusiveWeddingDays(startDate: Date | string, endDate?: Date | string): number {
  const s = new Date(startDate);
  const e = endDate ? new Date(endDate) : s;
  if (Number.isNaN(s.getTime())) return 1;
  if (Number.isNaN(e.getTime())) return 1;
  const diffDays = Math.round((e.getTime() - s.getTime()) / (24 * 60 * 60 * 1000));
  return Math.max(1, diffDays + 1);
}

/**
 * Normalizes multi-select dietary option labels (`string[]`) with case-insensitive deduplication
 * while preserving display order and allowing an empty `[]` selection.
 */
export function normalizeDietaryPresetsInput(raw: unknown): string[] | undefined {
  if (raw === undefined) return undefined;
  const items = Array.isArray(raw) ? raw : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of items) {
    if (typeof entry !== 'string') continue;
    const clean = entry.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(clean);
    if (out.length >= 25) break;
  }
  return out;
}

/**
 * Infers legacy single-enum `dietaryPreset` cleanly without discarding multi-select flexibility.
 */
export function inferLegacyDietaryPresetEnum(
  labels: string[]
): 'pure_veg' | 'jain' | 'non_veg_bar' | 'custom' {
  if (labels.length === 1) {
    const low = labels[0].toLowerCase();
    if (low === 'pure veg' || low === 'veg' || low === 'vegetarian') return 'pure_veg';
    if (low === 'jain' || low.startsWith('jain ')) return 'jain';
    if (low === 'non-veg + bar' || low === 'non veg + bar') return 'non_veg_bar';
  }
  return 'custom';
}

/**
 * Converts dynamic selected dietary option labels into structured `rsvpConfig` dietary entries
 * without forcing any hardcoded options when `labels` is empty.
 */
export function buildRsvpDietaryConfigFromLabels(labels: string[]): {
  dietaryOptions: Array<{
    key: string;
    label: string;
    enabled: boolean;
    isNonVeg?: boolean;
    isChauviharEarlyMeal?: boolean;
    sortOrder: number;
  }>;
  beverageEnabled: boolean;
} {
  const seenKeys = new Set<string>();
  const dietaryOptions: Array<{
    key: string;
    label: string;
    enabled: boolean;
    isNonVeg?: boolean;
    isChauviharEarlyMeal?: boolean;
    sortOrder: number;
  }> = [];

  labels.forEach((label, idx) => {
    let baseKey = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32);
    if (!baseKey) baseKey = `diet_${idx + 1}`;
    let uniqueKey = baseKey;
    let suffix = 2;
    while (seenKeys.has(uniqueKey)) {
      uniqueKey = `${baseKey}_${suffix++}`;
    }
    seenKeys.add(uniqueKey);

    dietaryOptions.push({
      key: uniqueKey,
      label,
      enabled: true,
      ...(/(?:^|\b)non[\s-]?veg\b/i.test(label) ? { isNonVeg: true } : {}),
      ...(/\b(chauvihar|jain)\b/i.test(label) ? { isChauviharEarlyMeal: true } : {}),
      sortOrder: idx + 1,
    });
  });

  const beverageEnabled = labels.some((l) =>
    /\b(bar|cocktail|cocktails|alcohol|liquor|drinks?)\b/i.test(l)
  );
  return { dietaryOptions, beverageEnabled };
}

/**
 * Fetches live operational counts across all weddings in an agency via 4 batched aggregations
 * (zero per-wedding N+1 loops).
 */
export async function fetchAgencyWeddingsLiveStats(
  agencyId: string,
  weddingIds: Types.ObjectId[]
): Promise<Record<string, WeddingLiveStats>> {
  const out: Record<string, WeddingLiveStats> = {};
  if (!weddingIds || weddingIds.length === 0) return out;

  for (const id of weddingIds) {
    out[String(id)] = {
      ceremoniesCount: 0,
      householdsCount: 0,
      confirmedGuests: 0,
      pendingGuests: 0,
      declinedGuests: 0,
      totalGuests: 0,
      roomsAssigned: 0,
      roomsTotal: 0,
      pickupsTotal: 0,
    };
  }

  const agencyOid = Types.ObjectId.isValid(agencyId) ? new Types.ObjectId(agencyId) : agencyId;

  const [cerAgg, hhAgg, roomAgg, pickupAgg] = await Promise.all([
    getCeremonyModel().aggregate([
      { $match: { agencyId: agencyOid, weddingId: { $in: weddingIds } } },
      { $group: { _id: '$weddingId', count: { $sum: 1 } } },
    ]),
    getHouseholdModel().aggregate([
      { $match: { agencyId: agencyOid, weddingId: { $in: weddingIds } } },
      {
        $project: {
          weddingId: 1,
          rsvpStatus: 1,
          memberCount: { $size: { $ifNull: ['$members', []] } },
          members: { $ifNull: ['$members', []] },
        },
      },
      {
        $addFields: {
          attendingMembersCount: {
            $size: {
              $filter: {
                input: '$members',
                as: 'm',
                cond: {
                  $gt: [
                    {
                      $size: {
                        $filter: {
                          input: { $ifNull: ['$$m.ceremonyRsvps', []] },
                          as: 'cr',
                          cond: { $eq: ['$$cr.status', 'attending'] },
                        },
                      },
                    },
                    0,
                  ],
                },
              },
            },
          },
          declinedMembersCount: {
            $size: {
              $filter: {
                input: '$members',
                as: 'm',
                cond: {
                  $and: [
                    { $gt: [{ $size: { $ifNull: ['$$m.ceremonyRsvps', []] } }, 0] },
                    {
                      $eq: [
                        {
                          $size: {
                            $filter: {
                              input: { $ifNull: ['$$m.ceremonyRsvps', []] },
                              as: 'cr',
                              cond: { $ne: ['$$cr.status', 'declined'] },
                            },
                          },
                        },
                        0,
                      ],
                    },
                  ],
                },
              },
            },
          },
        },
      },
      {
        $group: {
          _id: '$weddingId',
          householdsCount: { $sum: 1 },
          totalGuests: { $sum: '$memberCount' },
          confirmedGuests: {
            $sum: {
              $cond: [
                { $gt: ['$attendingMembersCount', 0] },
                '$attendingMembersCount',
                { $cond: [{ $eq: ['$rsvpStatus', 'confirmed'] }, '$memberCount', 0] },
              ],
            },
          },
          declinedGuests: {
            $sum: {
              $cond: [
                { $gt: ['$declinedMembersCount', 0] },
                '$declinedMembersCount',
                { $cond: [{ $eq: ['$rsvpStatus', 'declined'] }, '$memberCount', 0] },
              ],
            },
          },
        },
      },
    ]),
    getRoomModel().aggregate([
      { $match: { agencyId: agencyOid, weddingId: { $in: weddingIds } } },
      {
        $group: {
          _id: '$weddingId',
          roomsTotal: { $sum: 1 },
          roomsAssigned: {
            $sum: { $cond: [{ $ne: ['$assignedHouseholdId', null] }, 1, 0] },
          },
        },
      },
    ]),
    getTravelBatchModel().aggregate([
      { $match: { agencyId: agencyOid, weddingId: { $in: weddingIds } } },
      { $group: { _id: '$weddingId', count: { $sum: 1 } } },
    ]),
  ]);

  for (const row of cerAgg) {
    const key = String(row._id);
    if (out[key]) out[key].ceremoniesCount = Number(row.count || 0);
  }
  for (const row of hhAgg) {
    const key = String(row._id);
    if (!out[key]) continue;
    const total = Number(row.totalGuests || 0);
    const confirmed = Number(row.confirmedGuests || 0);
    const declined = Number(row.declinedGuests || 0);
    out[key].householdsCount = Number(row.householdsCount || 0);
    out[key].totalGuests = total;
    out[key].confirmedGuests = confirmed;
    out[key].declinedGuests = declined;
    out[key].pendingGuests = Math.max(0, total - confirmed - declined);
  }
  for (const row of roomAgg) {
    const key = String(row._id);
    if (!out[key]) continue;
    out[key].roomsTotal = Number(row.roomsTotal || 0);
    out[key].roomsAssigned = Number(row.roomsAssigned || 0);
  }
  for (const row of pickupAgg) {
    const key = String(row._id);
    if (out[key]) out[key].pickupsTotal = Number(row.count || 0);
  }

  return out;
}

/**
 * Super-Admin scoped cascade deletion of a non-demo wedding and all its operational children + R2 assets.
 * Refunds 1 event credit ONLY if the wedding is unpublished AND has zero households (prevents credit abuse).
 */
export async function deleteWeddingCascade(params: {
  agencyId: string;
  weddingId: string;
  actorName?: string;
}): Promise<{ deleted: true; weddingId: string; title: string; creditRefunded: boolean }> {
  const { agencyId, weddingId, actorName } = params;
  const Wedding = getWeddingModelDef();
  const wedding = await Wedding.findOne({ _id: weddingId, agencyId }).lean();
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }
  if (wedding.isDemo) {
    const err: any = new Error('Demo sandbox workspace cannot be deleted.');
    err.status = 403;
    err.code = 'CANNOT_DELETE_DEMO_WEDDING';
    throw err;
  }

  const wid = wedding._id as Types.ObjectId;
  const [households, ceremonies, mediaPosts, pendingUploads] = await Promise.all([
    getHouseholdModel()
      .find({ agencyId, weddingId: wid })
      .select('members.idDocKey members.travelLegs.ticketStorageKey ticketAttachments.storageKey ocrReviewQueue.storageKey')
      .lean(),
    getCeremonyModel()
      .find({ agencyId, weddingId: wid })
      .select('mediaKeys zipArchive.storageKey')
      .lean(),
    getMediaPostModel()
      .find({ agencyId, weddingId: wid })
      .select('storageKey')
      .lean(),
    getPendingMediaUploadModel()
      .find({ agencyId, weddingId: wid })
      .select('storageKey')
      .lean(),
  ]);

  const householdsCount = households.length;
  const creditRefunded = !wedding.isDemo && !wedding.isPublished && householdsCount === 0;

  // Gather R2 storage keys belonging strictly to this agency+wedding for best-effort cleanup
  const candidateKeys = new Set<string>();
  const addKey = (val: unknown) => {
    const k = typeof val === 'string' ? val.trim() : '';
    if (k) candidateKeys.add(k);
  };
  addKey(wedding.backdropWebpKey);
  addKey(wedding.archFrameWebpKey);
  addKey(wedding.crestWebpKey);
  addKey(wedding.customInviteMedia?.storageKey);
  addKey(wedding.masterArchive?.storageKey);
  addKey(wedding.inviteHeroVideo?.storageKey);
  addKey(wedding.inviteHeroVideo?.posterStorageKey);
  for (const sl of wedding.inviteHeroSlides || []) addKey((sl as any)?.storageKey);
  for (const p of wedding.permits || []) addKey((p as any)?.fileStorageKey);
  for (const m of wedding.coupleStory?.milestones || []) addKey((m as any)?.photoStorageKey);
  for (const p of wedding.coupleStory?.keyPeople || []) addKey((p as any)?.photoStorageKey);
  for (const cer of ceremonies as any[]) {
    addKey(cer?.zipArchive?.storageKey);
    for (const mk of cer?.mediaKeys || []) addKey(mk);
  }
  for (const hh of households as any[]) {
    for (const m of hh?.members || []) {
      addKey(m?.idDocKey);
      for (const leg of m?.travelLegs || []) addKey(leg?.ticketStorageKey);
    }
    for (const att of hh?.ticketAttachments || []) addKey(att?.storageKey);
    for (const ocr of hh?.ocrReviewQueue || []) addKey(ocr?.storageKey);
  }
  for (const mp of mediaPosts as any[]) addKey(mp?.storageKey);
  for (const pu of pendingUploads as any[]) addKey(pu?.storageKey);

  const storage = getStorageAdapter();
  const scope = { agencyId: String(agencyId), weddingId: String(wid) };
  for (const key of candidateKeys) {
    try {
      assertValidWeddingStorageKey(key, scope);
      await storage.deleteObject(key);
    } catch {
      // Ignore invalid/already-missing objects during cascade cleanup
    }
  }

  // Delete all operational child collections scoped to this agency + wedding
  const childFilter = { weddingId: wid };
  const scopedFilter = { agencyId, weddingId: wid };
  await Promise.all([
    getCeremonyModel().deleteMany(scopedFilter),
    getHouseholdModel().deleteMany(scopedFilter),
    getRoomModel().deleteMany(scopedFilter),
    getTravelBatchModel().deleteMany(scopedFilter),
    getGuestGroupModel().deleteMany(scopedFilter),
    getGuestSessionModel().deleteMany(childFilter),
    getHostGuestRequestModel().deleteMany(scopedFilter),
    getEditAccessRequestModel().deleteMany(scopedFilter),
    getInboundReplyModel().deleteMany(scopedFilter),
    getMessageJobModel().deleteMany(scopedFilter),
    getMediaPostModel().deleteMany(scopedFilter),
    getWeddingGameModel().deleteMany(childFilter),
    getCrewPassModel().deleteMany(scopedFilter),
    getCrewSyncReceiptModel().deleteMany(childFilter),
    getWeddingBlessingModel().deleteMany(childFilter),
    getWebhookSubscriptionModel().deleteMany(childFilter),
    getWeddingAutomationRuleModel().deleteMany(scopedFilter),
    getWeddingAutomationRunLogModel().deleteMany(scopedFilter),
    getWeddingWorkflowModel().deleteMany(scopedFilter),
    getWeddingWorkflowRunModel().deleteMany(scopedFilter),
    getWeddingGuestIssueModel().deleteMany(scopedFilter),
    getActivityLogModel().deleteMany(scopedFilter),
    getPendingMediaUploadModel().deleteMany(scopedFilter),
    getWeddingUserModel().updateMany(
      { agencyId },
      {
        $pull: {
          allowedWeddingIds: wid,
          weddingPermissions: { weddingId: wid },
        },
      }
    ),
  ]);

  await Wedding.deleteOne({ _id: wid, agencyId });
  await Promise.all([
    cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => null),
    Promise.resolve(invalidateWeddingPhoneCache(String(wid))).catch(() => null),
  ]);

  if (creditRefunded) {
    await refundCreditForWeddingCreation(agencyId, true, {
      weddingId: String(wid),
      actorName,
      note: `Refunded 1 event credit after deleting unused unpublished wedding "${wedding.title}"`,
    });
  }

  return {
    deleted: true,
    weddingId: String(wid),
    title: String(wedding.title || 'Wedding'),
    creditRefunded,
  };
}
