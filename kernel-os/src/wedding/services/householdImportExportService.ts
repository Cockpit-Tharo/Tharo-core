import { Types } from 'mongoose';
import ExcelJS from 'exceljs';
import { parse as parseCsvSync } from 'csv-parse/sync';
import { stringify as stringifyCsvSync } from 'csv-stringify/sync';
import getHouseholdModel, {
  generateFamilyInviteCode,
  generateMomentsViewerCode,
  HouseholdInviteScope,
  IHousehold,
} from '../models/Household';
import getCeremonyModel from '../models/Ceremony';
import getWeddingModelDef from '../models/Wedding';
import getMessageJobModel from '../models/MessageJob';
import getRoomModel from '../models/Room';
import getTravelBatchModel from '../models/TravelBatch';
import getGuestSessionModel from '../models/GuestSession';
import getWeddingContactModel from '../models/WeddingContact';
import { normalizeToE164, resolveCountryIso2 } from '../utils/phoneUtils';
import { generateUrlToken } from '../utils/cryptoUtils';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { assertWithinGuestQuota } from './entitlementService';
import { resolveEffectiveRsvpConfigForWedding } from '../data/rsvpSuggestionRegistry';
import {
  normalizeGuestOriginInput,
  readWeddingFunctionGroups,
} from '../utils/functionGroups';
import { syncHouseholdPrepReminders } from './messagingOrchestrator';

export interface GuestImportRow {
  householdName: string;
  salutation?: string;
  memberName: string;
  phone: string;
  email?: string;
  relationLabel?: string;
  age?: number;
  whatsappRecipient?: boolean;
  isIndividualGuest?: boolean;
  customTags?: string[];
  side?: 'bride' | 'groom' | 'both';
  invitedCeremonies?: string; // comma-separated titles or 'ALL'
  dietary?: string;
  ageGroup?: 'adult' | 'child' | 'elder';
  preferredLocale?: string;
}

import {
  BEVERAGE_INTENT_REGEX,
  HAMPER_STATUS_LABELS,
  TRAVEL_BATCH_STATUS_LABELS,
  computeCanonicalHouseholdRsvpStatus,
  normalizeCeremonyState,
  normalizeHamperStatus,
  normalizeRsvpStatus,
  normalizeTravelBatchStatus,
} from '../utils/weddingStatusCanonical';

export { resolveCountryIso2 };

export function recomputeHouseholdRsvpStatusFromMembers(
  hh: any,
  skipRsvpCeremonyIds?: Set<string>
): void {
  hh.rsvpStatus = computeCanonicalHouseholdRsvpStatus(hh, skipRsvpCeremonyIds);
}

/**
 * Generates an Indian-Excel-safe sample CSV/XLSX template for Household-First guest import.
 * Demonstrates distinct families sharing a surname, individual solo guests (blank family),
 * relations, ages, sub-tags, and per-member WhatsApp notifications.
 */
export async function generateHouseholdSampleSheet(
  format: 'csv' | 'xlsx'
): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
  const columns = [
    'Family / Head Name',
    'Member Name',
    'Relation',
    'Age',
    'Phone',
    'Email',
    'Side',
    'Guest Geography',
    'Function Group',
    'Invite Scope',
    'Sub-Tags',
    'Dietary',
    'Notify WhatsApp',
  ];
  const sampleRows = [
    [
      'Vikrant Lalani & Family',
      'Vikrant Lalani',
      'Family Head',
      '52',
      '+919820112201',
      'vikrant.lalani@example.com',
      'bride',
      'Domestic',
      'Close Family — All Ceremonies',
      'sahparivar',
      'Chacha Side, Mumbai Relatives',
      'Pure Veg',
      'Yes',
    ],
    [
      'Vikrant Lalani & Family',
      'Kavita Lalani',
      'Spouse',
      '49',
      '+919820112202',
      '',
      'bride',
      'Domestic',
      'Close Family — All Ceremonies',
      'sahparivar',
      'Chacha Side, Mumbai Relatives',
      'Jain',
      'Yes',
    ],
    [
      'Vikrant Lalani & Family',
      'Aryan Lalani',
      'Son',
      '19',
      '',
      '',
      'bride',
      'Domestic',
      'Close Family — All Ceremonies',
      'sahparivar',
      'Chacha Side, Mumbai Relatives',
      'Pure Veg',
      'No',
    ],
    [
      'Manoj Lalani & Family',
      'Manoj Lalani',
      'Family Head',
      '56',
      '+919820113301',
      '',
      'bride',
      'NRI',
      'Main Celebrations — Sangeet + Wedding + Reception',
      'couple',
      'London NRI, Mama Side',
      'Pure Veg',
      'Yes',
    ],
    [
      '',
      'Rhea Kapoor',
      'Friend',
      '27',
      '+919820114401',
      'rhea.kapoor@example.com',
      'groom',
      'Native',
      'Native Reception Only',
      'individual',
      'College Friends',
      'Vegetarian',
      'Yes',
    ],
  ];

  if (format === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Households Sample');
    ws.addRow(columns);
    sampleRows.forEach((row) => {
      const added = ws.addRow(row.map((cell) => sanitizeSpreadsheetCell(cell)));
      added.eachCell((cell) => {
        cell.numFmt = '@';
      });
    });
    const arrayBuf = await wb.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(arrayBuf),
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileName: 'wedding-households-sample.xlsx',
    };
  }

  const csvBody = stringifyCsvSync([columns, ...sampleRows.map((r) => r.map((c) => sanitizeSpreadsheetCell(c)))]);
  const bomBuffer = Buffer.concat([Buffer.from('\uFEFF', 'utf8'), Buffer.from(csvBody, 'utf8')]);
  return {
    buffer: bomBuffer,
    mimeType: 'text/csv; charset=utf-8',
    fileName: 'wedding-households-sample.csv',
  };
}

/**
 * Safely syncs Household phone-bearing recipients into the Agency `WeddingContact` phonebook.
 * - Skips blank or invalid `phoneE164`.
 * - Tags demo households with `isDemo: true` so they never leak into real weddings.
 * - Never overwrites an existing `WeddingContact.familyTag` belonging to a different wedding.
 */
export async function syncHouseholdRecipientsToContacts(
  wedding: {
    _id: any;
    agencyId: any;
    title?: string;
    isDemo?: boolean;
    venueCountry?: string;
  },
  household: {
    _id?: any;
    householdName: string;
    salutation?: string;
    primaryPhoneE164?: string;
    primaryEmail?: string;
    side?: 'bride' | 'groom' | 'both';
    guestOrigin?: 'local' | 'outstation' | 'nri';
    customTags?: string[];
    members?: Array<{
      fullName?: string;
      salutation?: string;
      phoneE164?: string;
      email?: string;
      isPrimary?: boolean;
      relationLabel?: string;
    }>;
  }
) {
  const WeddingContact = getWeddingContactModel();
  const countryCode = resolveCountryIso2(wedding?.venueCountry);
  const cleanTags = Array.from(
    new Set((household.customTags || []).map((t) => String(t || '').trim()).filter(Boolean))
  ).slice(0, 12);

  const candidates = new Map<
    string,
    { fullName: string; salutation: string; phoneE164: string; email?: string }
  >();

  const members = Array.isArray(household.members) ? household.members : [];
  const primaryMember = members.find((m) => m.isPrimary) || members[0];

  const primaryPhone = normalizeToE164(household.primaryPhoneE164, countryCode);
  if (primaryPhone) {
    const primaryName = String(primaryMember?.fullName || household.householdName || '').trim();
    if (primaryName) {
      candidates.set(`${primaryPhone}::${primaryName.toLowerCase()}`, {
        fullName: primaryName,
        salutation: String(primaryMember?.salutation || household.salutation || 'Dear').trim() || 'Dear',
        phoneE164: primaryPhone,
        email: household.primaryEmail || primaryMember?.email,
      });
    }
  }

  for (const m of members) {
    const normalized = normalizeToE164(m.phoneE164, countryCode);
    const fullName = String(m.fullName || '').trim();
    if (!normalized || !fullName) continue; // Strictly skip blank phones
    candidates.set(`${normalized}::${fullName.toLowerCase()}`, {
      fullName,
      salutation: String(m.salutation || household.salutation || 'Dear').trim() || 'Dear',
      phoneE164: normalized,
      email: m.email,
    });
  }

  let synced = 0;
  const weddingIdObj = new Types.ObjectId(String(wedding._id));
  const agencyIdObj = new Types.ObjectId(String(wedding.agencyId));
  const sourceFileLabel = wedding.title
    ? `Wedding: ${String(wedding.title).slice(0, 140)}`
    : 'Household Sync';

  for (const item of candidates.values()) {
    const existing = await WeddingContact.findOne({
      agencyId: agencyIdObj,
      phoneE164: item.phoneE164,
      fullName: item.fullName,
    });

    if (!existing) {
      await WeddingContact.create({
        agencyId: agencyIdObj,
        fullName: item.fullName,
        salutation: item.salutation,
        phoneE164: item.phoneE164,
        ...(item.email ? { email: String(item.email).trim().toLowerCase() } : {}),
        sourceFile: sourceFileLabel,
        sourceType: 'household_sync',
        defaultSide: household.side || 'bride',
        defaultOrigin: household.guestOrigin || 'outstation',
        familyTag: String(household.householdName || '').trim().slice(0, 80) || undefined,
        sourceWeddingId: weddingIdObj,
        customTags: cleanTags,
        isDemo: Boolean(wedding.isDemo),
        linkedWeddingIds: [weddingIdObj],
      }).catch((err: any) => {
        if (err?.code !== 11000) throw err;
      });
      synced += 1;
      continue;
    }

    const canSetFamilyTag =
      !existing.familyTag ||
      (existing.sourceWeddingId && String(existing.sourceWeddingId) === String(weddingIdObj));

    const updateDoc: any = {
      $addToSet: {
        linkedWeddingIds: weddingIdObj,
        ...(cleanTags.length > 0 ? { customTags: { $each: cleanTags } } : {}),
      },
    };
    if (canSetFamilyTag && household.householdName) {
      updateDoc.$set = {
        familyTag: String(household.householdName).trim().slice(0, 80),
        sourceWeddingId: weddingIdObj,
      };
    }
    if (!existing.email && item.email) {
      updateDoc.$set = { ...(updateDoc.$set || {}), email: String(item.email).trim().toLowerCase() };
    }
    await WeddingContact.updateOne({ _id: existing._id }, updateDoc);
    synced += 1;
  }

  return synced;
}

/**
 * Prevents CSV formula injection in Microsoft Excel / Google Sheets.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Parses CSV or XLSX buffer into staging preview rows with strict E.164 cleanup & duplicate detection.
 */
export async function stageHouseholdSpreadsheetImport(input: {
  agencyId: string;
  weddingId: string;
  fileBuffer: Buffer;
  fileName: string;
}) {
  let rawRows: Record<string, any>[] = [];
  const lower = input.fileName.toLowerCase();

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(input.fileBuffer as any);
    const sheet = wb.worksheets[0];
    if (sheet) {
      const headers: string[] = [];
      sheet.eachRow((row, rowNum) => {
        const vals = row.values as any[];
        if (rowNum === 1) {
          for (let i = 1; i < vals.length; i++) {
            headers[i] = String(vals[i] ?? '').trim().toLowerCase();
          }
        } else {
          const obj: Record<string, any> = {};
          for (let i = 1; i < headers.length; i++) {
            if (headers[i]) obj[headers[i]] = vals[i] ?? '';
          }
          if (Object.values(obj).some((v) => String(v).trim() !== '')) {
            rawRows.push(obj);
          }
        }
      });
    }
  } else {
    const text = input.fileBuffer.toString('utf8').replace(/^\uFEFF/, '');
    rawRows = parseCsvSync(text, {
      columns: (hdrs: string[]) => hdrs.map((h) => h.trim().toLowerCase()),
      skip_empty_lines: true,
      trim: true,
    });
  }

  const [weddingDoc, existingHouseholds] = await Promise.all([
    getWeddingModelDef()
      .findOne({ _id: input.weddingId, agencyId: input.agencyId })
      .select('venueCountry')
      .lean(),
    getHouseholdModel()
      .find({ weddingId: input.weddingId })
      .select('primaryPhoneE164 householdName')
      .lean(),
  ]);
  const countryCode = resolveCountryIso2(weddingDoc?.venueCountry);
  const existingPhones = new Set(existingHouseholds.map((h) => h.primaryPhoneE164));
  const seenInFile = new Set<string>();
  const seenFamilyHeadPhones = new Map<string, string>();

  const staged = rawRows.map((r, idx) => {
    const rawPhone = String(r.phone || r.mobile || r['phone number'] || r.whatsapp || '').trim();
    const phoneE164 = normalizeToE164(rawPhone, countryCode);
    const explicitFamilyName = String(
      r['family / head name'] ||
        r['family head name'] ||
        r.householdname ||
        r['household name'] ||
        r.family ||
        ''
    ).trim();
    const memberName = String(
      r.membername ||
        r['member name'] ||
        r['guest name'] ||
        r.guestname ||
        r.name ||
        explicitFamilyName ||
        `Guest ${idx + 1}`
    ).trim();
    const isIndividualGuest = !explicitFamilyName;
    const householdName = explicitFamilyName || memberName;
    const relationLabel = String(r.relation || r['relation label'] || r.relationlabel || '').trim() || undefined;
    const rawAge = r.age !== undefined && String(r.age).trim() !== '' ? Number(r.age) : undefined;
    const age = rawAge !== undefined && Number.isFinite(rawAge) && rawAge >= 0 && rawAge <= 120 ? Math.round(rawAge) : undefined;
    const rawAgeGroup = String(r.agegroup || r['age group'] || '').toLowerCase();
    const ageGroup: 'adult' | 'child' | 'elder' = (
      ['adult', 'child', 'elder'].includes(rawAgeGroup)
        ? rawAgeGroup
        : age !== undefined && age <= 12
        ? 'child'
        : age !== undefined && age >= 60
        ? 'elder'
        : 'adult'
    ) as 'adult' | 'child' | 'elder';
    const customTags = String(r['sub-tags'] || r.subtags || r['sub tags'] || r.customtags || r.tags || '')
      .split(/[,;|]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);
    const rawNotifyWa = String(r['notify whatsapp'] || r.whatsapprecipient || r['whatsapp recipient'] || '').trim().toLowerCase();
    const whatsappRecipient = ['yes', 'true', '1', 'y'].includes(rawNotifyWa);

    const familyKey = explicitFamilyName ? explicitFamilyName.toLowerCase() : null;
    if (familyKey && phoneE164 && !seenFamilyHeadPhones.has(familyKey)) {
      seenFamilyHeadPhones.set(familyKey, phoneE164);
    }

    const errors: string[] = [];
    // Allow non-primary family members without a phone if the family head already has a valid phone in this file
    const hasFamilyHeadPhone = Boolean(familyKey && seenFamilyHeadPhones.get(familyKey));
    if (!phoneE164 && !hasFamilyHeadPhone) {
      errors.push('Invalid phone number');
    }
    const duplicateInDb = Boolean(phoneE164 && existingPhones.has(phoneE164));
    const duplicateInFile = Boolean(phoneE164 && seenInFile.has(phoneE164));
    if (phoneE164) seenInFile.add(phoneE164);

    return {
      rowIndex: idx + 1,
      householdName,
      isIndividualGuest,
      salutation: String(r.salutation || 'Dear').trim(),
      memberName,
      relationLabel,
      age,
      whatsappRecipient: whatsappRecipient || Boolean(phoneE164 && !hasFamilyHeadPhone),
      phoneRaw: rawPhone,
      phoneE164,
      email: r.email ? String(r.email).trim().toLowerCase() : undefined,
      side: (['bride', 'groom', 'both'].includes(String(r.side || '').toLowerCase())
        ? String(r.side).toLowerCase()
        : 'bride') as 'bride' | 'groom' | 'both',
      guestOrigin: (normalizeGuestOriginInput(
        r['guest geography'] ||
          r.guestgeography ||
          r.geography ||
          r.guestorigin ||
          r['guest origin'] ||
          r['origin tier'] ||
          r.origintier ||
          r.origin
      ) || 'outstation') as 'local' | 'outstation' | 'nri',
      invitedCeremonies: String(r.invitedceremonies || r.ceremonies || 'ALL'),
      functionGroup:
        String(
          r['function group'] ??
            r.functiongroup ??
            r.functiongroupid ??
            r.invitetier ??
            r['invite tier'] ??
            r.tier ??
            ''
        ).trim() || undefined,
      inviteTier:
        String(
          r['function group'] ??
            r.functiongroup ??
            r.functiongroupid ??
            r.invitetier ??
            r['invite tier'] ??
            r.tier ??
            ''
        ).trim() || undefined,
      inviteScope: (['individual', 'couple', 'sahparivar', 'named_only'].includes(
        String(r.invitescope || r['invite scope'] || r.scope || '').toLowerCase()
      )
        ? String(r.invitescope || r['invite scope'] || r.scope).toLowerCase()
        : isIndividualGuest
        ? 'individual'
        : undefined) as HouseholdInviteScope | undefined,
      seatCap:
        r.seatcap !== undefined || r['seat cap'] !== undefined || r.seats !== undefined
          ? Number(r.seatcap ?? r['seat cap'] ?? r.seats) || undefined
          : undefined,
      customTags,
      dietaryTags: String(r.dietary || r['dietary tags'] || 'Vegetarian')
        .split(/[,;|]/)
        .map((t) => t.trim())
        .filter(Boolean),
      ageGroup,
      preferredLocale: r.preferredlocale ? String(r.preferredlocale).trim() : undefined,
      valid: errors.length === 0,
      errors,
      duplicateInDb,
      duplicateInFile,
    };
  });

  return {
    totalRows: staged.length,
    validRows: staged.filter((s) => s.valid).length,
    duplicateCount: staged.filter((s) => s.duplicateInDb || s.duplicateInFile).length,
    rows: staged,
  };
}

/**
 * Commits validated guest rows into the 3-level Household -> Members graph.
 * Groups rows sharing identical (householdName + primaryPhoneE164) into one Household.
 */
export async function commitStagedHouseholds(input: {
  agencyId: string;
  weddingId: string;
  rows: Array<{
    householdName: string;
    isIndividualGuest?: boolean;
    salutation?: string;
    memberName: string;
    relationLabel?: string;
    age?: number;
    whatsappRecipient?: boolean;
    phoneE164?: string | null;
    email?: string;
    side?: 'bride' | 'groom' | 'both';
    guestOrigin?: 'local' | 'outstation' | 'nri';
    invitedCeremonies?: string;
    functionGroup?: string;
    functionGroupId?: string;
    /** @deprecated Legacy aliases accepted alongside functionGroup / functionGroupId. */
    inviteTier?: string;
    inviteTierId?: string;
    inviteScope?: HouseholdInviteScope;
    seatCap?: number;
    customTags?: string[];
    dietaryTags?: string[];
    ageGroup?: 'adult' | 'child' | 'elder';
    preferredLocale?: string;
  }>;
}) {
  const Household = getHouseholdModel();
  const Ceremony = getCeremonyModel();
  const [ceremonies, wedding] = await Promise.all([
    Ceremony.find({ agencyId: input.agencyId, weddingId: input.weddingId }).lean(),
    getWeddingModelDef()
      .findOne({ _id: input.weddingId, agencyId: input.agencyId })
      .select('title isDemo venueCountry functionGroups inviteTiers rsvpConfig tonePackKey')
      .lean(),
  ]);
  const functionGroups = readWeddingFunctionGroups(wedding);

  const currentMemberAgg = await Household.aggregate([
    { $match: { weddingId: new Types.ObjectId(input.weddingId) } },
    { $project: { memberCount: { $size: '$members' } } },
    { $group: { _id: null, total: { $sum: '$memberCount' } } },
  ]);
  const existingGuests = currentMemberAgg[0]?.total || 0;
  await assertWithinGuestQuota(input.agencyId, input.weddingId, input.rows.length);

  const grouped = new Map<string, typeof input.rows>();
  for (let i = 0; i < input.rows.length; i++) {
    const r = input.rows[i];
    const cleanName = String(r.householdName || '').trim();
    const key = r.isIndividualGuest
      ? `solo::${r.phoneE164 || i}::${i}`
      : `family::${cleanName.toLowerCase()}::${r.isIndividualGuest ? '1' : '0'}`;
    const list = grouped.get(key) || [];
    list.push(r);
    grouped.set(key, list);
  }

  let createdHouseholds = 0;
  let createdMembers = 0;

  for (const [, membersRows] of grouped.entries()) {
    const firstWithPhone = membersRows.find((r) => Boolean(r.phoneE164)) || membersRows[0];
    const first = membersRows[0];
    const primaryPhoneE164 = String(firstWithPhone.phoneE164 || '').trim();
    if (!primaryPhoneE164) continue;
    const tokenBase = first.householdName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 10) || 'guest';
    const accessToken = `${tokenBase}-${generateUrlToken(8).toLowerCase()}`;

    const requestedGroupId = first.functionGroupId || first.inviteTierId;
    const requestedGroupInput = first.functionGroup || first.inviteTier;
    const matchedGroup =
      (requestedGroupId && functionGroups.find((g) => g.groupId === requestedGroupId)) ||
      (requestedGroupInput &&
        functionGroups.find(
          (g) =>
            g.groupId === requestedGroupInput ||
            String(g.label || '').toLowerCase() === String(requestedGroupInput).toLowerCase()
        )) ||
      null;

    const resolveCeremonyIds = (spec?: string) => {
      if ((!spec || spec.trim().toUpperCase() === 'ALL') && matchedGroup?.ceremonyIds?.length) {
        return matchedGroup.ceremonyIds.map((cid) => new Types.ObjectId(cid));
      }
      if (!spec || spec.trim().toUpperCase() === 'ALL') {
        return ceremonies.map((c) => c._id);
      }
      const wanted = spec
        .split(/[,;|]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      return ceremonies
        .filter((c) => wanted.some((w) => c.title.toLowerCase().includes(w) || c.phaseKey === w))
        .map((c) => c._id);
    };

    const effectiveScope: HouseholdInviteScope =
      first.inviteScope ||
      (first.isIndividualGuest ? 'individual' : undefined) ||
      matchedGroup?.defaultInviteScope ||
      'sahparivar';
    const rawCap =
      first.seatCap ??
      matchedGroup?.defaultSeatCap ??
      (effectiveScope === 'individual'
        ? 1
        : effectiveScope === 'couple'
        ? 2
        : effectiveScope === 'named_only'
        ? membersRows.length
        : Math.max(6, membersRows.length + 2));
    const effectiveSeatCap = Math.max(
      membersRows.length,
      Math.min(30, effectiveScope === 'individual' ? 1 : effectiveScope === 'couple' ? 2 : Number(rawCap) || 6)
    );

    const members = membersRows.map((m, idx) => {
      const invitedCeremonyIds = resolveCeremonyIds(m.invitedCeremonies);
      const isPrimary = idx === 0;
      const memberPhone = m.phoneE164 ? String(m.phoneE164).trim() : '';
      const distinctPhone =
        isPrimary
          ? memberPhone || primaryPhoneE164
          : memberPhone && memberPhone !== primaryPhoneE164
          ? memberPhone
          : undefined;
      return {
        fullName: m.memberName,
        salutation: m.salutation || 'Ji',
        isPrimary,
        ...(distinctPhone ? { phoneE164: distinctPhone } : {}),
        email: isPrimary || m.email !== first.email ? m.email : undefined,
        ...(m.age !== undefined ? { age: m.age } : {}),
        ...(m.relationLabel ? { relationLabel: m.relationLabel } : {}),
        whatsappRecipient: m.whatsappRecipient !== undefined ? Boolean(m.whatsappRecipient) : isPrimary,
        ageGroup: m.ageGroup || 'adult',
        invitedCeremonyIds,
        ceremonyRsvps: invitedCeremonyIds.map((cid) => ({ ceremonyId: cid, status: 'pending' as const })),
        dietaryTags: m.dietaryTags || ['Vegetarian'],
        accessibilityTags: m.ageGroup === 'elder' ? ['Lower Floor Assist'] : [],
        travelLegs: [],
      };
    });

    const combinedCustomTags = Array.from(
      new Set(
        membersRows.flatMap((m) => (Array.isArray(m.customTags) ? m.customTags : [])).map((t) => t.trim()).filter(Boolean)
      )
    ).slice(0, 12);

    const notifyAllMemberPhones = members.filter((m) => Boolean(m.phoneE164)).length > 1 &&
      members.every((m) => !m.phoneE164 || m.whatsappRecipient);

    let familyInviteCode = generateFamilyInviteCode(first.householdName);
    for (let attempt = 0; attempt < 10; attempt++) {
      const clash = await Household.findOne({ weddingId: input.weddingId, familyInviteCode })
        .select('_id')
        .lean();
      if (!clash) break;
      familyInviteCode = generateFamilyInviteCode(first.householdName);
    }

    let momentsViewerCode = generateMomentsViewerCode(first.householdName);
    for (let attempt = 0; attempt < 10; attempt++) {
      const mvClash = await Household.findOne({ weddingId: input.weddingId, momentsViewerCode })
        .select('_id')
        .lean();
      if (!mvClash) break;
      momentsViewerCode = generateMomentsViewerCode(first.householdName);
    }

    // Atomic create with collision retry on familyInviteCode / momentsViewerCode (11000)
    let created = false;
    for (let attempt = 0; attempt < 6 && !created; attempt++) {
      try {
        const createdHh = await Household.create({
          agencyId: input.agencyId,
          weddingId: input.weddingId,
          householdName: first.householdName,
          isIndividualGuest: Boolean(first.isIndividualGuest || effectiveScope === 'individual'),
          salutation: first.salutation || 'Dear',
          accessToken,
          familyInviteCode: attempt === 0 ? familyInviteCode : generateFamilyInviteCode(first.householdName),
          momentsViewerCode: attempt === 0 ? momentsViewerCode : generateMomentsViewerCode(first.householdName),
          functionGroupId: matchedGroup?.groupId,
          inviteScope: effectiveScope,
          invitedSeatCap: effectiveSeatCap,
          maxMembersCap: effectiveSeatCap,
          side: first.side || 'bride',
          guestOrigin: first.guestOrigin || 'outstation',
          needsRoom: first.guestOrigin === 'local' ? 'not_needed' : 'unknown',
          needsPickup: first.guestOrigin === 'local' ? 'not_needed' : 'unknown',
          primaryPhoneE164,
          primaryEmail: first.email,
          preferredLocale: first.preferredLocale,
          customTags: combinedCustomTags,
          notifyAllMemberPhones,
          elderlyFlag: membersRows.some((m) => m.ageGroup === 'elder'),
          members,
        });
        created = true;
        createdHouseholds += 1;
        createdMembers += members.length;
        if (wedding) {
          await syncHouseholdRecipientsToContacts(
            {
              _id: input.weddingId,
              agencyId: input.agencyId,
              title: wedding.title,
              isDemo: wedding.isDemo,
              venueCountry: wedding.venueCountry,
            },
            createdHh.toObject()
          ).catch(() => null);
        }
      } catch (err: any) {
        if (err?.code === 11000 && !String(err?.message || '').includes('primaryPhoneE164')) {
          continue;
        }
        throw err;
      }
    }
  }

  if (createdHouseholds > 0) {
    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      eventName: 'household.updated',
      audience: 'host',
      data: { action: 'csv_imported', createdHouseholds, createdMembers },
    }).catch(() => null);
  }

  return { createdHouseholds, createdMembers };
}

export async function emitHouseholdRsvpUpdatedEvent(
  household: any,
  cancelledNudges = 0,
  source?: string
): Promise<void> {
  await emitWeddingDomainEvent({
    agencyId: String(household.agencyId),
    weddingId: String(household.weddingId),
    eventName: 'rsvp.updated',
    audience: 'all',
    householdId: String(household._id),
    data: {
      householdId: String(household._id),
      householdName: household.householdName,
      rsvpStatus: household.rsvpStatus,
      cancelledNudges,
    },
    activity: {
      actorRole: source && source !== 'portal' ? 'planner' : 'guest',
      actorName: household.householdName,
      summary: `${household.householdName} updated RSVP to "${household.rsvpStatus}"`,
      entityType: 'household',
      entityId: String(household._id),
      hostVisible: true,
    },
  });
}

/**
 * Guest RSVP submission (per-member x per-ceremony OR 1-tap All Invited + optional travel legs)
 * and zero-OTP 1-tap Decline with optional blessing note.
 */
export async function submitGuestRsvp(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  mode: 'attending' | 'maybe' | 'declined' | 'preserve';
  expectedVersion?: number;
  requirePendingStatus?: boolean;
  deferRsvpUpdatedEvent?: boolean;
  submittedByMemberId?: string;
  declineBlessingNote?: string;
  songRequest?: string;
  sangeetPerformanceOptIn?: boolean;
  sangeetPerformanceNote?: string;
  guestOrigin?: 'local' | 'outstation' | 'nri';
  needsRoom?: 'unknown' | 'yes' | 'own_stay' | 'not_needed';
  needsPickup?: 'unknown' | 'yes' | 'self_arranged' | 'not_needed';
  earlyArrivalRequested?: boolean;
  lateCheckoutRequested?: boolean;
  importantNotes?: string;
  sectionNotes?: {
    meals?: string;
    drinks?: string;
    rooms?: string;
    travel?: string;
    general?: string;
  };
  wheelchairNeeded?: boolean;
  cribNeeded?: boolean;
  stayNeeded?: 'hotel_room' | 'own_stay' | 'undecided';
  beverageSelections?: string[] | { household?: string; [k: string]: any };
  customQuestionAnswers?: Record<string, string | boolean | string[]>;
  source?: 'portal' | 'whatsapp_audio' | 'whatsapp_text' | 'manual';
  memberUpdates?: Array<{
    memberId: string;
    allInvitedAttending?: boolean;
    ceremonyRsvps?: Array<{ ceremonyId: string; status: 'attending' | 'maybe' | 'declined' }>;
    attendingCeremonyIds?: string[];
    maybeCeremonyIds?: string[];
    dietaryTags?: string[];
    accessibilityTags?: string[];
    beverageChoice?: string;
    rsvpAnswers?: Record<string, string | boolean | string[]>;
    travelLeg?: {
      direction: 'arrival' | 'departure';
      mode: 'flight' | 'train' | 'bus' | 'road';
      carrierCode?: string;
      arrivalTime?: string | Date;
      departureTime?: string | Date;
      originCity?: string;
      destinationCity?: string;
      terminalOrStation?: string;
    };
    travelLegs?: Array<{
      direction: 'arrival' | 'departure';
      mode: 'flight' | 'train' | 'bus' | 'road';
      carrierCode?: string;
      arrivalTime?: string | Date;
      departureTime?: string | Date;
      originCity?: string;
      destinationCity?: string;
      terminalOrStation?: string;
    }>;
  }>;
  applyFirstTravelToAllMembers?: boolean;
}) {
  const Household = getHouseholdModel();
  let household = await Household.findOne({
    _id: input.householdId,
    agencyId: input.agencyId,
    weddingId: input.weddingId,
  });
  if (!household) throw new Error('Household not found.');

  const rsvpPolicyWedding = await getWeddingModelDef()
    .findOne({ _id: input.weddingId, agencyId: input.agencyId })
    .select('rsvpConfig helpdeskContacts')
    .lean();
  const effectiveRsvpPolicy = resolveEffectiveRsvpConfigForWedding(rsvpPolicyWedding || {});
  const isGuestPortalWrite = (input.source || 'portal') === 'portal';

  if (
    isGuestPortalWrite &&
    effectiveRsvpPolicy.lockRsvpAfterDeadline &&
    effectiveRsvpPolicy.rsvpDeadline
  ) {
    const deadlineDt = new Date(effectiveRsvpPolicy.rsvpDeadline);
    if (!Number.isNaN(deadlineDt.getTime()) && Date.now() > deadlineDt.getTime()) {
      const err: any = new Error(
        'RSVPs are now closed because the deadline has passed. Please contact the wedding helpdesk to request changes.'
      );
      err.status = 403;
      err.code = 'RSVP_DEADLINE_LOCKED';
      err.rsvpDeadline = deadlineDt.toISOString();
      err.helpdeskContacts = (rsvpPolicyWedding?.helpdeskContacts || []).filter(
        (c: any) => c?.enabled !== false
      );
      throw err;
    }
  }

  if (isGuestPortalWrite && effectiveRsvpPolicy.allowMaybeRsvp === false) {
    const hasMaybeCeremony = Array.isArray(input.memberUpdates) && input.memberUpdates.some((mu) => {
      if (Array.isArray(mu?.maybeCeremonyIds) && mu.maybeCeremonyIds.length > 0) return true;
      return Array.isArray(mu?.ceremonyRsvps) && mu.ceremonyRsvps.some((cr) => String(cr?.status) === 'maybe');
    });
    if (input.mode === 'maybe' || hasMaybeCeremony) {
      const err: any = new Error('"Maybe" responses are disabled for this wedding. Please select Attending or Declined.');
      err.status = 400;
      err.code = 'MAYBE_RSVP_DISABLED';
      throw err;
    }
  }

  if (
    isGuestPortalWrite &&
    input.mode !== 'declined' &&
    input.mode !== 'preserve' &&
    input.customQuestionAnswers &&
    typeof input.customQuestionAnswers === 'object'
  ) {
    const requiredMissing = (effectiveRsvpPolicy.questions || []).filter((q: any) => {
      if (!q || q.enabled === false || !q.required) return false;
      const val = (input.customQuestionAnswers as Record<string, any>)[q.key];
      if (val === undefined || val === null) return true;
      if (typeof val === 'string') return !val.trim();
      if (Array.isArray(val)) return val.length === 0;
      return false;
    });
    if (requiredMissing.length > 0) {
      const err: any = new Error(`Please answer required question: ${requiredMissing[0].label}`);
      err.status = 400;
      err.code = 'REQUIRED_QUESTION_MISSING';
      throw err;
    }
  }

  if (input.requirePendingStatus && household.rsvpStatus !== 'pending') {
    const err: any = new Error(
      "Your family's RSVP has already been submitted. Please verify with your mobile number to view or update it."
    );
    err.status = 409;
    err.code = 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED';
    throw err;
  }

  if (
    input.expectedVersion !== undefined &&
    Number.isFinite(Number(input.expectedVersion)) &&
    typeof household.__v === 'number' &&
    household.__v !== Number(input.expectedVersion)
  ) {
    const err: any = new Error('Another family member just updated this RSVP. Please refresh and save again.');
    err.status = 409;
    err.code = 'RSVP_CONFLICT_RETRY';
    throw err;
  }

  const [weddingDoc, ceremonyDocs] = await Promise.all([
    getWeddingModelDef()
      .findOne({ _id: household.weddingId, agencyId: household.agencyId })
      .lean(),
    getCeremonyModel()
      .find({ agencyId: household.agencyId, weddingId: household.weddingId })
      .lean(),
  ]);
  const skipRsvpCeremonyIds = new Set(
    (ceremonyDocs || [])
      .filter((c: any) => Boolean(c?.rsvpOverrides?.skipRsvp))
      .map((c: any) => String(c._id))
  );

  if (input.mode === 'declined') {
    household.rsvpStatus = 'declined';
    household.rsvpSource = input.source || 'portal';
    if (effectiveRsvpPolicy.collectDeclineBlessings !== false) {
      household.declineBlessingNote = input.declineBlessingNote?.trim() || undefined;
    }
    for (const member of household.members) {
      const seenCids = new Set<string>();
      for (const r of member.ceremonyRsvps) {
        const cidStr = r.ceremonyId ? String(r.ceremonyId) : '';
        if (cidStr && skipRsvpCeremonyIds.has(cidStr)) {
          if (r.status === 'declined') r.status = 'pending';
          seenCids.add(cidStr);
          continue;
        }
        r.status = 'declined';
        if (cidStr) seenCids.add(cidStr);
      }
      for (const cid of member.invitedCeremonyIds || []) {
        const cidStr = String(cid);
        if (!seenCids.has(cidStr)) {
          member.ceremonyRsvps.push({
            ceremonyId: cid,
            status: skipRsvpCeremonyIds.has(cidStr) ? ('pending' as const) : ('declined' as const),
          });
        }
      }
    }
  } else if (input.mode === 'maybe') {
    // Legacy 'maybe' normalized strictly into canonical 'pending' (Decision 1).
    household.rsvpStatus = 'pending';
    household.rsvpSource = input.source || 'portal';
    for (const member of household.members) {
      if (member.ceremonyRsvps.length > 0) {
        for (const r of member.ceremonyRsvps) {
          r.status = 'pending';
        }
      } else {
        member.ceremonyRsvps = member.invitedCeremonyIds.map((cid) => ({
          ceremonyId: cid,
          status: 'pending' as const,
        }));
      }
      const upd = input.memberUpdates?.find((u) => u.memberId === String(member._id));
      const memberLegs = upd?.travelLegs?.length
        ? upd.travelLegs
        : upd?.travelLeg
        ? [upd.travelLeg]
        : [];
      for (const leg of memberLegs) {
        if (!leg) continue;
        const direction = leg.direction === 'departure' ? 'departure' : 'arrival';
        const existingLeg = member.travelLegs.find((l) => l.direction === direction);
        const toValidDate = (v?: string | Date): Date | undefined => {
          if (!v) return undefined;
          const d = new Date(v);
          return Number.isNaN(d.getTime()) ? undefined : d;
        };
        const parsedArrival = direction === 'arrival' ? toValidDate(leg.arrivalTime) : undefined;
        const parsedDeparture =
          direction === 'departure'
            ? toValidDate(leg.departureTime) || toValidDate(leg.arrivalTime)
            : toValidDate(leg.departureTime);
        if (existingLeg) {
          existingLeg.mode = leg.mode || existingLeg.mode || 'flight';
          existingLeg.carrierCode = leg.carrierCode;
          if (direction === 'arrival') existingLeg.arrivalTime = parsedArrival;
          else existingLeg.departureTime = parsedDeparture;
          existingLeg.originCity = leg.originCity;
          existingLeg.destinationCity = leg.destinationCity;
          existingLeg.terminalOrStation = leg.terminalOrStation;
          if (!existingLeg.pickupStatus) existingLeg.pickupStatus = 'pending';
        } else {
          member.travelLegs.push({
            _id: new Types.ObjectId(),
            direction,
            mode: leg.mode || 'flight',
            carrierCode: leg.carrierCode,
            ...(direction === 'arrival' ? { arrivalTime: parsedArrival } : { departureTime: parsedDeparture }),
            originCity: leg.originCity,
            destinationCity: leg.destinationCity,
            terminalOrStation: leg.terminalOrStation,
            pickupStatus: 'pending',
          });
        }
      }
    }
    household.markModified('members');
  } else {
    let anyAttending = false;
    let anyMaybe = false;
    let anyDeclined = false;
    const sharedLegsRaw = input.applyFirstTravelToAllMembers
      ? input.memberUpdates?.find((u) => (u.travelLegs && u.travelLegs.length > 0) || u.travelLeg)
      : undefined;
    const sharedTravelList = sharedLegsRaw?.travelLegs?.length
      ? sharedLegsRaw.travelLegs
      : sharedLegsRaw?.travelLeg
      ? [sharedLegsRaw.travelLeg]
      : [];

    for (const member of household.members) {
      const upd = input.memberUpdates?.find((u) => u.memberId === String(member._id));
      const prevStatusByCid = new Map(
        (member.ceremonyRsvps || [])
          .filter((r) => r?.ceremonyId)
          .map((r) => [String(r.ceremonyId), r.status] as const)
      );
      if (upd?.allInvitedAttending) {
        member.ceremonyRsvps = member.invitedCeremonyIds.map((cid) => ({
          ceremonyId: cid,
          status: 'attending',
        }));
      } else if (upd?.ceremonyRsvps) {
        const invitedSet = new Set((member.invitedCeremonyIds || []).map((id) => String(id)));
        for (const cr of upd.ceremonyRsvps) {
          if (!invitedSet.has(String(cr.ceremonyId))) {
            const err: any = new Error('One or more selected ceremonies are not on your invitation.');
            err.status = 403;
            err.code = 'UNINVITED_CEREMONY';
            throw err;
          }
          const existing = member.ceremonyRsvps.find((x) => String(x.ceremonyId) === cr.ceremonyId);
          if (existing) {
            existing.status = cr.status;
          } else {
            member.ceremonyRsvps.push({
              ceremonyId: new Types.ObjectId(cr.ceremonyId),
              status: cr.status,
            });
          }
        }
        // Preserve / derive informational-only (`skipRsvp`) ceremonies without marking them declined
        if (skipRsvpCeremonyIds.size > 0) {
          const sentCids = new Set(upd.ceremonyRsvps.map((cr) => String(cr.ceremonyId)));
          const memberHasAtt = member.ceremonyRsvps.some(
            (cr) => !skipRsvpCeremonyIds.has(String(cr.ceremonyId)) && cr.status === 'attending'
          );
          for (const cid of member.invitedCeremonyIds || []) {
            const cidStr = String(cid);
            if (!skipRsvpCeremonyIds.has(cidStr) || sentCids.has(cidStr)) continue;
            const prevSkip = prevStatusByCid.get(cidStr);
            const derivedSkipStatus: 'attending' | 'pending' = memberHasAtt
              ? 'attending'
              : prevSkip === 'attending'
              ? 'attending'
              : 'pending';
            const existing = member.ceremonyRsvps.find((x) => String(x.ceremonyId) === cidStr);
            if (existing) {
              existing.status = derivedSkipStatus;
            } else {
              member.ceremonyRsvps.push({ ceremonyId: cid, status: derivedSkipStatus });
            }
          }
        }
      } else if (Array.isArray(upd?.attendingCeremonyIds) || Array.isArray(upd?.maybeCeremonyIds)) {
        const invitedSet = new Set((member.invitedCeremonyIds || []).map((id) => String(id)));
        const chosenAttending = new Set((upd?.attendingCeremonyIds || []).map(String));
        const chosenMaybe = new Set((upd?.maybeCeremonyIds || []).map(String));
        for (const cid of [...chosenAttending, ...chosenMaybe]) {
          if (!invitedSet.has(cid)) {
            const err: any = new Error('One or more selected ceremonies are not on your invitation.');
            err.status = 403;
            err.code = 'UNINVITED_CEREMONY';
            throw err;
          }
        }
        const nonSkipInvited = (member.invitedCeremonyIds || []).filter(
          (cid) => !skipRsvpCeremonyIds.has(String(cid))
        );
        const hasAnyAttending = chosenAttending.size > 0;
        const hasAnyMaybe = chosenMaybe.size > 0;
        member.ceremonyRsvps = member.invitedCeremonyIds.map((cid) => {
          const cidStr = String(cid);
          if (skipRsvpCeremonyIds.has(cidStr)) {
            const prevSkip = prevStatusByCid.get(cidStr);
            const skipStatus: 'attending' | 'pending' = chosenAttending.has(cidStr)
              ? 'attending'
              : chosenMaybe.has(cidStr)
              ? 'pending'
              : hasAnyAttending
              ? 'attending'
              : hasAnyMaybe
              ? 'pending'
              : prevSkip && prevSkip !== 'declined'
              ? (prevSkip === 'attending' ? 'attending' : 'pending')
              : nonSkipInvited.length === 0 && input.mode === 'attending'
              ? 'attending'
              : 'pending';
            return { ceremonyId: cid, status: skipStatus };
          }
          return {
            ceremonyId: cid,
            status: chosenAttending.has(cidStr)
              ? 'attending'
              : chosenMaybe.has(cidStr)
              ? 'pending'
              : 'declined',
          };
        });
      } else if (
        input.mode !== 'preserve' &&
        (!input.memberUpdates || input.memberUpdates.length === 0)
      ) {
        member.ceremonyRsvps = member.invitedCeremonyIds.map((cid) => ({
          ceremonyId: cid,
          status: 'attending',
        }));
      }

      if (upd?.dietaryTags) member.dietaryTags = upd.dietaryTags;
      if (upd?.accessibilityTags) member.accessibilityTags = upd.accessibilityTags;
      if (upd?.beverageChoice !== undefined && effectiveRsvpPolicy.beverageConfig?.enabled !== false) {
        member.beverageChoice = upd.beverageChoice;
      }
      if (upd?.rsvpAnswers && typeof upd.rsvpAnswers === 'object') {
        const cleanedAnswers: Record<string, string | boolean | string[]> = {};
        for (const [k, rawVal] of Object.entries(upd.rsvpAnswers)) {
          const cleanKey = String(k || '').trim().slice(0, 80);
          if (!cleanKey) continue;
          if (typeof rawVal === 'boolean') {
            cleanedAnswers[cleanKey] = rawVal;
          } else if (Array.isArray(rawVal)) {
            cleanedAnswers[cleanKey] = Array.from(
              new Set(rawVal.map((item) => String(item || '').trim().slice(0, 120)).filter(Boolean))
            ).slice(0, 20);
          } else if (rawVal !== undefined && rawVal !== null) {
            cleanedAnswers[cleanKey] = String(rawVal).trim().slice(0, 300);
          }
        }
        member.rsvpAnswers = { ...(member.rsvpAnswers || {}), ...cleanedAnswers };
        household.markModified('members');
      }

      const memberLegs = upd?.travelLegs?.length
        ? upd.travelLegs
        : upd?.travelLeg
        ? [upd.travelLeg]
        : sharedTravelList;
      for (const leg of memberLegs) {
        if (!leg) continue;
        const direction = leg.direction === 'departure' ? 'departure' : 'arrival';
        const existingLeg = member.travelLegs.find((l) => l.direction === direction);
        const toValidDate = (v?: string | Date): Date | undefined => {
          if (!v) return undefined;
          const d = new Date(v);
          return Number.isNaN(d.getTime()) ? undefined : d;
        };
        const parsedArrival = direction === 'arrival' ? toValidDate(leg.arrivalTime) : undefined;
        const parsedDeparture =
          direction === 'departure'
            ? toValidDate(leg.departureTime) || toValidDate(leg.arrivalTime)
            : toValidDate(leg.departureTime);
        if (existingLeg) {
          existingLeg.mode = leg.mode || existingLeg.mode || 'flight';
          existingLeg.carrierCode = leg.carrierCode;
          if (direction === 'arrival') {
            existingLeg.arrivalTime = parsedArrival;
          } else {
            existingLeg.departureTime = parsedDeparture;
          }
          existingLeg.originCity = leg.originCity;
          existingLeg.destinationCity = leg.destinationCity;
          existingLeg.terminalOrStation = leg.terminalOrStation;
          if (!existingLeg.pickupStatus) {
            existingLeg.pickupStatus = 'pending';
          }
        } else {
          member.travelLegs.push({
            _id: new Types.ObjectId(),
            direction,
            mode: leg.mode || 'flight',
            carrierCode: leg.carrierCode,
            ...(direction === 'arrival' ? { arrivalTime: parsedArrival } : { departureTime: parsedDeparture }),
            originCity: leg.originCity,
            destinationCity: leg.destinationCity,
            terminalOrStation: leg.terminalOrStation,
            pickupStatus: 'pending',
          });
        }
      }

      for (const cr of member.ceremonyRsvps) {
        if (cr.status === 'attending') anyAttending = true;
        if (cr.status === 'maybe') anyMaybe = true;
        if (cr.status === 'declined') anyDeclined = true;
      }
    }

    if (input.mode !== 'preserve') {
      const hasAnyMemberCeremonies = (household.members || []).some(
        (m: any) =>
          (Array.isArray(m?.ceremonyRsvps) && m.ceremonyRsvps.length > 0) ||
          (Array.isArray(m?.invitedCeremonyIds) && m.invitedCeremonyIds.length > 0)
      );
      if (hasAnyMemberCeremonies) {
        recomputeHouseholdRsvpStatusFromMembers(
          household,
          skipRsvpCeremonyIds.size > 0 ? skipRsvpCeremonyIds : undefined
        );
      } else {
        household.rsvpStatus = input.mode === 'attending' ? 'confirmed' : household.rsvpStatus;
      }
      household.rsvpSource = input.source || 'portal';
    }
  }

  if (input.songRequest !== undefined) {
    household.songRequest = String(input.songRequest || '').trim().slice(0, 160) || undefined;
  }
  if (input.sangeetPerformanceOptIn !== undefined) {
    household.sangeetPerformanceOptIn = Boolean(input.sangeetPerformanceOptIn);
  }
  if (input.sangeetPerformanceNote !== undefined) {
    household.sangeetPerformanceNote = String(input.sangeetPerformanceNote || '').trim().slice(0, 200) || undefined;
  }
  if (input.guestOrigin && ['local', 'outstation', 'nri'].includes(input.guestOrigin)) {
    household.guestOrigin = input.guestOrigin;
  }
  if (input.needsRoom && ['unknown', 'yes', 'own_stay', 'not_needed'].includes(input.needsRoom)) {
    household.needsRoom = input.needsRoom;
  } else if (household.guestOrigin === 'local' && (!household.needsRoom || household.needsRoom === 'unknown')) {
    household.needsRoom = 'not_needed';
  }
  if (input.needsPickup && ['unknown', 'yes', 'self_arranged', 'not_needed'].includes(input.needsPickup)) {
    household.needsPickup = input.needsPickup;
  } else if (household.guestOrigin === 'local' && (!household.needsPickup || household.needsPickup === 'unknown')) {
    household.needsPickup = 'not_needed';
  }
  if (input.earlyArrivalRequested !== undefined) {
    household.earlyArrivalRequested = Boolean(input.earlyArrivalRequested);
  }
  if (input.lateCheckoutRequested !== undefined) {
    household.lateCheckoutRequested = Boolean(input.lateCheckoutRequested);
  }
  if (input.importantNotes !== undefined) {
    household.importantNotes = String(input.importantNotes || '').trim().slice(0, 600) || undefined;
  }
  if (input.sectionNotes && typeof input.sectionNotes === 'object') {
    const nextNotes = { ...(household.sectionNotes || {}) };
    const noteKeys: Array<'meals' | 'drinks' | 'rooms' | 'travel' | 'general'> = [
      'meals',
      'drinks',
      'rooms',
      'travel',
      'general',
    ];
    for (const k of noteKeys) {
      if ((input.sectionNotes as Record<string, any>)[k] !== undefined) {
        const cleaned = String((input.sectionNotes as Record<string, any>)[k] || '')
          .trim()
          .slice(0, 500);
        if (cleaned) nextNotes[k] = cleaned;
        else delete nextNotes[k];
      }
    }
    household.sectionNotes = Object.keys(nextNotes).length > 0 ? nextNotes : undefined;
    household.markModified('sectionNotes');
    // Mirror `sectionNotes.meals` <-> `importantNotes` for backward compatibility
    if (input.sectionNotes.meals !== undefined) {
      const mealNote = String(input.sectionNotes.meals || '').trim().slice(0, 500);
      household.importantNotes = mealNote || undefined;
    }
  } else if (input.importantNotes !== undefined) {
    const cleanedImportant = String(input.importantNotes || '').trim().slice(0, 500);
    const nextNotes = { ...(household.sectionNotes || {}) };
    if (cleanedImportant) nextNotes.meals = cleanedImportant;
    else delete nextNotes.meals;
    household.sectionNotes = Object.keys(nextNotes).length > 0 ? nextNotes : undefined;
    household.markModified('sectionNotes');
  }
  if (input.mode !== 'declined' && effectiveRsvpPolicy.sectionNotes) {
    const noteOrder: Array<'meals' | 'drinks' | 'rooms' | 'travel' | 'general'> = [
      'meals',
      'drinks',
      'rooms',
      'travel',
      'general',
    ];
    for (const key of noteOrder) {
      const rule = effectiveRsvpPolicy.sectionNotes[key];
      if (!rule?.enabled || !rule.required) continue;
      const val =
        key === 'meals'
          ? String(household.sectionNotes?.meals || household.importantNotes || '').trim()
          : String(household.sectionNotes?.[key] || '').trim();
      if (!val) {
        const err: any = new Error(`Please fill in "${rule.label}" before submitting your RSVP.`);
        err.status = 400;
        err.code = 'SECTION_NOTE_REQUIRED';
        throw err;
      }
    }
  }
  if (input.wheelchairNeeded !== undefined) {
    household.wheelchairNeeded = Boolean(input.wheelchairNeeded);
  }
  if (input.cribNeeded !== undefined) {
    household.cribNeeded = Boolean(input.cribNeeded);
  }
  if (input.stayNeeded && ['hotel_room', 'own_stay', 'undecided', 'yes', 'no', 'not_needed'].includes(input.stayNeeded)) {
    const rawStay = String(input.stayNeeded).toLowerCase();
    household.stayNeeded =
      rawStay === 'yes' ? 'hotel_room' : rawStay === 'no' ? 'not_needed' : input.stayNeeded;
    if (!input.needsRoom) {
      if (rawStay === 'hotel_room' || rawStay === 'yes') household.needsRoom = 'yes';
      else if (rawStay === 'own_stay') household.needsRoom = 'own_stay';
      else if (rawStay === 'no' || rawStay === 'not_needed') household.needsRoom = 'not_needed';
    }
  }
  let normalizedHouseholdDrinks: string[] | undefined;
  if (effectiveRsvpPolicy.beverageConfig?.enabled !== false) {
    if (Array.isArray(input.beverageSelections)) {
      normalizedHouseholdDrinks = Array.from(
        new Set(input.beverageSelections.map((b) => String(b || '').trim().slice(0, 60)).filter(Boolean))
      ).slice(0, 12);
      household.beverageSelections = normalizedHouseholdDrinks;
    } else if (input.beverageSelections && typeof input.beverageSelections === 'object') {
      const objVals = Object.values(input.beverageSelections)
        .flatMap((v) => (Array.isArray(v) ? v : [v]))
        .map((b) => String(b || '').trim().slice(0, 60))
        .filter(Boolean);
      normalizedHouseholdDrinks = Array.from(new Set(objVals)).slice(0, 12);
      household.beverageSelections = normalizedHouseholdDrinks;
    }
  }
  if (normalizedHouseholdDrinks && normalizedHouseholdDrinks.length > 0 && input.mode !== 'declined') {
    for (const member of household.members) {
      const upd = input.memberUpdates?.find((u) => u.memberId === String(member._id));
      const hasAtt = (member.ceremonyRsvps || []).some((cr) => cr.status === 'attending');
      if (hasAtt && upd?.beverageChoice === undefined && !member.beverageChoice) {
        member.beverageChoice = normalizedHouseholdDrinks[0];
      }
    }
    household.markModified('members');
  }
  if (input.customQuestionAnswers && typeof input.customQuestionAnswers === 'object') {
    const cleanedCustom: Record<string, string | boolean | string[]> = {};
    for (const [k, rawVal] of Object.entries(input.customQuestionAnswers)) {
      const cleanKey = String(k || '').trim().slice(0, 64);
      if (!cleanKey) continue;
      if (typeof rawVal === 'boolean') {
        cleanedCustom[cleanKey] = rawVal;
      } else if (Array.isArray(rawVal)) {
        cleanedCustom[cleanKey] = rawVal
          .map((v) => String(v || '').trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 12);
      } else {
        cleanedCustom[cleanKey] = String(rawVal || '').trim().slice(0, 240);
      }
    }
    household.customQuestionAnswers = {
      ...(household.customQuestionAnswers || {}),
      ...cleanedCustom,
    };
    household.markModified('customQuestionAnswers');

    // Bridge unified preset question answers into canonical household operational fields.
    if (cleanedCustom.wheelchair_assist !== undefined || cleanedCustom.wheelchair_need !== undefined) {
      const val = cleanedCustom.wheelchair_assist ?? cleanedCustom.wheelchair_need;
      if (typeof val === 'boolean' && input.wheelchairNeeded === undefined) {
        household.wheelchairNeeded = val;
      }
    }
    if (cleanedCustom.baby_crib !== undefined || cleanedCustom.crib_need !== undefined) {
      const val = cleanedCustom.baby_crib ?? cleanedCustom.crib_need;
      if (typeof val === 'boolean' && input.cribNeeded === undefined) {
        household.cribNeeded = val;
      }
    }
    if (cleanedCustom.sangeet_dance !== undefined && input.sangeetPerformanceOptIn === undefined) {
      if (typeof cleanedCustom.sangeet_dance === 'boolean') {
        household.sangeetPerformanceOptIn = cleanedCustom.sangeet_dance;
      }
    }
    if (cleanedCustom.song_request !== undefined && input.songRequest === undefined) {
      if (typeof cleanedCustom.song_request === 'string' && cleanedCustom.song_request.trim()) {
        household.songRequest = cleanedCustom.song_request.trim().slice(0, 160);
      }
    }
    if (cleanedCustom.allergy_note !== undefined && typeof cleanedCustom.allergy_note === 'string') {
      const allergyStr = cleanedCustom.allergy_note.trim();
      if (allergyStr && !input.importantNotes) {
        const existingNotes = String(household.importantNotes || '').trim();
        if (!existingNotes.toLowerCase().includes(allergyStr.toLowerCase())) {
          household.importantNotes = existingNotes
            ? `${existingNotes}; Allergy: ${allergyStr}`.slice(0, 600)
            : allergyStr.slice(0, 600);
        }
      }
    }
  }

  const cleanSubmittedMemberId = String(input.submittedByMemberId || '').trim();
  const submittedByMember = cleanSubmittedMemberId
    ? household.members.find((m) => String(m._id) === cleanSubmittedMemberId)
    : undefined;
  if (submittedByMember) {
    household.rsvpSubmittedByMemberId = submittedByMember._id;
    household.rsvpSubmittedByName = submittedByMember.fullName;
  } else if (input.requirePendingStatus && household.members.length > 0 && !household.rsvpSubmittedByName) {
    const fallbackPrimary = household.members.find((m) => m.isPrimary) || household.members[0];
    if (fallbackPrimary) {
      household.rsvpSubmittedByMemberId = fallbackPrimary._id;
      household.rsvpSubmittedByName = fallbackPrimary.fullName;
    }
  }

  if (input.requirePendingStatus) {
    if (!household.initialRsvpSubmittedAt) {
      household.initialRsvpSubmittedAt = new Date();
    }
    const plainDoc = household.toObject() as Record<string, any>;
    delete plainDoc._id;
    delete plainDoc.__v;
    delete plainDoc.createdAt;
    delete plainDoc.updatedAt;
    const atomicFilter: Record<string, any> = {
      _id: household._id,
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      rsvpStatus: 'pending',
    };
    if (input.expectedVersion !== undefined && Number.isFinite(Number(input.expectedVersion))) {
      atomicFilter.__v = Number(input.expectedVersion);
    }
    const atomicSaved = await Household.findOneAndUpdate(
      atomicFilter,
      { $set: plainDoc, $inc: { __v: 1 } },
      { new: true }
    );
    if (!atomicSaved) {
      const latest = await Household.findOne({
        _id: household._id,
        weddingId: input.weddingId,
      })
        .select('rsvpStatus __v')
        .lean();
      if (latest && latest.rsvpStatus !== 'pending') {
        const err: any = new Error(
          "Your family's RSVP has already been submitted. Please verify with your mobile number to view or update it."
        );
        err.status = 409;
        err.code = 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED';
        throw err;
      }
      const err: any = new Error(
        'Another family member just updated this RSVP. Please refresh and save again.'
      );
      err.status = 409;
      err.code = 'RSVP_CONFLICT_RETRY';
      throw err;
    }
    household = atomicSaved;
  } else {
    await household.save();
  }

  // Auto-Tighten on RSVP: Immediately revoke active GUEST sessions for declined non-primary members
  // and emit `household.cap_tightened` if confirmed attending count < invitedSeatCap
  let revokedDeclinedSessions = 0;
  try {
    const anyExplicitPrimary = household.members.some((m) => m.isPrimary === true);
    const declinedNonPrimary = household.members.filter((m, idx) => {
      const isPrimary = m.isPrimary === true || (!anyExplicitPrimary && idx === 0);
      if (isPrimary) return false;
      return (
        household.rsvpStatus === 'declined' ||
        (m.ceremonyRsvps.length > 0 && m.ceremonyRsvps.every((r) => r.status === 'declined'))
      );
    });
    if (declinedNonPrimary.length > 0) {
      const memberIds = declinedNonPrimary.map((m) => m._id);
      const memberPhones = declinedNonPrimary
        .map((m) => m.phoneE164)
        .filter((p): p is string => Boolean(p && p !== household.primaryPhoneE164));
      const memberEmails = declinedNonPrimary
        .map((m) => m.email)
        .filter((e): e is string => Boolean(e && e !== household.primaryEmail));
      const orClauses: any[] = [{ memberId: { $in: memberIds } }];
      if (memberPhones.length > 0) orClauses.push({ verifiedIdentifier: { $in: memberPhones } });
      if (memberEmails.length > 0) orClauses.push({ verifiedIdentifier: { $in: memberEmails } });

      const revokeRes = await getGuestSessionModel().updateMany(
        {
          weddingId: household.weddingId,
          householdId: household._id,
          role: 'GUEST',
          revokedAt: { $exists: false },
          $or: orClauses,
        },
        { $set: { revokedAt: new Date() } }
      );
      revokedDeclinedSessions = revokeRes.modifiedCount;
    }

    const attendingMembersCount = household.members.filter((m) =>
      m.ceremonyRsvps.some((r) => r.status === 'attending')
    ).length;
    const invitedSeatCap = household.invitedSeatCap ?? household.maxMembersCap ?? 6;
    if (
      (household.rsvpStatus === 'confirmed' || household.rsvpStatus === 'partial') &&
      attendingMembersCount < invitedSeatCap
    ) {
      await emitWeddingDomainEvent({
        agencyId: String(household.agencyId),
        weddingId: String(household.weddingId),
        eventName: 'household.cap_tightened',
        audience: 'host',
        data: {
          householdId: String(household._id),
          householdName: household.householdName,
          invitedSeatCap,
          effectiveSeatCap: Math.max(1, attendingMembersCount),
          revokedDeclinedSessions,
        },
        activity: {
          actorRole: input.source && input.source !== 'portal' ? 'planner' : 'guest',
          actorName: household.householdName,
          summary: `${household.householdName} seat cap auto-tightened to ${Math.max(1, attendingMembersCount)}/${invitedSeatCap} attending${
            revokedDeclinedSessions > 0 ? ` (${revokedDeclinedSessions} declined session(s) revoked)` : ''
          }`,
          entityType: 'household',
          entityId: String(household._id),
          hostVisible: true,
        },
      });
    }
  } catch {
    // Non-blocking session revocation / cap tighten event
  }

  // Auto-release hotel rooms and vehicle stops cleanly when guest opts out or declines
  try {
    const shouldReleaseRooms =
      household.rsvpStatus === 'declined' ||
      ['own_stay', 'not_needed'].includes(String(household.needsRoom || ''));
    if (shouldReleaseRooms) {
      const Room = getRoomModel();
      const assignedRooms = await Room.find({
        agencyId: household.agencyId,
        weddingId: household.weddingId,
        assignedHouseholdId: household._id,
      })
        .select('_id visibility')
        .lean();
      if (assignedRooms.length > 0) {
        const openRoomIds = assignedRooms
          .filter((r: any) => r.visibility !== 'maintenance')
          .map((r: any) => r._id);
        const maintRoomIds = assignedRooms
          .filter((r: any) => r.visibility === 'maintenance')
          .map((r: any) => r._id);
        const clearFields = {
          assignedHouseholdId: null,
          keyHandedOver: false,
          keyHandedOverAt: null,
          hamperPlaced: false,
          hamperStatus: 'not_needed',
          hamperTier: '',
          hamperNotes: '',
        };
        if (openRoomIds.length > 0) {
          await Room.updateMany(
            { _id: { $in: openRoomIds }, agencyId: household.agencyId, weddingId: household.weddingId },
            { $set: { ...clearFields, visibility: 'available' }, $inc: { version: 1 } }
          );
        }
        if (maintRoomIds.length > 0) {
          await Room.updateMany(
            { _id: { $in: maintRoomIds }, agencyId: household.agencyId, weddingId: household.weddingId },
            { $set: clearFields, $inc: { version: 1 } }
          );
        }
        await Household.updateOne(
          { _id: household._id, agencyId: household.agencyId, weddingId: household.weddingId },
          { $set: { roomIds: [] } }
        );
        household.roomIds = [];
        await emitWeddingDomainEvent({
          agencyId: String(household.agencyId),
          weddingId: String(household.weddingId),
          eventName: 'room.updated',
          audience: 'all',
          householdId: String(household._id),
          data: {
            householdId: String(household._id),
            releasedByGuestOptOut: true,
            roomIds: assignedRooms.map((r: any) => String(r._id)),
          },
          dispatchOutboundWebhooks: false,
        });
      }
    }

    const shouldReleasePickups =
      household.rsvpStatus === 'declined' ||
      ['self_arranged', 'not_needed'].includes(String(household.needsPickup || ''));
    if (shouldReleasePickups) {
      const TravelBatch = getTravelBatchModel();
      const affectedBatches = await TravelBatch.find({
        agencyId: household.agencyId,
        weddingId: household.weddingId,
        'memberStops.householdId': household._id,
      });
      if (affectedBatches.length > 0) {
        const hhIdStr = String(household._id);
        for (const batch of affectedBatches) {
          const prevCount = (batch.memberStops || []).length;
          batch.memberStops = (batch.memberStops || []).filter(
            (s: any) => String(s.householdId) !== hhIdStr
          );
          if (batch.memberStops.length !== prevCount) {
            batch.version += 1;
            await batch.save();
          }
        }
        await Household.updateOne(
          { _id: household._id, agencyId: household.agencyId, weddingId: household.weddingId },
          { $set: { 'members.$[].travelLegs.$[].batchId': null } }
        );
        for (const m of household.members || []) {
          for (const leg of m.travelLegs || []) {
            leg.batchId = null;
          }
        }
        await emitWeddingDomainEvent({
          agencyId: String(household.agencyId),
          weddingId: String(household.weddingId),
          eventName: 'pickup.updated',
          audience: 'all',
          householdId: hhIdStr,
          data: {
            householdId: hhIdStr,
            releasedByGuestOptOut: true,
            batchIds: affectedBatches.map((b) => String(b._id)),
          },
          dispatchOutboundWebhooks: false,
        });
      }
    }
  } catch {
    // Non-blocking clean unassignment on opt-out
  }

  // Auto-cancel pending RSVP nudges immediately upon confirm or decline!
  const cancelled = await getMessageJobModel().updateMany(
    {
      agencyId: household.agencyId,
      weddingId: household.weddingId,
      householdId: household._id,
      autoStage: 'rsvp_nudge',
      status: 'queued',
    },
    { $set: { status: 'cancelled' } }
  );

  // Sync automated T-2h ceremony prep reminders cleanly with confirmed Split RSVP attendance
  try {
    if (weddingDoc) {
      await syncHouseholdPrepReminders({
        wedding: weddingDoc as any,
        ceremonies: ceremonyDocs as any[],
        household,
      });
    }
  } catch {
    // Non-blocking reminder sync
  }

  if (!input.deferRsvpUpdatedEvent) {
    await emitHouseholdRsvpUpdatedEvent(household, cancelled.modifiedCount, input.source);
  }

  return household;
}

function isNonVegDietaryTag(lower: string, nonVegKeys: Set<string>): boolean {
  return (
    nonVegKeys.has(lower) ||
    lower.includes('non-veg') ||
    lower.includes('non veg') ||
    lower.includes('nonveg') ||
    lower.includes('nonvegetarian') ||
    lower.includes('halal') ||
    /\b(meat|chicken|mutton|seafood|fish|poultry)\b/i.test(lower)
  );
}

function dedupeDietaryTagsForMember(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(clean);
  }
  return out;
}

interface NormalizedDietaryOpt {
  key: string;
  label: string;
  isChauviharEarlyMeal: boolean;
  isNonVeg: boolean;
}

const ALLERGY_PREP_PATTERNS: Array<{ key: string; label: string; regex: RegExp }> = [
  { key: 'gluten_free', label: 'Gluten-Free / Celiac', regex: /\b(gluten[- ]?free|celiac|coeliac|no wheat)\b/i },
  { key: 'nut_allergy', label: 'Nut / Peanut Allergy', regex: /\b(nut[- ]?free|nuts? allergy|peanut|tree nut|almond|cashew)\b/i },
  { key: 'dairy_free', label: 'Dairy / Lactose-Free', regex: /\b(dairy[- ]?free|lactose[- ]?(free|intolerant)|no milk)\b/i },
  { key: 'soy_free', label: 'Soy-Free / Soy Allergy', regex: /\b(soy[- ]?free|soy allergy)\b/i },
  { key: 'egg_free', label: 'Egg-Free', regex: /\b(egg[- ]?free|no egg)\b/i },
  { key: 'shellfish_allergy', label: 'Shellfish / Seafood Allergy', regex: /\b(shellfish|seafood allergy)\b/i },
  { key: 'diabetic_low_sugar', label: 'Diabetic / Low Sugar', regex: /\b(diabetic|sugar[- ]?free|low[- ]?sugar|no sugar)\b/i },
  { key: 'swaminarayan_prep', label: 'No Onion / No Garlic Prep', regex: /\b(swaminarayan|no[- ]?onion|no[- ]?garlic)\b/i },
];

function extractSanitizedAllergyKeysForMember(member: any, household: any): Array<{ key: string; label: string }> {
  const haystackParts: string[] = [];
  for (const t of member?.dietaryTags || []) haystackParts.push(String(t || ''));
  for (const t of member?.accessibilityTags || []) haystackParts.push(String(t || ''));
  for (const t of household?.accessibilityNeeds || []) haystackParts.push(String(t || ''));
  if (household?.importantNotes) haystackParts.push(String(household.importantNotes));
  if (household?.sectionNotes?.meals) haystackParts.push(String(household.sectionNotes.meals));
  if (member?.rsvpAnswers && typeof member.rsvpAnswers === 'object') {
    for (const [k, v] of Object.entries(member.rsvpAnswers)) {
      const kl = k.toLowerCase();
      if (kl.includes('allerg') || kl.includes('diet') || kl.includes('food') || kl.includes('prep')) {
        haystackParts.push(Array.isArray(v) ? v.join(' ') : String(v || ''));
      }
    }
  }
  const haystack = haystackParts.join(' | ').trim();
  if (!haystack) return [];
  const hits: Array<{ key: string; label: string }> = [];
  const matchedKeys = new Set<string>();
  for (const pat of ALLERGY_PREP_PATTERNS) {
    if (pat.regex.test(haystack)) {
      matchedKeys.add(pat.key);
      hits.push({ key: pat.key, label: pat.label });
    }
  }
  if (hits.length === 0 && /\ballerg(y|ic|ies)\b/i.test(haystack)) {
    hits.push({ key: 'general_allergy', label: 'Food Allergy Reported' });
  }
  return hits;
}

function resolvePrimaryDietaryOptionForMember(
  rawTags: string[],
  configuredOptions: NormalizedDietaryOpt[],
  nonVegKeys: Set<string>,
  chauviharKeys: Set<string>,
  pureVegOnly: boolean,
  ageGroup?: string
): string | null {
  if (configuredOptions.length === 0) return null;
  const nonVegSafeFallback =
    configuredOptions.find(
      (o) => !o.isNonVeg && !/kid|child/i.test(`${o.key} ${o.label}`)
    ) ||
    configuredOptions.find((o) => !o.isNonVeg) ||
    configuredOptions[0];

  const effectiveTags = pureVegOnly
    ? rawTags.map((t) =>
        isNonVegDietaryTag(String(t || '').toLowerCase(), nonVegKeys)
          ? nonVegSafeFallback.label
          : t
      )
    : rawTags;

  const lowers = dedupeDietaryTagsForMember(effectiveTags).map((t) => t.toLowerCase());
  if (lowers.length === 0 && ageGroup === 'child') {
    const kidsOpt = configuredOptions.find((o) => /kid|child/i.test(`${o.key} ${o.label}`));
    if (kidsOpt) return kidsOpt.key;
  }

  // 1. Direct key or label match across configured options (prioritize explicit specialty tags when multiple exist)
  const orderedSpecialtyFirst = [...configuredOptions].sort((a, b) => {
    const score = (o: NormalizedDietaryOpt) => {
      const k = `${o.key} ${o.label}`.toLowerCase();
      if (o.isChauviharEarlyMeal || k.includes('chauvihar') || k.includes('sunset')) return 5;
      if (k.includes('jain')) return 4;
      if (o.isNonVeg || isNonVegDietaryTag(k, nonVegKeys)) return 3;
      if (/kid|child|vegan|swaminarayan|sattvic|seafood|egg/i.test(k)) return 2;
      return 1;
    };
    return score(b) - score(a);
  });

  for (const opt of orderedSpecialtyFirst) {
    const optKey = opt.key.toLowerCase();
    const optLabel = opt.label.toLowerCase();
    const optBase = optLabel.replace(/\([^)]*\)/g, '').trim();
    for (const tag of lowers) {
      if (
        tag === optKey ||
        tag === optLabel ||
        (optBase.length >= 3 && tag === optBase)
      ) {
        return opt.key;
      }
    }
  }

  // 2. Semantic fallback matching imported CSV labels -> configured option keys
  for (const tag of lowers) {
    if (chauviharKeys.has(tag) || tag.includes('chauvihar') || tag.includes('sunset')) {
      const hit =
        configuredOptions.find((o) => o.isChauviharEarlyMeal || /chauvihar|sunset/i.test(`${o.key} ${o.label}`)) ||
        configuredOptions.find((o) => /jain/i.test(`${o.key} ${o.label}`));
      if (hit) return hit.key;
    }
  }
  for (const tag of lowers) {
    if (tag.includes('jain')) {
      const hit = configuredOptions.find((o) => /jain/i.test(`${o.key} ${o.label}`));
      if (hit) return hit.key;
    }
  }
  for (const tag of lowers) {
    if (isNonVegDietaryTag(tag, nonVegKeys) || /\begg/i.test(tag)) {
      const seafoodHit = /seafood|fish/i.test(tag)
        ? configuredOptions.find((o) => /seafood|fish/i.test(`${o.key} ${o.label}`))
        : undefined;
      const eggHit = /\begg/i.test(tag)
        ? configuredOptions.find((o) => /\begg/i.test(`${o.key} ${o.label}`))
        : undefined;
      const halalHit = /halal/i.test(tag)
        ? configuredOptions.find((o) => /halal/i.test(`${o.key} ${o.label}`))
        : undefined;
      const hit = seafoodHit || eggHit || halalHit || configuredOptions.find((o) => o.isNonVeg);
      if (hit) return hit.key;
    }
  }
  for (const tag of lowers) {
    if (/swaminarayan/i.test(tag)) {
      const hit = configuredOptions.find((o) => /swaminarayan/i.test(`${o.key} ${o.label}`));
      if (hit) return hit.key;
    }
    if (/vegan|dairy[- ]?free/i.test(tag)) {
      const hit = configuredOptions.find((o) => /vegan|dairy/i.test(`${o.key} ${o.label}`));
      if (hit) return hit.key;
    }
    if (/kid|child/i.test(tag)) {
      const hit = configuredOptions.find((o) => /kid|child/i.test(`${o.key} ${o.label}`));
      if (hit) return hit.key;
    }
  }

  for (const opt of configuredOptions) {
    const optBase = opt.label.toLowerCase().replace(/\([^)]*\)/g, '').trim();
    for (const tag of lowers) {
      if ((optBase.length >= 3 && tag.includes(optBase)) || (tag.length >= 3 && optBase.includes(tag))) {
        return opt.key;
      }
    }
  }

  if (ageGroup === 'child') {
    const explicitSpecialty = lowers.some((t) => /jain|chauvihar|sunset|vegan|non[- ]?veg|halal/i.test(t));
    if (!explicitSpecialty) {
      const kidsOpt = configuredOptions.find((o) => /kid|child/i.test(`${o.key} ${o.label}`));
      if (kidsOpt && lowers.some((t) => /kid|child/i.test(t))) return kidsOpt.key;
    }
  }

  return nonVegSafeFallback.key;
}

/**
 * Computes real-time Ceremony & Catering Headcount Aggregation across the 3-level household graph.
 */
export async function computeWeddingCateringSummary(
  weddingId: string,
  opts?: { sideFilter?: 'bride' | 'groom'; viewerHostSide?: 'bride' | 'groom' }
) {
  const householdFilter: Record<string, any> = { weddingId };
  const effectiveSide = opts?.sideFilter || opts?.viewerHostSide;
  if (effectiveSide === 'bride' || effectiveSide === 'groom') {
    householdFilter.side = { $in: [effectiveSide, 'both'] };
  }
  const [wedding, ceremonies, households] = await Promise.all([
    getWeddingModelDef().findById(weddingId).select('rsvpConfig tonePackKey').lean(),
    getCeremonyModel().find({ weddingId }).sort({ sortOrder: 1 }).lean(),
    getHouseholdModel().find(householdFilter).lean(),
  ]);

  const effectiveRsvp = resolveEffectiveRsvpConfigForWedding(wedding || {});
  const configuredDietaryOptions: NormalizedDietaryOpt[] = (effectiveRsvp.dietaryOptions || [])
    .filter((d) => d.enabled !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((d) => ({
      key: String(d.key),
      label: String(d.label),
      isChauviharEarlyMeal: Boolean(d.isChauviharEarlyMeal),
      isNonVeg: Boolean(d.isNonVeg),
    }));
  const chauviharKeys = new Set(
    effectiveRsvp.dietaryOptions
      .filter((d) => d.isChauviharEarlyMeal)
      .flatMap((d) => [d.key.toLowerCase(), d.label.toLowerCase()])
  );
  const nonVegKeys = new Set(
    effectiveRsvp.dietaryOptions
      .filter((d) => d.isNonVeg)
      .flatMap((d) => [d.key.toLowerCase(), d.label.toLowerCase()])
  );

  const configuredDrinkOptions: Array<{ key: string; label: string }> =
    effectiveRsvp.beverageConfig?.enabled
      ? (effectiveRsvp.beverageConfig.options || [])
          .filter((o) => o && o.enabled !== false && String(o.label || '').trim().length > 0)
          .map((o) => ({
            key: String(o.key),
            label: String(o.label).trim(),
          }))
      : [];

  const matchConfiguredDrinkOption = (rawDrink: string): { key: string; label: string } | null => {
    const clean = String(rawDrink || '').trim();
    if (!clean || configuredDrinkOptions.length === 0) return null;
    const lower = clean.toLowerCase();
    for (const opt of configuredDrinkOptions) {
      if (opt.key.toLowerCase() === lower || opt.label.toLowerCase() === lower) {
        return opt;
      }
    }
    for (const opt of configuredDrinkOptions) {
      const optLower = opt.label.toLowerCase();
      if ((optLower.length >= 3 && lower.includes(optLower)) || (lower.length >= 3 && optLower.includes(lower))) {
        return opt;
      }
    }
    return null;
  };

  let confirmedHouseholds = 0;
  let maybeHouseholds = 0;
  let declinedHouseholds = 0;
  let pendingHouseholds = 0;
  let totalAttendingPax = 0;
  let totalMaybePax = 0;
  let chauviharCount = 0;
  let vegCount = 0;
  let jainCount = 0;
  let nonVegCount = 0;
  let kidsCount = 0;
  let barGuestsCount = 0;
  const dietaryTotals: Record<string, number> = {};
  const beverageTotals: Record<string, number> = {};
  const ageTotals = { adult: 0, child: 0, elder: 0 };
  const globalAllergyMap = new Map<string, { key: string; label: string; count: number }>();

  const makeZeroDietaryCounts = (): Record<string, number> => {
    const rec: Record<string, number> = {};
    for (const opt of configuredDietaryOptions) {
      rec[opt.key] = 0;
    }
    return rec;
  };

  const makeZeroDrinkCounts = (): Record<string, number> => {
    const rec: Record<string, number> = {};
    for (const opt of configuredDrinkOptions) {
      rec[opt.key] = 0;
    }
    return rec;
  };

  const ceremonyMetaById = new Map<string, any>();
  const perCeremonyDrinkMaps = new Map<string, Record<string, number>>();
  const perCeremonyMap = new Map<
    string,
    {
      ceremonyId: string;
      title: string;
      phaseKey: string;
      isPrivate: boolean;
      startTime: Date;
      endTime: Date;
      delayMinutes: number;
      state: string;
      venueName: string;
      usingBackupVenue: boolean;
      servingStyle?: string;
      servesFood: boolean;
      servesBar: boolean;
      pureVegOnly: boolean;
      barDisabled: boolean;
      skipRsvp: boolean;
      attendingCount: number;
      maybeCount: number;
      pendingCount: number;
      declinedCount: number;
      counts: {
        confirmed: number;
        pending: number;
        declined: number;
        cancelled: number;
        totalInvited: number;
      };
      chauviharCount: number;
      vegCount: number;
      jainCount: number;
      nonVegCount: number;
      kidsCount: number;
      barCount: number;
      configuredDietaryCounts: Record<string, number>;
      foodBreakdown: Array<{ key: string; label: string; count: number; isNonVeg?: boolean }>;
      drinkBreakdown: Array<{ key: string; label: string; count: number }>;
      allergySummary: Array<{ key: string; label: string; count: number }>;
      dietarySplit: Record<string, number>;
      beverageSplit: Record<string, number>;
    }
  >();
  const perCeremonyAllergyMaps = new Map<string, Map<string, { key: string; label: string; count: number }>>();

  for (const c of ceremonies) {
    const cidStr = String(c._id);
    ceremonyMetaById.set(cidStr, c);
    const rawServingStyle = String((c as any).servingStyle || '').trim().toLowerCase();
    const effectiveServesFood = (c as any).servesFood !== false;
    const rawServesBar = (c as any).servesBar;
    const effectiveServesBar =
      Boolean(effectiveRsvp.beverageConfig?.enabled) &&
      !Boolean(c.rsvpOverrides?.barDisabled) &&
      (typeof rawServesBar === 'boolean'
        ? rawServesBar
        : ['sangeet', 'reception'].includes(String(c.phaseKey)) && !Boolean(c.isSolemnRitual));
    perCeremonyDrinkMaps.set(cidStr, makeZeroDrinkCounts());
    perCeremonyAllergyMaps.set(cidStr, new Map());
    perCeremonyMap.set(cidStr, {
      ceremonyId: cidStr,
      title: c.title,
      phaseKey: c.phaseKey,
      isPrivate: c.isPrivate,
      startTime: c.startTime,
      endTime: c.endTime,
      delayMinutes: Number(c.delayMinutes || 0),
      state: normalizeCeremonyState(c.state),
      venueName: c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName,
      usingBackupVenue: Boolean(c.usingBackupVenue),
      ...(rawServingStyle && rawServingStyle !== 'buffet' ? { servingStyle: rawServingStyle } : {}),
      servesFood: effectiveServesFood,
      servesBar: effectiveServesBar,
      pureVegOnly: Boolean(c.rsvpOverrides?.pureVegOnly),
      barDisabled: !effectiveServesBar,
      skipRsvp: Boolean(c.rsvpOverrides?.skipRsvp),
      attendingCount: 0,
      maybeCount: 0,
      pendingCount: 0,
      declinedCount: 0,
      counts: {
        confirmed: 0,
        pending: 0,
        declined: 0,
        cancelled: 0,
        totalInvited: 0,
      },
      chauviharCount: 0,
      vegCount: 0,
      jainCount: 0,
      nonVegCount: 0,
      kidsCount: 0,
      barCount: 0,
      configuredDietaryCounts: makeZeroDietaryCounts(),
      foodBreakdown: [],
      drinkBreakdown: [],
      allergySummary: [],
      dietarySplit: {},
      beverageSplit: {},
    });
  }

  for (const hh of households) {
    const normHhStatus = normalizeRsvpStatus(hh.rsvpStatus);
    if (normHhStatus === 'confirmed') confirmedHouseholds += 1;
    else if (normHhStatus === 'declined') declinedHouseholds += 1;
    else pendingHouseholds += 1;

    const householdFallbackDrink =
      Array.isArray(hh.beverageSelections) && hh.beverageSelections.length > 0
        ? String(hh.beverageSelections[0] || '').trim()
        : '';

    for (const m of hh.members || []) {
      let memberAttendingAny = false;
      let memberMaybeAny = false;
      const defaultFallbackTag =
        effectiveRsvp.dietaryOptions.find((d) => d.enabled)?.label || '';
      const vegSafeFallbackTag =
        effectiveRsvp.dietaryOptions.find(
          (d) =>
            d.enabled &&
            !d.isNonVeg &&
            !isNonVegDietaryTag(String(d.label || '').toLowerCase(), nonVegKeys)
        )?.label ||
        defaultFallbackTag ||
        'Vegetarian';
      const rawTags =
        m.dietaryTags && m.dietaryTags.length > 0
          ? m.dietaryTags
          : defaultFallbackTag
            ? [defaultFallbackTag]
            : [];
      const memberAllergyHits = extractSanitizedAllergyKeysForMember(m, hh);

      // Deduplicate invitedCeremonyIds + ceremonyRsvps so every invited guest-ceremony slot
      // maps cleanly into Confirmed, Pending (incl. Maybe), or Cancelled (Declined) with zero drift.
      const statusByCeremony = new Map<string, 'attending' | 'maybe' | 'declined' | 'pending'>();
      for (const cid of m.invitedCeremonyIds || []) {
        const cidStr = String(cid || '');
        if (cidStr && perCeremonyMap.has(cidStr)) {
          statusByCeremony.set(cidStr, 'pending');
        }
      }
      for (const r of m.ceremonyRsvps || []) {
        const cidStr = String(r?.ceremonyId || '');
        if (!cidStr || !perCeremonyMap.has(cidStr)) continue;
        const st = String(r.status || 'pending');
        const normalized: 'attending' | 'maybe' | 'declined' | 'pending' =
          st === 'attending'
            ? 'attending'
            : st === 'maybe'
              ? 'maybe'
              : st === 'declined'
                ? 'declined'
                : 'pending';
        statusByCeremony.set(cidStr, normalized);
      }

      for (const [cidStr, rStatus] of statusByCeremony.entries()) {
        const entry = perCeremonyMap.get(cidStr);
        const ceremonyObj = ceremonyMetaById.get(cidStr);
        if (!entry) continue;
        if (rStatus === 'attending') {
          entry.attendingCount += 1;
          memberAttendingAny = true;
          if (m.ageGroup === 'child') entry.kidsCount += 1;

          if (entry.servesFood) {
            const matchedOptionKey = resolvePrimaryDietaryOptionForMember(
              m.dietaryTags && m.dietaryTags.length > 0 ? m.dietaryTags : rawTags,
              configuredDietaryOptions,
              nonVegKeys,
              chauviharKeys,
              Boolean(ceremonyObj?.rsvpOverrides?.pureVegOnly),
              m.ageGroup
            );
            if (matchedOptionKey) {
              entry.configuredDietaryCounts[matchedOptionKey] =
                (entry.configuredDietaryCounts[matchedOptionKey] || 0) + 1;
            }

            const cerAllergyMap = perCeremonyAllergyMaps.get(cidStr);
            if (cerAllergyMap && memberAllergyHits.length > 0) {
              for (const hit of memberAllergyHits) {
                const prev = cerAllergyMap.get(hit.key);
                if (prev) prev.count += 1;
                else cerAllergyMap.set(hit.key, { key: hit.key, label: hit.label, count: 1 });
              }
            }

            if (rawTags.length > 0) {
              const effectiveCeremonyTags = dedupeDietaryTagsForMember(
                ceremonyObj?.rsvpOverrides?.pureVegOnly
                  ? rawTags.map((t: string) =>
                      isNonVegDietaryTag(String(t || '').toLowerCase(), nonVegKeys)
                        ? vegSafeFallbackTag
                        : t
                    )
                  : rawTags
              );

              let isChauvihar = false;
              let isJain = false;
              let isNonVeg = false;
              for (const tag of effectiveCeremonyTags) {
                entry.dietarySplit[tag] = (entry.dietarySplit[tag] || 0) + 1;
                const lower = tag.toLowerCase();
                if (chauviharKeys.has(lower) || lower.includes('chauvihar')) {
                  isChauvihar = true;
                }
                if (lower.includes('jain')) {
                  isJain = true;
                } else if (isNonVegDietaryTag(lower, nonVegKeys)) {
                  isNonVeg = true;
                }
              }
              if (isChauvihar) entry.chauviharCount += 1;
              if (isJain) entry.jainCount += 1;
              else if (isNonVeg) entry.nonVegCount += 1;
              else entry.vegCount += 1;
            }
          }

          const effectiveMemberDrink = String(m.beverageChoice || householdFallbackDrink || '').trim();
          if (entry.servesBar && effectiveMemberDrink) {
            entry.beverageSplit[effectiveMemberDrink] =
              (entry.beverageSplit[effectiveMemberDrink] || 0) + 1;
            const matchedDrink = matchConfiguredDrinkOption(effectiveMemberDrink);
            const drinkMap = perCeremonyDrinkMaps.get(cidStr);
            if (matchedDrink && drinkMap) {
              drinkMap[matchedDrink.key] = (drinkMap[matchedDrink.key] || 0) + 1;
              entry.barCount += 1;
            } else if (BEVERAGE_INTENT_REGEX.test(effectiveMemberDrink)) {
              entry.barCount += 1;
            }
          }
        } else if (rStatus === 'maybe') {
          entry.maybeCount += 1;
          memberMaybeAny = true;
        } else if (rStatus === 'declined') {
          entry.declinedCount += 1;
        } else {
          entry.pendingCount += 1;
        }
      }

      if (memberAttendingAny) {
        totalAttendingPax += 1;
        for (const hit of memberAllergyHits) {
          const prev = globalAllergyMap.get(hit.key);
          if (prev) prev.count += 1;
          else globalAllergyMap.set(hit.key, { key: hit.key, label: hit.label, count: 1 });
        }
        const ag = (m.ageGroup || 'adult') as 'adult' | 'child' | 'elder';
        ageTotals[ag] = (ageTotals[ag] || 0) + 1;
        if (ag === 'child') kidsCount += 1;

        const dedupedMemberTags = dedupeDietaryTagsForMember(rawTags);
        let isChauvihar = false;
        let isJain = false;
        let isNonVeg = false;
        for (const tag of dedupedMemberTags) {
          dietaryTotals[tag] = (dietaryTotals[tag] || 0) + 1;
          const lower = tag.toLowerCase();
          if (chauviharKeys.has(lower) || lower.includes('chauvihar')) {
            isChauvihar = true;
          }
          if (lower.includes('jain')) {
            isJain = true;
          } else if (isNonVegDietaryTag(lower, nonVegKeys)) {
            isNonVeg = true;
          }
        }
        if (isChauvihar) chauviharCount += 1;
        if (isJain) jainCount += 1;
        else if (isNonVeg) nonVegCount += 1;
        else vegCount += 1;

        const hasBarCeremony = Array.from(perCeremonyMap.values()).some((cer) => cer.servesBar);
        if (effectiveRsvp.beverageConfig.enabled && hasBarCeremony && m.beverageChoice) {
          beverageTotals[m.beverageChoice] = (beverageTotals[m.beverageChoice] || 0) + 1;
          if (BEVERAGE_INTENT_REGEX.test(String(m.beverageChoice))) {
            barGuestsCount += 1;
          }
        }
      } else if (memberMaybeAny) {
        totalMaybePax += 1;
      }
    }
  }

  const hasAnyNonNonVegFood = configuredDietaryOptions.some((o) => !o.isNonVeg);
  const perCeremony = Array.from(perCeremonyMap.values()).map((row) => {
    const aMap = perCeremonyAllergyMaps.get(row.ceremonyId);
    row.allergySummary = aMap
      ? Array.from(aMap.values()).sort((a, b) => b.count - a.count)
      : [];
    const confirmed = row.attendingCount;
    const pending = row.pendingCount + row.maybeCount;
    const declined = row.declinedCount;
    row.counts = {
      confirmed,
      pending,
      declined,
      cancelled: declined,
      totalInvited: confirmed + pending + declined,
    };
    row.foodBreakdown =
      row.servesFood && configuredDietaryOptions.length > 0
        ? configuredDietaryOptions
            .filter((opt) => !(row.pureVegOnly && hasAnyNonNonVegFood && opt.isNonVeg))
            .map((opt) => ({
              key: opt.key,
              label: opt.label,
              count: Number(row.configuredDietaryCounts[opt.key] || 0),
              ...(opt.isNonVeg ? { isNonVeg: true } : {}),
            }))
        : [];
    const cerDrinkMap = perCeremonyDrinkMaps.get(row.ceremonyId) || {};
    row.drinkBreakdown =
      row.servesBar && configuredDrinkOptions.length > 0
        ? configuredDrinkOptions.map((opt) => ({
            key: opt.key,
            label: opt.label,
            count: Number(cerDrinkMap[opt.key] || 0),
          }))
        : [];
    return row;
  });

  const dashboardAllCeremonies = {
    confirmed: 0,
    pending: 0,
    declined: 0,
    cancelled: 0,
    totalInvited: 0,
  };
  for (const row of perCeremony) {
    dashboardAllCeremonies.confirmed += row.counts.confirmed;
    dashboardAllCeremonies.pending += row.counts.pending;
    dashboardAllCeremonies.declined += row.counts.declined;
    dashboardAllCeremonies.cancelled += row.counts.cancelled;
    dashboardAllCeremonies.totalInvited += row.counts.totalInvited;
  }

  const allEventsConfiguredDietaryCounts = makeZeroDietaryCounts();
  let allEventsTotalPlates = 0;
  let allEventsTotalMaybePlates = 0;
  let allEventsTotalBarPlates = 0;
  const allEventsAllergyMap = new Map<string, { key: string; label: string; count: number }>();
  for (const row of perCeremony) {
    if (row.servesFood) {
      allEventsTotalPlates += row.attendingCount;
      allEventsTotalMaybePlates += row.maybeCount;
      for (const opt of configuredDietaryOptions) {
        allEventsConfiguredDietaryCounts[opt.key] =
          (allEventsConfiguredDietaryCounts[opt.key] || 0) +
          (row.configuredDietaryCounts[opt.key] || 0);
      }
      for (const a of row.allergySummary) {
        const prev = allEventsAllergyMap.get(a.key);
        if (prev) prev.count += a.count;
        else allEventsAllergyMap.set(a.key, { key: a.key, label: a.label, count: a.count });
      }
    }
    if (row.servesBar) {
      allEventsTotalBarPlates += row.barCount;
    }
  }

  return {
    householdsTotal: households.length,
    confirmedHouseholds,
    maybeHouseholds,
    declinedHouseholds,
    pendingHouseholds,
    totalAttendingPax,
    totalConfirmedPax: totalAttendingPax,
    totalMaybePax,
    vegCount,
    jainCount,
    nonVegCount,
    kidsCount,
    barGuestsCount,
    dietaryTotals,
    chauviharCount,
    beverageTotals,
    ageTotals,
    dashboardAllCeremonies,
    rsvpMenuConfig: {
      foodOptions: configuredDietaryOptions.map((o) => ({
        key: o.key,
        label: o.label,
        ...(o.isNonVeg ? { isNonVeg: true } : {}),
      })),
      barEnabled: Boolean(effectiveRsvp.beverageConfig?.enabled),
      barLabel: String(effectiveRsvp.beverageConfig?.label || 'Drinks & Bar Preference'),
      drinkOptions: configuredDrinkOptions,
    },
    rsvpConfig: {
      configuredDietaryOptions,
      barEnabled: Boolean(effectiveRsvp.beverageConfig?.enabled),
      barLabel: String(effectiveRsvp.beverageConfig?.label || 'Drinks & Bar Preference'),
      drinkOptions: configuredDrinkOptions,
      allowMaybeRsvp: effectiveRsvp.allowMaybeRsvp !== false,
    },
    allergySummary: Array.from(globalAllergyMap.values()).sort((a, b) => b.count - a.count),
    mealNotesCount: households.filter(
      (h: any) =>
        ['confirmed', 'partial'].includes(String(h.rsvpStatus || '')) &&
        Boolean(String(h.sectionNotes?.meals || h.importantNotes || '').trim())
    ).length,
    drinkNotesCount: households.filter(
      (h: any) =>
        ['confirmed', 'partial'].includes(String(h.rsvpStatus || '')) &&
        Boolean(String(h.sectionNotes?.drinks || '').trim())
    ).length,
    allEventsTotals: {
      totalAttendingPlates: allEventsTotalPlates,
      totalMaybePlates: allEventsTotalMaybePlates,
      barPlatesCount: allEventsTotalBarPlates,
      configuredDietaryCounts: allEventsConfiguredDietaryCounts,
      allergySummary: Array.from(allEventsAllergyMap.values()).sort((a, b) => b.count - a.count),
    },
    perCeremony,
  };
}

export type WeddingExportType = 'caterer' | 'hotel' | 'pickup' | 'hamper' | 'rsvp_answers';

/**
 * Generates Indian-Excel-safe UTF-8 BOM CSV or native XLSX exports with text-formatted phones
 * and CSV formula-injection protection.
 */
export async function generateSafeOperationalExport(input: {
  agencyId?: string;
  weddingId: string;
  weddingSlug?: string;
  venueTimezone?: string;
  direction?: 'arrival' | 'departure';
  exportType: WeddingExportType;
  format: 'csv' | 'xlsx';
}): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
  let columns: string[] = [];
  let rows: string[][] = [];
  const scopeFilter: Record<string, any> = {
    ...(input.agencyId ? { agencyId: input.agencyId } : {}),
    weddingId: input.weddingId,
  };
  const safeSlugPrefix = String(input.weddingSlug || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (input.exportType === 'caterer') {
    const summary = await computeWeddingCateringSummary(input.weddingId);
    const dynamicTagKeys = Array.from(
      new Set(summary.perCeremony.flatMap((c) => Object.keys(c.dietarySplit)))
    );
    const dynamicBeverageKeys = Array.from(
      new Set(summary.perCeremony.flatMap((c) => Object.keys(c.beverageSplit || {})))
    );
    columns = [
      'Ceremony',
      'Phase',
      'Private',
      'Confirmed Pax',
      'Pending Pax',
      'Declined Pax',
      ...dynamicTagKeys.map((k) => sanitizeSpreadsheetCell(k)),
      ...dynamicBeverageKeys.map((b) => sanitizeSpreadsheetCell(`Drink: ${b}`)),
      'Dietary Split Summary',
      'Allergies / Special Prep',
      'Drinks / Bar Notes',
    ];
    const formatAllergySummary = (items: any[] | undefined): string =>
      (Array.isArray(items) ? items : [])
        .map((a: any) => (a?.label ? `${a.label}: ${Number(a.count || 0)}` : ''))
        .filter(Boolean)
        .join(' | ');
    const globalAllergyText = formatAllergySummary(summary.allergySummary);
    const catererHouseholds = await getHouseholdModel()
      .find(scopeFilter)
      .select('householdName rsvpStatus sectionNotes importantNotes')
      .lean();
    const globalMealNotes = catererHouseholds
      .filter(
        (h: any) =>
          ['confirmed', 'partial'].includes(String(h.rsvpStatus || '')) &&
          Boolean(String(h.sectionNotes?.meals || h.importantNotes || '').trim())
      )
      .map((h: any) => `${h.householdName}: ${String(h.sectionNotes?.meals || h.importantNotes).trim()}`)
      .join(' | ');
    const globalDrinkNotes = catererHouseholds
      .filter(
        (h: any) =>
          ['confirmed', 'partial'].includes(String(h.rsvpStatus || '')) &&
          Boolean(String(h.sectionNotes?.drinks || '').trim())
      )
      .map((h: any) => `${h.householdName}: ${String(h.sectionNotes.drinks).trim()}`)
      .join(' | ');
    rows = summary.perCeremony.map((c) => [
      sanitizeSpreadsheetCell(c.title),
      sanitizeSpreadsheetCell(c.phaseKey),
      c.isPrivate ? 'Yes' : 'No',
      String(c.attendingCount),
      String(c.pendingCount + c.maybeCount),
      String(c.declinedCount),
      ...dynamicTagKeys.map((k) => String(c.dietarySplit[k] || 0)),
      ...dynamicBeverageKeys.map((b) => String((c.beverageSplit || {})[b] || 0)),
      sanitizeSpreadsheetCell(
        Object.entries(c.dietarySplit)
          .map(([k, v]) => `${k}: ${v}`)
          .join(', ')
      ),
      sanitizeSpreadsheetCell(
        [formatAllergySummary((c as any).allergySummary) || globalAllergyText, globalMealNotes]
          .filter(Boolean)
          .join(' || ')
      ),
      sanitizeSpreadsheetCell(globalDrinkNotes),
    ]);
  } else if (input.exportType === 'hotel' || input.exportType === 'hamper') {
    const [rooms, households] = await Promise.all([
      getRoomModel().find(scopeFilter).sort({ hotelName: 1, floor: 1, roomNumber: 1 }).lean(),
      getHouseholdModel().find(scopeFilter).lean(),
    ]);
    const hhMap = new Map(households.map((h) => [String(h._id), h]));
    if (input.exportType === 'hotel') {
      columns = ['Hotel', 'Wing', 'Floor', 'Room #', 'Type', 'Visibility', 'Household', 'Primary Phone (Text)', 'Pax', 'Check-In IDs Uploaded', 'Guest Room Note', 'Host Note'];
      rows = rooms.map((r) => {
        const hh = r.assignedHouseholdId ? hhMap.get(String(r.assignedHouseholdId)) : null;
        const idCount = hh ? hh.members.filter((m) => Boolean(m.idDocKey)).length : 0;
        return [
          sanitizeSpreadsheetCell(r.hotelName),
          sanitizeSpreadsheetCell(r.wing),
          String(r.floor),
          sanitizeSpreadsheetCell(r.roomNumber),
          sanitizeSpreadsheetCell(r.roomType),
          sanitizeSpreadsheetCell(r.visibility),
          sanitizeSpreadsheetCell(hh?.householdName || 'Unassigned'),
          hh?.primaryPhoneE164 ? sanitizeSpreadsheetCell(hh.primaryPhoneE164) : '',
          String(hh?.members?.length || 0),
          hh ? `${idCount}/${hh.members.length}` : '0/0',
          sanitizeSpreadsheetCell((hh as any)?.sectionNotes?.rooms || ''),
          sanitizeSpreadsheetCell(r.hostPreferenceNote || ''),
        ];
      });
    } else {
      columns = ['Room #', 'Wing', 'Household', 'Dietary / Accessibility', 'Hamper Status', 'Primary Phone'];
      rows = rooms
        .filter((r) => Boolean(r.assignedHouseholdId))
        .map((r) => {
          const hh = hhMap.get(String(r.assignedHouseholdId));
          const dietary = Array.from(new Set((hh?.members || []).flatMap((m) => m.dietaryTags || []))).join(', ');
          const effHamper = normalizeHamperStatus(r.hamperStatus, r.hamperPlaced);
          return [
            sanitizeSpreadsheetCell(r.roomNumber),
            sanitizeSpreadsheetCell(r.wing),
            sanitizeSpreadsheetCell(hh?.householdName || ''),
            sanitizeSpreadsheetCell(dietary),
            sanitizeSpreadsheetCell(HAMPER_STATUS_LABELS[effHamper]),
            sanitizeSpreadsheetCell(hh?.primaryPhoneE164 || ''),
          ];
        });
    }
  } else if (input.exportType === 'rsvp_answers') {
    const [wedding, ceremonies, households] = await Promise.all([
      getWeddingModelDef()
        .findOne(input.agencyId ? { _id: input.weddingId, agencyId: input.agencyId } : { _id: input.weddingId })
        .lean(),
      getCeremonyModel().find(scopeFilter).sort({ sortOrder: 1 }).lean(),
      getHouseholdModel().find(scopeFilter).sort({ householdName: 1 }).lean(),
    ]);
    const effectiveRsvp = resolveEffectiveRsvpConfigForWedding(wedding || {});
    const questions = Array.isArray(effectiveRsvp.questions) ? effectiveRsvp.questions : [];
    const cerMap = new Map(ceremonies.map((c) => [String(c._id), c.title]));
    columns = [
      'Household',
      'Side',
      'RSVP Status',
      'Primary Phone',
      'Member',
      'Primary',
      'Attending Ceremonies',
      'Dietary',
      'Food Allergies / Notes',
      'Drinks / Bar Notes',
      'Room / Stay Notes',
      'Travel / Pickup Notes',
      'General RSVP Notes',
      'Accessibility',
      'Wheelchair Needed',
      'Baby Crib Needed',
      'Beverage',
      'Needs Room',
      'Needs Pickup',
      'Early Arrival',
      'Late Checkout',
      'Song Request',
      'Sangeet Performance',
      'Blessing / Note',
      ...questions.map((q) => sanitizeSpreadsheetCell(`Q: ${q.label}`)),
    ];
    for (const hh of households as any[]) {
      const membersList = Array.isArray(hh.members) && hh.members.length > 0 ? hh.members : [{}];
      const hhCustomObj = (hh.customQuestionAnswers || {}) as Record<string, any>;
      for (const m of membersList) {
        const attendingTitles = (m.ceremonyRsvps || [])
          .filter((r: any) => r.status === 'attending')
          .map((r: any) => cerMap.get(String(r.ceremonyId)) || '')
          .filter(Boolean)
          .join(', ');
        const ansObj = (m.rsvpAnswers || {}) as Record<string, any>;
        rows.push([
          sanitizeSpreadsheetCell(hh.householdName || ''),
          sanitizeSpreadsheetCell(hh.side || ''),
          sanitizeSpreadsheetCell(hh.rsvpStatus || 'pending'),
          sanitizeSpreadsheetCell(hh.primaryPhoneE164 || ''),
          sanitizeSpreadsheetCell(m.fullName || ''),
          m.isPrimary ? 'Yes' : 'No',
          sanitizeSpreadsheetCell(attendingTitles),
          sanitizeSpreadsheetCell((m.dietaryTags || []).join(', ')),
          sanitizeSpreadsheetCell(hh.sectionNotes?.meals || hh.importantNotes || ''),
          sanitizeSpreadsheetCell(hh.sectionNotes?.drinks || ''),
          sanitizeSpreadsheetCell(hh.sectionNotes?.rooms || ''),
          sanitizeSpreadsheetCell(hh.sectionNotes?.travel || ''),
          sanitizeSpreadsheetCell(hh.sectionNotes?.general || ''),
          sanitizeSpreadsheetCell((m.accessibilityTags || []).join(', ')),
          hh.wheelchairNeeded ? 'Yes' : 'No',
          hh.cribNeeded ? 'Yes' : 'No',
          sanitizeSpreadsheetCell(m.beverageChoice || ''),
          sanitizeSpreadsheetCell(hh.needsRoom || 'unknown'),
          sanitizeSpreadsheetCell(hh.needsPickup || 'unknown'),
          hh.earlyArrivalRequested ? 'Yes' : 'No',
          hh.lateCheckoutRequested ? 'Yes' : 'No',
          sanitizeSpreadsheetCell(hh.songRequest || ''),
          hh.sangeetPerformanceOptIn
            ? sanitizeSpreadsheetCell(hh.sangeetPerformanceNote || 'Yes')
            : 'No',
          sanitizeSpreadsheetCell(hh.declineBlessingNote || ''),
          ...questions.map((q) => {
            const val = ansObj[q.key] !== undefined ? ansObj[q.key] : hhCustomObj[q.key];
            if (Array.isArray(val)) return sanitizeSpreadsheetCell(val.join(', '));
            if (typeof val === 'boolean') return val ? 'Yes' : 'No';
            return sanitizeSpreadsheetCell(val ?? '');
          }),
        ]);
      }
    }
  } else {
    const [weddingMeta, batches, households] = await Promise.all([
      input.venueTimezone
        ? Promise.resolve(null)
        : getWeddingModelDef()
            .findOne(input.agencyId ? { _id: input.weddingId, agencyId: input.agencyId } : { _id: input.weddingId })
            .select('venueTimezone subdomainSlug')
            .lean(),
      getTravelBatchModel()
        .find({
          ...scopeFilter,
          ...(input.direction ? { direction: input.direction } : {}),
        })
        .sort({ windowStart: 1 })
        .lean(),
      getHouseholdModel()
        .find({
          ...scopeFilter,
          rsvpStatus: { $in: ['confirmed', 'partial', 'pending', 'maybe'] },
        })
        .select(
          'householdName salutation primaryPhoneE164 side guestOrigin rsvpStatus needsPickup members._id members.fullName members.isPrimary members.travelLegs'
        )
        .sort({ householdName: 1 })
        .lean(),
    ]);

    const venueTz = input.venueTimezone || weddingMeta?.venueTimezone || 'Asia/Kolkata';
    const formatSafeExportDt = (raw?: Date | string | null): string => {
      if (!raw) return '';
      const dt = new Date(raw);
      if (Number.isNaN(dt.getTime())) return '';
      try {
        return new Intl.DateTimeFormat('en-IN', {
          timeZone: venueTz,
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        }).format(dt);
      } catch {
        return dt.toISOString();
      }
    };

    columns = [
      'Direction',
      'Schedule Status',
      'Household',
      'Guest',
      'Side',
      'Pax',
      'Contact Phone (Text)',
      'Mode',
      'Carrier / Train #',
      'Origin City',
      'Terminal / Station',
      `Scheduled Time (${venueTz})`,
      'Assigned Vehicle',
      'Driver & Phone',
      'Pickup Gate',
      'Dispatch Status',
    ];

    const batchById = new Map<string, any>();
    const batchesByHouseholdId = new Map<string, any[]>();
    for (const b of batches as any[]) {
      const bid = String(b._id);
      batchById.set(bid, b);
      for (const stop of b.memberStops || []) {
        const hid = stop?.householdId ? String(stop.householdId) : '';
        if (!hid) continue;
        const arr = batchesByHouseholdId.get(hid) || [];
        if (!arr.some((x) => String(x._id) === bid)) arr.push(b);
        batchesByHouseholdId.set(hid, arr);
      }
    }

    const coveredBatchIds = new Set<string>();
    const scheduleEntries: Array<{ sortMs: number; cells: string[] }> = [];

    for (const hh of households as any[]) {
      const hhId = String(hh._id);
      const hhBatches = batchesByHouseholdId.get(hhId) || [];
      const np = String(hh.needsPickup || 'unknown');
      const origin = String(hh.guestOrigin || 'outstation');
      const members = Array.isArray(hh.members) ? hh.members : [];
      const familyPax = Math.max(1, members.length || 1);
      const primaryGuestName =
        members.find((m: any) => m?.isPrimary)?.fullName || members[0]?.fullName || hh.householdName || '';

      const matchingLegs: Array<{ member: any; leg: any }> = [];
      for (const m of members) {
        for (const leg of m?.travelLegs || []) {
          const legDir: 'arrival' | 'departure' = leg?.direction === 'departure' ? 'departure' : 'arrival';
          if (input.direction && legDir !== input.direction) continue;
          matchingLegs.push({ member: m, leg });
        }
      }

      const excludedFromAutoQueue = np === 'not_needed' || np === 'self_arranged' || (np !== 'yes' && origin === 'local');
      if (excludedFromAutoQueue && hhBatches.length === 0 && matchingLegs.length === 0) {
        continue;
      }

      if (matchingLegs.length > 0) {
        const legCountByDir = { arrival: 0, departure: 0 };
        for (const { leg } of matchingLegs) {
          const d: 'arrival' | 'departure' = leg?.direction === 'departure' ? 'departure' : 'arrival';
          legCountByDir[d] += 1;
        }
        for (const { member, leg } of matchingLegs) {
          const legDir: 'arrival' | 'departure' = leg?.direction === 'departure' ? 'departure' : 'arrival';
          const linkedBatch =
            (leg?.batchId && batchById.get(String(leg.batchId))) ||
            hhBatches.find((b) => (b.direction || 'arrival') === legDir) ||
            null;
          if (linkedBatch) coveredBatchIds.add(String(linkedBatch._id));
          const matchedStop = linkedBatch
            ? (linkedBatch.memberStops || []).find(
                (s: any) =>
                  (leg?._id && String(s?.travelLegId) === String(leg._id)) ||
                  (member?._id && String(s?.memberId) === String(member._id))
              )
            : null;
          const rowPax = matchedStop?.paxCount
            ? Math.max(1, Number(matchedStop.paxCount))
            : legCountByDir[legDir] > 1
            ? 1
            : familyPax;
          const tsRaw =
            legDir === 'departure'
              ? leg?.departureTime || leg?.arrivalTime || linkedBatch?.windowStart
              : leg?.arrivalTime || leg?.departureTime || linkedBatch?.windowStart;
          const tsMs = tsRaw && !Number.isNaN(new Date(tsRaw).getTime()) ? new Date(tsRaw).getTime() : Number.MAX_SAFE_INTEGER - 1;
          const scheduleStatus = linkedBatch
            ? 'Assigned to Vehicle'
            : tsRaw
            ? 'Ready to Assign'
            : 'Flight Details Pending';
          const vehicleDesc = linkedBatch
            ? [linkedBatch.vehicleLabel || linkedBatch.batchLabel, linkedBatch.vehiclePlate]
                .filter(Boolean)
                .join(' · ')
            : '';
          const driverDesc = linkedBatch
            ? [linkedBatch.driverName, linkedBatch.driverPhoneE164].filter(Boolean).join(' · ')
            : '';
          const dispatchLabel = linkedBatch
            ? TRAVEL_BATCH_STATUS_LABELS[normalizeTravelBatchStatus(linkedBatch.status)] || linkedBatch.status
            : '';
          scheduleEntries.push({
            sortMs: tsMs,
            cells: [
              legDir === 'departure' ? 'Departure' : 'Arrival',
              scheduleStatus,
              sanitizeSpreadsheetCell(hh.householdName || ''),
              sanitizeSpreadsheetCell(member?.fullName || primaryGuestName),
              sanitizeSpreadsheetCell(hh.side || ''),
              String(rowPax),
              sanitizeSpreadsheetCell(hh.primaryPhoneE164 || ''),
              sanitizeSpreadsheetCell(leg?.mode || linkedBatch?.mode || ''),
              sanitizeSpreadsheetCell(leg?.carrierCode || linkedBatch?.carrierCode || ''),
              sanitizeSpreadsheetCell(leg?.originCity || ''),
              sanitizeSpreadsheetCell(leg?.terminalOrStation || ''),
              sanitizeSpreadsheetCell(formatSafeExportDt(tsRaw)),
              sanitizeSpreadsheetCell(vehicleDesc),
              sanitizeSpreadsheetCell(driverDesc),
              sanitizeSpreadsheetCell(linkedBatch?.pickupGate || ''),
              sanitizeSpreadsheetCell(dispatchLabel),
            ],
          });
        }
      } else if (hhBatches.length > 0) {
        for (const b of hhBatches) {
          coveredBatchIds.add(String(b._id));
          const bDir = b.direction === 'departure' ? 'Departure' : 'Arrival';
          const tsMs = b.windowStart && !Number.isNaN(new Date(b.windowStart).getTime()) ? new Date(b.windowStart).getTime() : Number.MAX_SAFE_INTEGER - 1;
          const dispatchLabel = TRAVEL_BATCH_STATUS_LABELS[normalizeTravelBatchStatus(b.status)] || b.status;
          scheduleEntries.push({
            sortMs: tsMs,
            cells: [
              bDir,
              'Assigned to Vehicle',
              sanitizeSpreadsheetCell(hh.householdName || ''),
              sanitizeSpreadsheetCell(primaryGuestName),
              sanitizeSpreadsheetCell(hh.side || ''),
              String(familyPax),
              sanitizeSpreadsheetCell(hh.primaryPhoneE164 || ''),
              sanitizeSpreadsheetCell(b.mode || ''),
              sanitizeSpreadsheetCell(b.carrierCode || ''),
              '',
              '',
              sanitizeSpreadsheetCell(formatSafeExportDt(b.windowStart)),
              sanitizeSpreadsheetCell([b.vehicleLabel || b.batchLabel, b.vehiclePlate].filter(Boolean).join(' · ')),
              sanitizeSpreadsheetCell([b.driverName, b.driverPhoneE164].filter(Boolean).join(' · ')),
              sanitizeSpreadsheetCell(b.pickupGate || ''),
              sanitizeSpreadsheetCell(dispatchLabel),
            ],
          });
        }
      } else if (np === 'yes') {
        scheduleEntries.push({
          sortMs: Number.MAX_SAFE_INTEGER,
          cells: [
            input.direction === 'departure' ? 'Departure' : 'Arrival',
            'Flight Details Pending',
            sanitizeSpreadsheetCell(hh.householdName || ''),
            sanitizeSpreadsheetCell(primaryGuestName),
            sanitizeSpreadsheetCell(hh.side || ''),
            String(familyPax),
            sanitizeSpreadsheetCell(hh.primaryPhoneE164 || ''),
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
          ],
        });
      }
    }

    for (const b of batches as any[]) {
      if (coveredBatchIds.has(String(b._id))) continue;
      const bDir = b.direction === 'departure' ? 'Departure' : 'Arrival';
      const tsMs = b.windowStart && !Number.isNaN(new Date(b.windowStart).getTime()) ? new Date(b.windowStart).getTime() : Number.MAX_SAFE_INTEGER - 1;
      const dispatchLabel = TRAVEL_BATCH_STATUS_LABELS[normalizeTravelBatchStatus(b.status)] || b.status;
      const stopSummary = (b.memberStops || [])
        .map((s: any) => s.householdName || s.memberName)
        .filter(Boolean)
        .join('; ');
      scheduleEntries.push({
        sortMs: tsMs,
        cells: [
          bDir,
          stopSummary ? 'Assigned to Vehicle' : 'Standby Vehicle',
          sanitizeSpreadsheetCell(stopSummary || 'Unassigned Vehicle'),
          '',
          '',
          String((b.memberStops || []).reduce((acc: number, s: any) => acc + (Number(s?.paxCount) || 1), 0)),
          '',
          sanitizeSpreadsheetCell(b.mode || ''),
          sanitizeSpreadsheetCell(b.carrierCode || ''),
          '',
          '',
          sanitizeSpreadsheetCell(formatSafeExportDt(b.windowStart)),
          sanitizeSpreadsheetCell([b.vehicleLabel || b.batchLabel, b.vehiclePlate].filter(Boolean).join(' · ')),
          sanitizeSpreadsheetCell([b.driverName, b.driverPhoneE164].filter(Boolean).join(' · ')),
          sanitizeSpreadsheetCell(b.pickupGate || ''),
          sanitizeSpreadsheetCell(dispatchLabel),
        ],
      });
    }

    scheduleEntries.sort((a, b) => a.sortMs - b.sortMs);
    rows = scheduleEntries.map((entry) => entry.cells);
  }

  const baseFileName =
    input.exportType === 'pickup'
      ? `${safeSlugPrefix ? `${safeSlugPrefix}-` : 'wedding-'}pickup-travel-schedule`
      : `${safeSlugPrefix ? `${safeSlugPrefix}-` : 'wedding-'}${input.exportType}-export`;

  if (input.format === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    const sheetTitle =
      input.exportType === 'pickup' ? 'Pickup & Travel Schedule' : input.exportType.toUpperCase();
    const ws = wb.addWorksheet(sheetTitle);
    ws.addRow(columns);
    rows.forEach((row) => {
      const added = ws.addRow(row);
      added.eachCell((cell) => {
        cell.numFmt = '@'; // Force text format so Excel never mangles E.164 phone numbers into scientific notation
      });
    });
    const arrayBuf = await wb.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(arrayBuf),
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileName: `${baseFileName}.xlsx`,
    };
  }

  const csvBody = stringifyCsvSync([columns, ...rows]);
  // Prepend UTF-8 BOM (\uFEFF) so Microsoft Excel renders Hindi/Gujarati/Tamil scripts cleanly
  const bomBuffer = Buffer.concat([Buffer.from('\uFEFF', 'utf8'), Buffer.from(csvBody, 'utf8')]);
  return {
    buffer: bomBuffer,
    mimeType: 'text/csv; charset=utf-8',
    fileName: `${baseFileName}.csv`,
  };
}
