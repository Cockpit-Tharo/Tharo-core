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
import { normalizeToE164 } from '../utils/phoneUtils';
import { generateUrlToken } from '../utils/cryptoUtils';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { assertWithinGuestQuota } from './entitlementService';
import { resolveEffectiveRsvpConfigForWedding } from '../data/rsvpSuggestionRegistry';
import { syncHouseholdPrepReminders } from './messagingOrchestrator';

export interface GuestImportRow {
  householdName: string;
  salutation?: string;
  memberName: string;
  phone: string;
  email?: string;
  side?: 'bride' | 'groom' | 'both' | 'vip';
  vipTier?: 'standard' | 'vip' | 'vvip';
  invitedCeremonies?: string; // comma-separated titles or 'ALL'
  dietary?: string;
  ageGroup?: 'adult' | 'child' | 'elder';
  preferredLocale?: string;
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

export const MAX_WHATSAPP_RECIPIENTS_PER_HOUSEHOLD = 8;

/**
 * Generates an Export-First Households & Members spreadsheet template (.xlsx or .csv)
 * with optional Family / Head Name (blank = individual guest), Sub-Tags, and WhatsApp recipient selection.
 */
export async function generateHouseholdSampleTemplate(format: 'xlsx' | 'csv' = 'xlsx'): Promise<{
  buffer: Buffer;
  contentType: string;
  fileName: string;
}> {
  const headers = [
    'Family / Head Name (Optional)',
    'Member Name',
    'Mobile Number',
    'Send WhatsApp (Yes/No)',
    'Side',
    'Sub-Tag',
    'VIP Tier',
    'Origin',
    'Age',
    'Age Group',
    'Dietary',
  ];

  const sampleRows = [
    [
      'Vikrant Lalani & Family',
      'Vikrant Lalani',
      '+919820111001',
      'Yes',
      'groom',
      'Papa Side',
      'vvip',
      'outstation',
      54,
      'adult',
      'Vegetarian',
    ],
    [
      'Vikrant Lalani & Family',
      'Sunita Lalani',
      '+919820111002',
      'Yes',
      'groom',
      'Papa Side',
      'vvip',
      'outstation',
      51,
      'adult',
      'Jain',
    ],
    [
      'Vikrant Lalani & Family',
      'Dadi Ji Lalani',
      '',
      'No',
      'groom',
      'Papa Side',
      'vvip',
      'outstation',
      78,
      'elder',
      'Jain',
    ],
    [
      'Manoj Lalani & Family',
      'Manoj Lalani',
      '+919820111010',
      'Yes',
      'groom',
      'Mama Side',
      'vip',
      'outstation',
      58,
      'adult',
      'Vegetarian',
    ],
    [
      '',
      'Aarav Mehta',
      '+919820111020',
      'Yes',
      'bride',
      'College Friends',
      'standard',
      'local',
      27,
      'adult',
      'Vegetarian',
    ],
  ];

  if (format === 'csv') {
    const csv = stringifyCsvSync([headers, ...sampleRows]);
    return {
      buffer: Buffer.from('\uFEFF' + csv, 'utf8'),
      contentType: 'text/csv; charset=utf-8',
      fileName: 'wedding-households-sample-template.csv',
    };
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Households & Guests');
  ws.addRow(headers);
  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true };
  for (const row of sampleRows) {
    ws.addRow(row);
  }
  ws.columns.forEach((col, i) => {
    col.width = i === 0 ? 28 : i === 1 ? 22 : i === 2 ? 18 : 16;
  });
  const arrayBuf = await wb.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arrayBuf as ArrayBuffer),
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    fileName: 'wedding-households-sample-template.xlsx',
  };
}

/**
 * Syncs WhatsApp-enabled household members (and solo guests) into the agency WeddingContact phonebook.
 * Guards:
 *  - Skips members with blank phoneE164.
 *  - Never overwrites an existing contact's familyTag belonging to a different wedding.
 *  - Respects MAX_WHATSAPP_RECIPIENTS_PER_HOUSEHOLD (8 phones per household).
 */
export async function syncHouseholdRecipientsToContacts(input: {
  agencyId: string;
  weddingId: string;
  isDemo?: boolean;
  household: Pick<
    IHousehold,
    | 'householdName'
    | 'salutation'
    | 'primaryPhoneE164'
    | 'side'
    | 'guestOrigin'
    | 'customTags'
    | 'isIndividualGuest'
    | 'notifyAllMemberPhones'
    | 'members'
  >;
}): Promise<{ synced: number }> {
  const WeddingContact = getWeddingContactModel();
  const agencyObjId = new Types.ObjectId(input.agencyId);
  const weddingObjId = new Types.ObjectId(input.weddingId);
  const hh = input.household;

  const candidates: Array<{ fullName: string; phoneE164: string; email?: string }> = [];
  const seenPhones = new Set<string>();
  const members = Array.isArray(hh.members) ? hh.members : [];
  const notifyAll = Boolean(hh.notifyAllMemberPhones);

  for (let i = 0; i < members.length; i++) {
    const m = members[i] as any;
    const rawPhone = String(m.phoneE164 || (m.isPrimary || i === 0 ? hh.primaryPhoneE164 || '' : '')).trim();
    if (!rawPhone) continue; // Guard: skip blank phoneE164
    const normalized = normalizeToE164(rawPhone, 'IN');
    if (!normalized) continue;
    const isSelected =
      Boolean(hh.isIndividualGuest) ||
      notifyAll ||
      m.whatsappRecipient === true ||
      (m.whatsappRecipient === undefined && (m.isPrimary || i === 0));
    if (!isSelected) continue;
    if (seenPhones.has(normalized)) continue;
    if (seenPhones.size >= MAX_WHATSAPP_RECIPIENTS_PER_HOUSEHOLD) break;
    seenPhones.add(normalized);
    candidates.push({
      fullName: String(m.fullName || hh.householdName || 'Guest').trim(),
      phoneE164: normalized,
      email: m.email ? String(m.email).trim().toLowerCase() : undefined,
    });
  }

  if (candidates.length === 0 && hh.primaryPhoneE164) {
    const normalized = normalizeToE164(hh.primaryPhoneE164, 'IN');
    if (normalized) {
      candidates.push({
        fullName: String(hh.householdName || 'Guest').trim(),
        phoneE164: normalized,
      });
    }
  }

  const subTagsText = Array.isArray(hh.customTags) && hh.customTags.length > 0 ? hh.customTags.join(', ') : '';
  const desiredFamilyTag = hh.isIndividualGuest
    ? subTagsText || undefined
    : String(hh.householdName || '').trim().slice(0, 80) || undefined;

  let synced = 0;
  for (const c of candidates) {
    if (!c.phoneE164) continue;
    const existing = await WeddingContact.findOne({
      agencyId: agencyObjId,
      phoneE164: c.phoneE164,
      fullName: c.fullName,
    });

    if (existing) {
      const existingWeddingIds = (existing.linkedWeddingIds || []).map(String);
      const belongsToAnotherWedding = existingWeddingIds.some((wid) => wid !== String(weddingObjId));
      if (!existingWeddingIds.includes(String(weddingObjId))) {
        existing.linkedWeddingIds.push(weddingObjId);
      }
      // Guard: never overwrite an existing contact's familyTag from another wedding
      if (desiredFamilyTag && (!existing.familyTag || !belongsToAnotherWedding)) {
        existing.familyTag = desiredFamilyTag;
      }
      if (subTagsText && (!existing.notes || !belongsToAnotherWedding)) {
        existing.notes = `Sub-Tags: ${subTagsText}`.slice(0, 400);
      }
      await existing.save();
      synced += 1;
    } else {
      await WeddingContact.create({
        agencyId: agencyObjId,
        fullName: c.fullName,
        salutation: hh.salutation || 'Dear',
        phoneE164: c.phoneE164,
        email: c.email,
        sourceFile: 'Households Sync',
        sourceType: 'manual',
        defaultSide: hh.side || 'bride',
        defaultOrigin: hh.guestOrigin || 'outstation',
        familyTag: desiredFamilyTag,
        notes: subTagsText ? `Sub-Tags: ${subTagsText}`.slice(0, 400) : undefined,
        isDemo: Boolean(input.isDemo),
        linkedWeddingIds: [weddingObjId],
      });
      synced += 1;
    }
  }

  return { synced };
}

/**
 * Parses CSV or XLSX buffer into staging preview rows with strict E.164 cleanup,
 * optional Family / Head Name grouping, Sub-Tags, and WhatsApp recipient selection.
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

  const existingHouseholds = await getHouseholdModel()
    .find({ weddingId: input.weddingId })
    .select('primaryPhoneE164 householdName')
    .lean();
  const existingPhones = new Set(existingHouseholds.map((h) => h.primaryPhoneE164));
  const seenInFile = new Set<string>();

  const parseYesNo = (raw: unknown): boolean | undefined => {
    const val = String(raw ?? '').trim().toLowerCase();
    if (!val) return undefined;
    if (['yes', 'y', 'true', '1', 'send', 'whatsapp'].includes(val)) return true;
    if (['no', 'n', 'false', '0', 'skip'].includes(val)) return false;
    return undefined;
  };

  // Pre-scan named family groups so members without phones inside a named family that has a primary phone remain valid
  const namedFamiliesWithPhone = new Set<string>();
  for (const r of rawRows) {
    const fam = String(
      r['family / head name (optional)'] ||
        r['family / head name'] ||
        r['family name'] ||
        r.householdname ||
        r['household name'] ||
        r.family ||
        ''
    ).trim();
    const rawPh = String(r['mobile number'] || r.phone || r.mobile || r['phone number'] || r.whatsapp || '').trim();
    if (fam && normalizeToE164(rawPh, 'IN')) {
      namedFamiliesWithPhone.add(fam.toLowerCase());
    }
  }

  const staged = rawRows.map((r, idx) => {
    const rawPhone = String(
      r['mobile number'] || r.phone || r.mobile || r['phone number'] || r.whatsapp || ''
    ).trim();
    const phoneE164 = rawPhone ? normalizeToE164(rawPhone, 'IN') : null;
    const explicitFamilyName = String(
      r['family / head name (optional)'] ||
        r['family / head name'] ||
        r['family name'] ||
        r.householdname ||
        r['household name'] ||
        r.family ||
        ''
    ).trim();
    const memberName = String(
      r['member name'] || r.membername || r['contact name'] || r.name || explicitFamilyName || `Guest ${idx + 1}`
    ).trim();
    const isIndividualGuest = !explicitFamilyName;
    const householdName = explicitFamilyName || memberName;

    const errors: string[] = [];
    if (rawPhone && !phoneE164) {
      errors.push('Invalid phone number');
    } else if (!rawPhone) {
      if (isIndividualGuest || !namedFamiliesWithPhone.has(explicitFamilyName.toLowerCase())) {
        errors.push('Mobile number required (at least one per family)');
      }
    }

    const sendWaParsed = parseYesNo(
      r['send whatsapp (yes/no)'] ?? r['send whatsapp'] ?? r.whatsapprecipient ?? r['add to contacts']
    );
    const whatsappRecipient = phoneE164 ? (sendWaParsed !== undefined ? sendWaParsed : true) : false;

    const rawSubTags = String(r['sub-tag'] || r.subtag || r['sub tags'] || r.tags || r['family tag'] || '').trim();
    const customTags = rawSubTags
      ? rawSubTags
          .split(/[,;|]/)
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];

    const rawAge = Number(r.age);
    const age = Number.isFinite(rawAge) && rawAge >= 0 && rawAge <= 120 ? Math.round(rawAge) : undefined;

    const duplicateInDb = Boolean(phoneE164 && existingPhones.has(phoneE164));
    const duplicateInFile = Boolean(phoneE164 && seenInFile.has(phoneE164));
    if (phoneE164) seenInFile.add(phoneE164);

    return {
      rowIndex: idx + 1,
      householdName,
      isIndividualGuest,
      salutation: String(r.salutation || (isIndividualGuest ? 'Dear' : 'Shri & Smt.')).trim(),
      memberName,
      phoneRaw: rawPhone,
      phoneE164,
      whatsappRecipient,
      customTags,
      age,
      relationLabel: r.relation ? String(r.relation).trim().slice(0, 48) : undefined,
      email: r.email ? String(r.email).trim().toLowerCase() : undefined,
      side: (['bride', 'groom', 'both', 'vip'].includes(String(r.side || '').toLowerCase())
        ? String(r.side).toLowerCase()
        : 'bride') as 'bride' | 'groom' | 'both' | 'vip',
      guestOrigin: (['local', 'outstation', 'nri'].includes(String(r.guestorigin || r.origin || '').toLowerCase())
        ? String(r.guestorigin || r.origin).toLowerCase()
        : 'outstation') as 'local' | 'outstation' | 'nri',
      vipTier: (['standard', 'vip', 'vvip'].includes(
        String(r.viptier || r['vip tier'] || r.tier || r.vip || '').toLowerCase()
      )
        ? String(r.viptier || r['vip tier'] || r.tier || r.vip).toLowerCase()
        : 'standard') as 'standard' | 'vip' | 'vvip',
      invitedCeremonies: String(r.invitedceremonies || r.ceremonies || 'ALL'),
      inviteTier: String(r.invitetier || r['invite tier'] || '').trim() || undefined,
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
          : isIndividualGuest
          ? 1
          : undefined,
      dietaryTags: String(r.dietary || r['dietary tags'] || 'Vegetarian')
        .split(/[,;|]/)
        .map((t) => t.trim())
        .filter(Boolean),
      ageGroup: (['adult', 'child', 'elder'].includes(
        String(r.agegroup || r['age group'] || '').toLowerCase()
      )
        ? String(r.agegroup || r['age group']).toLowerCase()
        : age !== undefined && age < 13
        ? 'child'
        : age !== undefined && age >= 60
        ? 'elder'
        : 'adult') as 'adult' | 'child' | 'elder',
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
    phoneE164?: string | null;
    whatsappRecipient?: boolean;
    customTags?: string[];
    age?: number;
    relationLabel?: string;
    email?: string;
    side?: 'bride' | 'groom' | 'both' | 'vip';
    guestOrigin?: 'local' | 'outstation' | 'nri';
    vipTier?: 'standard' | 'vip' | 'vvip';
    invitedCeremonies?: string;
    inviteTier?: string;
    inviteTierId?: string;
    inviteScope?: HouseholdInviteScope;
    seatCap?: number;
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
      .select('inviteTiers rsvpConfig tonePackKey isDemo')
      .lean(),
  ]);
  const tiers = wedding?.inviteTiers || [];

  const currentMemberAgg = await Household.aggregate([
    { $match: { weddingId: new Types.ObjectId(input.weddingId) } },
    { $project: { memberCount: { $size: '$members' } } },
    { $group: { _id: null, total: { $sum: '$memberCount' } } },
  ]);
  const existingGuests = currentMemberAgg[0]?.total || 0;
  await assertWithinGuestQuota(input.agencyId, input.weddingId, existingGuests + input.rows.length);

  // Group named families strictly by Family / Head Name (so "Vikrant Lalani & Family" vs "Manoj Lalani & Family"
  // stay distinct even with different member phones); individual guests (blank family name) group by phone/index.
  const grouped = new Map<string, typeof input.rows>();
  input.rows.forEach((r, idx) => {
    const cleanFamily = String(r.householdName || '').trim();
    const key = r.isIndividualGuest
      ? `solo::${r.phoneE164 || idx}::${r.memberName.toLowerCase()}`
      : `family::${cleanFamily.toLowerCase()}`;
    const list = grouped.get(key) || [];
    list.push(r);
    grouped.set(key, list);
  });

  let createdHouseholds = 0;
  let createdMembers = 0;
  let syncedContacts = 0;

  for (const [, membersRows] of grouped.entries()) {
    const firstWithPhone = membersRows.find((r) => Boolean(r.phoneE164)) || membersRows[0];
    const primaryPhoneE164 = String(firstWithPhone.phoneE164 || '').trim();
    if (!primaryPhoneE164) continue;
    const first = membersRows[0];
    const isIndividual = Boolean(first.isIndividualGuest) && membersRows.length === 1;
    const tokenBase = first.householdName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 10) || 'guest';
    const accessToken = `${tokenBase}-${generateUrlToken(8).toLowerCase()}`;

    const matchedTier =
      (first.inviteTierId && tiers.find((t: any) => t.tierId === first.inviteTierId)) ||
      (first.inviteTier &&
        tiers.find(
          (t: any) =>
            t.tierId === first.inviteTier ||
            String(t.label || '').toLowerCase() === String(first.inviteTier).toLowerCase()
        )) ||
      null;

    const resolveCeremonyIds = (spec?: string) => {
      if ((!spec || spec.trim().toUpperCase() === 'ALL') && matchedTier?.ceremonyIds?.length) {
        return matchedTier.ceremonyIds;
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
      first.inviteScope || (isIndividual ? 'individual' : matchedTier?.defaultInviteScope || 'sahparivar');
    const rawCap =
      first.seatCap ??
      matchedTier?.defaultSeatCap ??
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

    const mergedTags = Array.from(
      new Set(
        membersRows
          .flatMap((m) => (Array.isArray(m.customTags) ? m.customTags : []))
          .map((t) => String(t).trim())
          .filter(Boolean)
      )
    ).slice(0, 12);

    let waRecipientCount = 0;
    const primaryIdx = Math.max(
      0,
      membersRows.findIndex((m) => m.phoneE164 === primaryPhoneE164)
    );
    const members = membersRows.map((m, idx) => {
      const invitedCeremonyIds = resolveCeremonyIds(m.invitedCeremonies);
      const isPrimary = idx === primaryIdx;
      const memberPhone = m.phoneE164 ? String(m.phoneE164).trim() : undefined;
      const distinctPhone =
        isPrimary || (memberPhone && memberPhone !== primaryPhoneE164) ? memberPhone : undefined;
      const wantsWa = Boolean(distinctPhone) && (m.whatsappRecipient ?? isPrimary);
      const whatsappRecipient =
        wantsWa && waRecipientCount < MAX_WHATSAPP_RECIPIENTS_PER_HOUSEHOLD;
      if (whatsappRecipient) waRecipientCount += 1;
      return {
        fullName: m.memberName,
        salutation: m.salutation || 'Ji',
        isPrimary,
        ...(distinctPhone ? { phoneE164: distinctPhone } : {}),
        whatsappRecipient,
        ...(m.age !== undefined ? { age: m.age } : {}),
        ...(m.relationLabel ? { relationLabel: m.relationLabel } : {}),
        email: isPrimary || m.email !== first.email ? m.email : undefined,
        ageGroup: m.ageGroup || 'adult',
        invitedCeremonyIds,
        ceremonyRsvps: invitedCeremonyIds.map((cid) => ({ ceremonyId: cid, status: 'pending' as const })),
        dietaryTags: m.dietaryTags || ['Vegetarian'],
        accessibilityTags: m.ageGroup === 'elder' ? ['Lower Floor Assist'] : [],
        travelLegs: [],
      };
    });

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
    let createdDoc: any = null;
    for (let attempt = 0; attempt < 6 && !createdDoc; attempt++) {
      try {
        createdDoc = await Household.create({
          agencyId: input.agencyId,
          weddingId: input.weddingId,
          householdName: first.householdName,
          isIndividualGuest: isIndividual,
          salutation: first.salutation || (isIndividual ? 'Dear' : 'Shri & Smt.'),
          accessToken,
          familyInviteCode: attempt === 0 ? familyInviteCode : generateFamilyInviteCode(first.householdName),
          momentsViewerCode: attempt === 0 ? momentsViewerCode : generateMomentsViewerCode(first.householdName),
          inviteTierId: matchedTier?.tierId,
          inviteScope: effectiveScope,
          invitedSeatCap: effectiveSeatCap,
          maxMembersCap: effectiveSeatCap,
          side: first.side || 'bride',
          guestOrigin: first.guestOrigin || 'outstation',
          needsRoom: first.guestOrigin === 'local' ? 'not_needed' : 'unknown',
          needsPickup: first.guestOrigin === 'local' ? 'not_needed' : 'unknown',
          vipTier: first.vipTier || matchedTier?.vipTier || 'standard',
          primaryPhoneE164,
          primaryEmail: first.email,
          preferredLocale: first.preferredLocale,
          elderlyFlag: membersRows.some((m) => m.ageGroup === 'elder'),
          customTags: mergedTags,
          members,
        });
        createdHouseholds += 1;
        createdMembers += members.length;
        const syncRes = await syncHouseholdRecipientsToContacts({
          agencyId: input.agencyId,
          weddingId: input.weddingId,
          isDemo: Boolean((wedding as any)?.isDemo),
          household: createdDoc,
        });
        syncedContacts += syncRes.synced;
      } catch (err: any) {
        if (err?.code === 11000 && !String(err?.message || '').includes('primaryPhoneE164')) {
          continue;
        }
        throw err;
      }
    }
  }

  return { createdHouseholds, createdMembers, syncedContacts };
}

/**
 * Guest RSVP submission (per-member x per-ceremony OR 1-tap All Invited + optional travel legs)
 * and zero-OTP 1-tap Decline with optional blessing note.
 */
export async function submitGuestRsvp(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  mode: 'attending' | 'maybe' | 'declined';
  expectedVersion?: number;
  declineBlessingNote?: string;
  songRequest?: string;
  sangeetPerformanceOptIn?: boolean;
  sangeetPerformanceNote?: string;
  guestOrigin?: 'local' | 'outstation' | 'nri';
  needsRoom?: 'unknown' | 'yes' | 'own_stay' | 'not_needed';
  needsPickup?: 'unknown' | 'yes' | 'self_arranged' | 'not_needed';
  earlyArrivalRequested?: boolean;
  lateCheckoutRequested?: boolean;
  source?: 'portal' | 'whatsapp_audio' | 'whatsapp_text' | 'manual';
  memberUpdates?: Array<{
    memberId: string;
    allInvitedAttending?: boolean;
    ceremonyRsvps?: Array<{ ceremonyId: string; status: 'attending' | 'maybe' | 'declined' }>;
    attendingCeremonyIds?: string[];
    dietaryTags?: string[];
    accessibilityTags?: string[];
    beverageChoice?: string;
    rsvpAnswers?: Record<string, string | boolean>;
    travelLeg?: {
      direction: 'arrival' | 'departure';
      mode: 'flight' | 'train' | 'road';
      carrierCode?: string;
      arrivalTime?: string | Date;
      departureTime?: string | Date;
      originCity?: string;
      terminalOrStation?: string;
    };
    travelLegs?: Array<{
      direction: 'arrival' | 'departure';
      mode: 'flight' | 'train' | 'road';
      carrierCode?: string;
      arrivalTime?: string | Date;
      departureTime?: string | Date;
      originCity?: string;
      terminalOrStation?: string;
    }>;
  }>;
  applyFirstTravelToAllMembers?: boolean;
}) {
  const Household = getHouseholdModel();
  const household = await Household.findOne({
    _id: input.householdId,
    agencyId: input.agencyId,
    weddingId: input.weddingId,
  });
  if (!household) throw new Error('Household not found.');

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

  if (input.mode === 'declined') {
    household.rsvpStatus = 'declined';
    household.rsvpSource = input.source || 'portal';
    household.declineBlessingNote = input.declineBlessingNote?.trim() || undefined;
    for (const member of household.members) {
      for (const r of member.ceremonyRsvps) {
        r.status = 'declined';
      }
    }
  } else if (input.mode === 'maybe') {
    household.rsvpStatus = 'maybe';
    household.rsvpSource = input.source || 'portal';
    for (const member of household.members) {
      if (member.ceremonyRsvps.length > 0) {
        for (const r of member.ceremonyRsvps) {
          r.status = 'maybe';
        }
      } else {
        member.ceremonyRsvps = member.invitedCeremonyIds.map((cid) => ({
          ceremonyId: cid,
          status: 'maybe' as const,
        }));
      }
    }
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
      if (upd?.allInvitedAttending) {
        member.ceremonyRsvps = member.invitedCeremonyIds.map((cid) => ({
          ceremonyId: cid,
          status: 'attending',
        }));
      } else if (upd?.ceremonyRsvps) {
        for (const cr of upd.ceremonyRsvps) {
          const existing = member.ceremonyRsvps.find((x) => String(x.ceremonyId) === cr.ceremonyId);
          if (existing) {
            existing.status = cr.status;
          } else if (member.invitedCeremonyIds.some((id) => String(id) === cr.ceremonyId)) {
            member.ceremonyRsvps.push({
              ceremonyId: new Types.ObjectId(cr.ceremonyId),
              status: cr.status,
            });
          }
        }
      } else if (Array.isArray(upd?.attendingCeremonyIds)) {
        const chosen = new Set(upd.attendingCeremonyIds.map(String));
        member.ceremonyRsvps = member.invitedCeremonyIds.map((cid) => ({
          ceremonyId: cid,
          status: chosen.has(String(cid)) ? 'attending' : 'declined',
        }));
      } else if (!input.memberUpdates || input.memberUpdates.length === 0) {
        member.ceremonyRsvps = member.invitedCeremonyIds.map((cid) => ({
          ceremonyId: cid,
          status: 'attending',
        }));
      }

      if (upd?.dietaryTags) member.dietaryTags = upd.dietaryTags;
      if (upd?.accessibilityTags) member.accessibilityTags = upd.accessibilityTags;
      if (upd?.beverageChoice !== undefined) member.beverageChoice = upd.beverageChoice;
      if (upd?.rsvpAnswers) {
        member.rsvpAnswers = { ...(member.rsvpAnswers || {}), ...upd.rsvpAnswers };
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
        const parsedArrival =
          direction === 'arrival' && leg.arrivalTime ? new Date(leg.arrivalTime) : undefined;
        const parsedDeparture =
          direction === 'departure'
            ? leg.departureTime
              ? new Date(leg.departureTime)
              : leg.arrivalTime
              ? new Date(leg.arrivalTime)
              : undefined
            : leg.departureTime
            ? new Date(leg.departureTime)
            : undefined;
        if (existingLeg) {
          existingLeg.mode = leg.mode || existingLeg.mode || 'flight';
          existingLeg.carrierCode = leg.carrierCode;
          if (direction === 'arrival') {
            existingLeg.arrivalTime = parsedArrival;
          } else {
            existingLeg.departureTime = parsedDeparture;
          }
          existingLeg.originCity = leg.originCity;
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

    if (anyAttending || anyMaybe || anyDeclined) {
      if (anyAttending && (anyDeclined || anyMaybe)) {
        household.rsvpStatus = 'partial';
      } else if (anyAttending) {
        household.rsvpStatus = 'confirmed';
      } else if (anyMaybe) {
        household.rsvpStatus = 'maybe';
      } else {
        household.rsvpStatus = 'declined';
      }
    }
    household.rsvpSource = input.source || 'portal';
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

  await household.save();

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
    const [weddingDoc, ceremonyDocs] = await Promise.all([
      getWeddingModelDef()
        .findOne({ _id: household.weddingId, agencyId: household.agencyId })
        .lean(),
      getCeremonyModel()
        .find({ agencyId: household.agencyId, weddingId: household.weddingId })
        .lean(),
    ]);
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
      cancelledNudges: cancelled.modifiedCount,
    },
    activity: {
      actorRole: input.source && input.source !== 'portal' ? 'planner' : 'guest',
      actorName: household.householdName,
      summary: `${household.householdName} updated RSVP to "${household.rsvpStatus}"`,
      entityType: 'household',
      entityId: String(household._id),
      hostVisible: true,
    },
  });

  return household;
}

/**
 * Computes real-time Ceremony & Catering Headcount Aggregation across the 3-level household graph.
 */
export async function computeWeddingCateringSummary(weddingId: string) {
  const [wedding, ceremonies, households] = await Promise.all([
    getWeddingModelDef().findById(weddingId).select('rsvpConfig tonePackKey').lean(),
    getCeremonyModel().find({ weddingId }).sort({ sortOrder: 1 }).lean(),
    getHouseholdModel().find({ weddingId }).lean(),
  ]);

  const effectiveRsvp = resolveEffectiveRsvpConfigForWedding(wedding || {});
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

  let confirmedHouseholds = 0;
  let declinedHouseholds = 0;
  let pendingHouseholds = 0;
  let totalAttendingPax = 0;
  let chauviharCount = 0;
  const dietaryTotals: Record<string, number> = {};
  const beverageTotals: Record<string, number> = {};
  const ageTotals = { adult: 0, child: 0, elder: 0 };

  const ceremonyMetaById = new Map<string, any>();
  const perCeremonyMap = new Map<
    string,
    {
      ceremonyId: string;
      title: string;
      phaseKey: string;
      isPrivate: boolean;
      attendingCount: number;
      pendingCount: number;
      declinedCount: number;
      chauviharCount: number;
      dietarySplit: Record<string, number>;
      beverageSplit: Record<string, number>;
    }
  >();

  for (const c of ceremonies) {
    ceremonyMetaById.set(String(c._id), c);
    perCeremonyMap.set(String(c._id), {
      ceremonyId: String(c._id),
      title: c.title,
      phaseKey: c.phaseKey,
      isPrivate: c.isPrivate,
      attendingCount: 0,
      pendingCount: 0,
      declinedCount: 0,
      chauviharCount: 0,
      dietarySplit: {},
      beverageSplit: {},
    });
  }

  for (const hh of households) {
    if (hh.rsvpStatus === 'confirmed' || hh.rsvpStatus === 'partial') confirmedHouseholds += 1;
    else if (hh.rsvpStatus === 'declined') declinedHouseholds += 1;
    else pendingHouseholds += 1;

    for (const m of hh.members || []) {
      let memberAttendingAny = false;
      const defaultFallbackTag =
        effectiveRsvp.dietaryOptions.find((d) => d.enabled)?.label || 'Vegetarian';
      const rawTags = m.dietaryTags && m.dietaryTags.length > 0 ? m.dietaryTags : [defaultFallbackTag];

      for (const r of m.ceremonyRsvps || []) {
        const entry = perCeremonyMap.get(String(r.ceremonyId));
        const ceremonyObj = ceremonyMetaById.get(String(r.ceremonyId));
        if (!entry) continue;
        if (r.status === 'attending') {
          entry.attendingCount += 1;
          memberAttendingAny = true;

          const effectiveCeremonyTags = ceremonyObj?.rsvpOverrides?.pureVegOnly
            ? rawTags.map((t: string) =>
                nonVegKeys.has(t.toLowerCase()) || t.toLowerCase().includes('non-veg')
                  ? defaultFallbackTag
                  : t
              )
            : rawTags;

          for (const tag of effectiveCeremonyTags) {
            entry.dietarySplit[tag] = (entry.dietarySplit[tag] || 0) + 1;
            if (chauviharKeys.has(tag.toLowerCase()) || tag.toLowerCase().includes('chauvihar')) {
              entry.chauviharCount += 1;
            }
          }
          if (
            effectiveRsvp.beverageConfig.enabled &&
            !ceremonyObj?.rsvpOverrides?.barDisabled &&
            m.beverageChoice
          ) {
            entry.beverageSplit[m.beverageChoice] = (entry.beverageSplit[m.beverageChoice] || 0) + 1;
          }
        } else if (r.status === 'declined') {
          entry.declinedCount += 1;
        } else {
          entry.pendingCount += 1;
        }
      }

      if (memberAttendingAny) {
        totalAttendingPax += 1;
        const ag = (m.ageGroup || 'adult') as 'adult' | 'child' | 'elder';
        ageTotals[ag] = (ageTotals[ag] || 0) + 1;

        for (const tag of rawTags) {
          dietaryTotals[tag] = (dietaryTotals[tag] || 0) + 1;
          if (chauviharKeys.has(tag.toLowerCase()) || tag.toLowerCase().includes('chauvihar')) {
            chauviharCount += 1;
          }
        }
        if (effectiveRsvp.beverageConfig.enabled && m.beverageChoice) {
          beverageTotals[m.beverageChoice] = (beverageTotals[m.beverageChoice] || 0) + 1;
        }
      }
    }
  }

  return {
    householdsTotal: households.length,
    confirmedHouseholds,
    declinedHouseholds,
    pendingHouseholds,
    totalAttendingPax,
    totalConfirmedPax: totalAttendingPax,
    dietaryTotals,
    chauviharCount,
    beverageTotals,
    ageTotals,
    perCeremony: Array.from(perCeremonyMap.values()),
  };
}

export type WeddingExportType = 'caterer' | 'hotel' | 'pickup' | 'hamper';

/**
 * Generates Indian-Excel-safe UTF-8 BOM CSV or native XLSX exports with text-formatted phones
 * and CSV formula-injection protection.
 */
export async function generateSafeOperationalExport(input: {
  weddingId: string;
  exportType: WeddingExportType;
  format: 'csv' | 'xlsx';
}): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
  let columns: string[] = [];
  let rows: string[][] = [];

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
      'Attending Pax',
      'Pending Pax',
      'Declined Pax',
      ...dynamicTagKeys.map((k) => sanitizeSpreadsheetCell(k)),
      ...(summary.chauviharCount > 0 ? ['Chauvihar Early Meals'] : []),
      ...dynamicBeverageKeys.map((b) => sanitizeSpreadsheetCell(`Drink: ${b}`)),
      'Dietary Split Summary',
    ];
    rows = summary.perCeremony.map((c) => [
      sanitizeSpreadsheetCell(c.title),
      sanitizeSpreadsheetCell(c.phaseKey),
      c.isPrivate ? 'Yes' : 'No',
      String(c.attendingCount),
      String(c.pendingCount),
      String(c.declinedCount),
      ...dynamicTagKeys.map((k) => String(c.dietarySplit[k] || 0)),
      ...(summary.chauviharCount > 0 ? [String(c.chauviharCount || 0)] : []),
      ...dynamicBeverageKeys.map((b) => String((c.beverageSplit || {})[b] || 0)),
      sanitizeSpreadsheetCell(
        Object.entries(c.dietarySplit)
          .map(([k, v]) => `${k}: ${v}`)
          .join(', ')
      ),
    ]);
  } else if (input.exportType === 'hotel' || input.exportType === 'hamper') {
    const [rooms, households] = await Promise.all([
      getRoomModel().find({ weddingId: input.weddingId }).sort({ hotelName: 1, floor: 1, roomNumber: 1 }).lean(),
      getHouseholdModel().find({ weddingId: input.weddingId }).lean(),
    ]);
    const hhMap = new Map(households.map((h) => [String(h._id), h]));
    if (input.exportType === 'hotel') {
      columns = ['Hotel', 'Wing', 'Floor', 'Room #', 'Type', 'Visibility', 'Household', 'Primary Phone (Text)', 'Pax', 'Check-In IDs Uploaded', 'Host Note'];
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
          sanitizeSpreadsheetCell(r.hostPreferenceNote || ''),
        ];
      });
    } else {
      columns = ['Room #', 'Wing', 'Household', 'VIP Tier', 'Dietary / Accessibility', 'Hamper Placed', 'Primary Phone'];
      rows = rooms
        .filter((r) => Boolean(r.assignedHouseholdId))
        .map((r) => {
          const hh = hhMap.get(String(r.assignedHouseholdId));
          const dietary = Array.from(new Set((hh?.members || []).flatMap((m) => m.dietaryTags || []))).join(', ');
          return [
            sanitizeSpreadsheetCell(r.roomNumber),
            sanitizeSpreadsheetCell(r.wing),
            sanitizeSpreadsheetCell(hh?.householdName || ''),
            sanitizeSpreadsheetCell(hh?.vipTier || 'standard'),
            sanitizeSpreadsheetCell(dietary),
            r.hamperPlaced ? 'Yes' : 'No',
            sanitizeSpreadsheetCell(hh?.primaryPhoneE164 || ''),
          ];
        });
    }
  } else {
    const batches = await getTravelBatchModel()
      .find({ weddingId: input.weddingId })
      .sort({ windowStart: 1 })
      .lean();
    columns = ['Batch', 'Carrier', 'Window Start', 'Vehicle', 'Plate', 'Driver', 'Driver Phone', 'Gate', 'Status', 'Passengers'];
    rows = batches.map((b) => [
      sanitizeSpreadsheetCell(b.batchLabel),
      sanitizeSpreadsheetCell(b.carrierCode || b.mode),
      new Date(b.windowStart).toISOString(),
      sanitizeSpreadsheetCell(b.vehicleLabel),
      sanitizeSpreadsheetCell(b.vehiclePlate || ''),
      sanitizeSpreadsheetCell(b.driverName),
      sanitizeSpreadsheetCell(b.driverPhoneE164),
      sanitizeSpreadsheetCell(b.pickupGate || ''),
      sanitizeSpreadsheetCell(b.status),
      sanitizeSpreadsheetCell(b.memberStops.map((s) => `${s.memberName} (${s.householdName})`).join('; ')),
    ]);
  }

  if (input.format === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(input.exportType.toUpperCase());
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
      fileName: `wedding-${input.exportType}-export.xlsx`,
    };
  }

  const csvBody = stringifyCsvSync([columns, ...rows]);
  // Prepend UTF-8 BOM (\uFEFF) so Microsoft Excel renders Hindi/Gujarati/Tamil scripts cleanly
  const bomBuffer = Buffer.concat([Buffer.from('\uFEFF', 'utf8'), Buffer.from(csvBody, 'utf8')]);
  return {
    buffer: bomBuffer,
    mimeType: 'text/csv; charset=utf-8',
    fileName: `wedding-${input.exportType}-export.csv`,
  };
}
