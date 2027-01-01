import { Types } from 'mongoose';
import ExcelJS from 'exceljs';
import { parse as parseCsvSync } from 'csv-parse/sync';
import getWeddingContactModel, {
  WeddingContactOrigin,
  WeddingContactSide,
  WeddingContactSourceType,
} from '../models/WeddingContact';
import getHouseholdModel, {
  generateFamilyInviteCode,
  generateMomentsViewerCode,
  HouseholdInviteScope,
} from '../models/Household';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import { normalizeToE164 } from '../utils/phoneUtils';
import { generateUrlToken } from '../utils/cryptoUtils';
import { assertWithinGuestQuota } from './entitlementService';
import { findWeddingFunctionGroupById, normalizeGuestOriginInput } from '../utils/functionGroups';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';

export interface ParsedContactRow {
  rowIndex: number;
  fullName: string;
  salutation: string;
  phoneRaw: string;
  phoneE164: string | null;
  email?: string;
  defaultSide: WeddingContactSide;
  defaultOrigin: WeddingContactOrigin;
  familyTag?: string;
  notes?: string;
  valid: boolean;
  errors: string[];
  duplicateInContacts: boolean;
  alreadyInWedding: boolean;
  sharedPhoneCount: number;
}

/**
 * Unfolds RFC 6350 / vCard 2.1–4.0 folded lines and parses BEGIN:VCARD blocks
 * from iPhone, Android, and Google Contacts `.vcf` exports.
 */
function parseVcfContent(rawText: string): Array<{
  fullName: string;
  phoneRaw: string;
  email?: string;
  familyTag?: string;
  notes?: string;
}> {
  const unfolded = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n[ \t]/g, '');

  const blocks = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const out: Array<{
    fullName: string;
    phoneRaw: string;
    email?: string;
    familyTag?: string;
    notes?: string;
  }> = [];

  for (const block of blocks) {
    const body = block.split(/END:VCARD/i)[0] || '';
    const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);
    let fn = '';
    let nFallback = '';
    const phones: Array<{ value: string; priority: number }> = [];
    let email = '';
    let org = '';
    let categories = '';
    let note = '';

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;
      const keyPart = line.slice(0, colonIdx).toUpperCase();
      const valPart = line.slice(colonIdx + 1).trim();
      if (!valPart) continue;

      const baseKey = keyPart.split(';')[0].replace(/^ITEM\d+\./, '');
      if (baseKey === 'FN') {
        fn = valPart.replace(/\\,/g, ',').replace(/\\;/g, ';').trim();
      } else if (baseKey === 'N' && !nFallback) {
        const parts = valPart.split(';').map((p) => p.trim()).filter(Boolean);
        // N format: Family;Given;Additional;Prefix;Suffix
        nFallback = [parts[1], parts[0]].filter(Boolean).join(' ').trim();
      } else if (baseKey === 'TEL') {
        const isCell = /CELL|MOBILE|WHATSAPP|PREF/.test(keyPart);
        phones.push({ value: valPart.replace(/^tel:/i, '').trim(), priority: isCell ? 2 : 1 });
      } else if (baseKey === 'EMAIL' && !email) {
        email = valPart.toLowerCase();
      } else if (baseKey === 'CATEGORIES' && !categories) {
        categories = valPart.split(',')[0]?.trim() || '';
      } else if (baseKey === 'ORG' && !org) {
        org = valPart.replace(/;/g, ' ').trim();
      } else if (baseKey === 'NOTE' && !note) {
        note = valPart.replace(/\\n/g, ' ').trim().slice(0, 300);
      }
    }

    phones.sort((a, b) => b.priority - a.priority);
    const fullName = fn || nFallback;
    if (!fullName && phones.length === 0) continue;
    out.push({
      fullName: fullName || phones[0]?.value || 'Unnamed Contact',
      phoneRaw: phones[0]?.value || '',
      email: email || undefined,
      familyTag: categories || org || undefined,
      notes: note || undefined,
    });
  }

  return out;
}

function detectSide(raw?: string): WeddingContactSide {
  const s = String(raw || '').toLowerCase();
  if (s.includes('groom') || s.includes('ladke') || s.includes('var')) return 'groom';
  if (s.includes('both') || s.includes('common')) return 'both';
  return 'bride';
}

function detectOrigin(raw?: string): WeddingContactOrigin {
  const normalized = normalizeGuestOriginInput(raw);
  if (normalized) return normalized;
  const s = String(raw || '').toLowerCase();
  if (s.includes('native') || s.includes('local') || s.includes('city')) return 'local';
  if (s.includes('nri') || s.includes('abroad') || s.includes('intl') || s.includes('overseas')) return 'nri';
  if (s.includes('domestic') || s.includes('outstation')) return 'outstation';
  return 'outstation';
}

/**
 * Stages a `.vcf`, Google Contacts CSV, generic CSV, or `.xlsx` upload into normalized
 * preview rows with Agency Contact deduplication and shared-phone family grouping detection.
 */
export async function stageAgencyContactsImport(input: {
  agencyId: string;
  weddingId?: string;
  fileBuffer: Buffer;
  fileName: string;
  defaultSide?: WeddingContactSide;
  defaultOrigin?: WeddingContactOrigin;
  defaultFamilyTag?: string;
}) {
  const lower = input.fileName.toLowerCase();
  let sourceType: WeddingContactSourceType = 'csv';
  const rawItems: Array<{
    fullName: string;
    salutation?: string;
    phoneRaw: string;
    email?: string;
    sideRaw?: string;
    originRaw?: string;
    familyTag?: string;
    notes?: string;
  }> = [];

  if (lower.endsWith('.vcf') || lower.endsWith('.vcard')) {
    sourceType = 'vcf';
    const text = input.fileBuffer.toString('utf8').replace(/^\uFEFF/, '');
    for (const c of parseVcfContent(text)) {
      rawItems.push(c);
    }
  } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    sourceType = 'xlsx';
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
          const obj: Record<string, string> = {};
          for (let i = 1; i < headers.length; i++) {
            if (headers[i]) obj[headers[i]] = String(vals[i] ?? '').trim();
          }
          if (Object.values(obj).some((v) => v !== '')) {
            const gName = [obj['first name'], obj['middle name'], obj['last name']].filter(Boolean).join(' ').trim();
            rawItems.push({
              fullName: obj.fullname || obj['full name'] || obj.name || obj.membername || obj['member name'] || obj.householdname || gName || '',
              salutation: obj.salutation || obj['name prefix'] || 'Dear',
              phoneRaw: obj['phone 1 - value'] || obj.phone || obj.mobile || obj['phone number'] || obj.whatsapp || '',
              email: obj['e-mail 1 - value'] || obj.email || undefined,
              sideRaw: obj.side || obj['family side'],
              originRaw:
                obj['guest geography'] ||
                obj.guestgeography ||
                obj.geography ||
                obj.origin ||
                obj.guestorigin ||
                obj['guest origin'] ||
                obj['origin tier'] ||
                obj.origintier,
              familyTag: obj.familytag || obj['family tag'] || obj['group membership'] || obj.group || obj.tag,
              notes: obj.notes || obj.note,
            });
          }
        }
      });
    }
  } else {
    const text = input.fileBuffer.toString('utf8').replace(/^\uFEFF/, '');
    const parsedRows: Record<string, string>[] = parseCsvSync(text, {
      columns: (hdrs: string[]) => hdrs.map((h) => h.trim().toLowerCase()),
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    });
    const isGoogleCsv = parsedRows.length > 0 && ('phone 1 - value' in parsedRows[0] || 'group membership' in parsedRows[0]);
    sourceType = isGoogleCsv ? 'google_csv' : 'csv';
    for (const obj of parsedRows) {
      const gName = [obj['first name'], obj['middle name'], obj['last name']].filter(Boolean).join(' ').trim();
      const rawGroup = String(obj['group membership'] || obj.familytag || obj['family tag'] || obj.group || obj.tag || '')
        .replace(/\* myContacts/gi, '')
        .replace(/:::/g, ',')
        .split(',')[0]
        ?.trim();
      const rawPhoneField = String(
        obj['phone 1 - value'] || obj.phone || obj.mobile || obj['phone number'] || obj.whatsapp || ''
      )
        .split(':::')[0]
        .trim();
      rawItems.push({
        fullName:
          obj.fullname ||
          obj['full name'] ||
          obj.name ||
          obj.membername ||
          obj['member name'] ||
          obj.householdname ||
          gName ||
          '',
        salutation: obj.salutation || obj['name prefix'] || 'Dear',
        phoneRaw: rawPhoneField,
        email: (obj['e-mail 1 - value'] || obj.email || '').split(':::')[0].trim() || undefined,
        sideRaw: obj.side || obj['family side'],
        originRaw:
          obj['guest geography'] ||
          obj.guestgeography ||
          obj.geography ||
          obj.origin ||
          obj.guestorigin ||
          obj['guest origin'] ||
          obj['origin tier'] ||
          obj.origintier,
        familyTag: rawGroup || undefined,
        notes: obj.notes || obj.note || undefined,
      });
    }
  }

  const [existingContacts, existingWeddingHouseholds] = await Promise.all([
    getWeddingContactModel()
      .find({ agencyId: input.agencyId })
      .select('phoneE164 fullName')
      .lean(),
    input.weddingId && Types.ObjectId.isValid(input.weddingId)
      ? getHouseholdModel()
          .find({ agencyId: input.agencyId, weddingId: input.weddingId })
          .select('primaryPhoneE164')
          .lean()
      : Promise.resolve([]),
  ]);

  const existingContactKeys = new Set(
    existingContacts.map((c) => `${c.phoneE164}::${String(c.fullName || '').trim().toLowerCase()}`)
  );
  const weddingPhones = new Set(existingWeddingHouseholds.map((h) => h.primaryPhoneE164));

  // Count how many rows share the same normalized phone in this batch (for family grouping preview)
  const phoneCounts = new Map<string, number>();
  const normalizedList = rawItems.map((r) => ({
    ...r,
    phoneE164: normalizeToE164(r.phoneRaw, 'IN'),
  }));
  for (const item of normalizedList) {
    if (item.phoneE164) {
      phoneCounts.set(item.phoneE164, (phoneCounts.get(item.phoneE164) || 0) + 1);
    }
  }

  const rows: ParsedContactRow[] = normalizedList.map((r, idx) => {
    const fullName = String(r.fullName || '').trim() || `Guest ${idx + 1}`;
    const errors: string[] = [];
    if (!r.phoneE164) errors.push('Invalid mobile number');
    const contactKey = r.phoneE164 ? `${r.phoneE164}::${fullName.toLowerCase()}` : '';
    const duplicateInContacts = Boolean(contactKey && existingContactKeys.has(contactKey));
    const alreadyInWedding = Boolean(r.phoneE164 && weddingPhones.has(r.phoneE164));
    const sharedPhoneCount = r.phoneE164 ? phoneCounts.get(r.phoneE164) || 1 : 0;

    return {
      rowIndex: idx + 1,
      fullName,
      salutation: String(r.salutation || 'Dear').trim() || 'Dear',
      phoneRaw: r.phoneRaw,
      phoneE164: r.phoneE164,
      email: r.email ? String(r.email).trim().toLowerCase() : undefined,
      defaultSide: r.sideRaw ? detectSide(r.sideRaw) : input.defaultSide || 'bride',
      defaultOrigin: r.originRaw ? detectOrigin(r.originRaw) : input.defaultOrigin || 'outstation',
      familyTag: r.familyTag || input.defaultFamilyTag || undefined,
      notes: r.notes || undefined,
      valid: errors.length === 0,
      errors,
      duplicateInContacts,
      alreadyInWedding,
      sharedPhoneCount,
    };
  });

  const uniqueValidPhones = new Set(rows.filter((r) => r.valid && r.phoneE164).map((r) => r.phoneE164!));
  const sharedPhoneGroups = Array.from(phoneCounts.entries()).filter(([, count]) => count > 1).length;

  return {
    sourceType,
    sourceFile: input.fileName,
    totalRows: rows.length,
    validRows: rows.filter((r) => r.valid).length,
    invalidRows: rows.filter((r) => !r.valid).length,
    duplicateInContactsCount: rows.filter((r) => r.duplicateInContacts).length,
    alreadyInWeddingCount: rows.filter((r) => r.alreadyInWedding).length,
    uniqueHouseholdsEstimate: uniqueValidPhones.size,
    sharedPhoneGroups,
    rows,
  };
}

/**
 * Commits parsed contact rows into the Agency-wide `WeddingContact` phonebook cleanly (idempotent upsert).
 */
export async function commitAgencyContactsImport(input: {
  agencyId: string;
  sourceFile?: string;
  sourceType?: WeddingContactSourceType;
  isDemo?: boolean;
  rows: Array<{
    fullName: string;
    salutation?: string;
    phoneE164: string;
    email?: string;
    defaultSide?: WeddingContactSide;
    defaultOrigin?: WeddingContactOrigin;
    familyTag?: string;
    notes?: string;
  }>;
}) {
  const WeddingContact = getWeddingContactModel();
  let created = 0;
  let updated = 0;
  let skipped = 0;

  const normalizedRows = input.rows.map((r) => ({
    raw: r,
    phoneE164: normalizeToE164(r.phoneE164, 'IN'),
    fullName: String(r.fullName || '').trim(),
  }));
  const uniquePhones = Array.from(
    new Set(normalizedRows.map((x) => x.phoneE164).filter((p): p is string => Boolean(p)))
  );
  const existingContacts =
    uniquePhones.length > 0
      ? await WeddingContact.find({ agencyId: input.agencyId, phoneE164: { $in: uniquePhones } })
          .select('_id phoneE164 fullName')
          .lean()
      : [];
  const existingByCaseKey = new Map<string, Types.ObjectId>();
  for (const ec of existingContacts) {
    existingByCaseKey.set(`${ec.phoneE164}::${String(ec.fullName || '').trim().toLowerCase()}`, ec._id as Types.ObjectId);
  }

  for (const item of normalizedRows) {
    const { raw: r, phoneE164, fullName } = item;
    if (!phoneE164 || !fullName) {
      skipped += 1;
      continue;
    }

    const caseKey = `${phoneE164}::${fullName.toLowerCase()}`;
    const existingId = existingByCaseKey.get(caseKey);
    const setPayload: Record<string, any> = {
      salutation: String(r.salutation || 'Dear').trim() || 'Dear',
      ...(r.email ? { email: String(r.email).trim().toLowerCase() } : {}),
      ...(input.sourceFile ? { sourceFile: input.sourceFile } : {}),
      sourceType: input.sourceType || 'manual',
      defaultSide: r.defaultSide || 'bride',
      defaultOrigin: r.defaultOrigin || 'outstation',
      ...(r.familyTag ? { familyTag: String(r.familyTag).trim().slice(0, 80) } : {}),
      ...(r.notes ? { notes: String(r.notes).trim().slice(0, 400) } : {}),
      ...(input.isDemo !== undefined ? { isDemo: Boolean(input.isDemo) } : {}),
    };

    const res = existingId
      ? await WeddingContact.updateOne({ _id: existingId }, { $set: setPayload })
      : await WeddingContact.updateOne(
          { agencyId: input.agencyId, phoneE164, fullName },
          {
            $set: setPayload,
            $setOnInsert: {
              linkedWeddingIds: [],
            },
          },
          { upsert: true }
        );
    if (!existingId && res.upsertedId) {
      existingByCaseKey.set(caseKey, res.upsertedId as Types.ObjectId);
    }
    if (res.upsertedCount > 0) created += 1;
    else if (res.modifiedCount > 0) updated += 1;
    else skipped += 1;
  }

  return { created, updated, skipped };
}

/**
 * Promotes selected Agency `WeddingContact` records into a Wedding's `Household` list.
 * Default shared-phone conflict rule (`groupSharedPhones: true`): contacts sharing the same
 * WhatsApp phone are grouped into ONE Household with multiple named members.
 */
export async function promoteContactsToHouseholds(input: {
  agencyId: string;
  weddingId: string;
  contactIds: string[];
  functionGroupId?: string;
  /** @deprecated Legacy alias accepted alongside functionGroupId. */
  inviteTierId?: string;
  sideOverride?: WeddingContactSide;
  originOverride?: WeddingContactOrigin;
  groupSharedPhones?: boolean;
}) {
  const WeddingContact = getWeddingContactModel();
  const Household = getHouseholdModel();
  const Wedding = getWeddingModelDef();
  const Ceremony = getCeremonyModel();

  const validIds = input.contactIds.filter((id) => Types.ObjectId.isValid(id));
  if (validIds.length === 0) {
    return { createdHouseholds: 0, mergedIntoExisting: 0, createdMembers: 0, skippedDuplicates: 0 };
  }

  const [wedding, ceremonies, contactsRaw] = await Promise.all([
    Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId }).lean(),
    Ceremony.find({ weddingId: input.weddingId, agencyId: input.agencyId }).sort({ sortOrder: 1 }).lean(),
    WeddingContact.find({ agencyId: input.agencyId, _id: { $in: validIds } }).lean(),
  ]);
  if (!wedding) throw new Error('Wedding not found.');
  // Strictly block demo contacts from ever being promoted into a real wedding
  const contacts = wedding.isDemo ? contactsRaw : contactsRaw.filter((c) => !c.isDemo);
  if (contacts.length === 0) {
    return { createdHouseholds: 0, mergedIntoExisting: 0, createdMembers: 0, skippedDuplicates: 0 };
  }

  await assertWithinGuestQuota(input.agencyId, input.weddingId, contacts.length);

  const requestedGroupId = input.functionGroupId || input.inviteTierId;
  const matchedGroup = requestedGroupId
    ? findWeddingFunctionGroupById(wedding, requestedGroupId)
    : undefined;
  const invitedCeremonyIds: Types.ObjectId[] =
    matchedGroup && matchedGroup.ceremonyIds.length > 0
      ? matchedGroup.ceremonyIds.map((cid) => new Types.ObjectId(cid))
      : ceremonies.map((c) => c._id as Types.ObjectId);

  const groupShared = input.groupSharedPhones !== false;
  const groups = new Map<string, typeof contacts>();
  for (const c of contacts) {
    const key = groupShared ? c.phoneE164 : `${c.phoneE164}::${String(c._id)}`;
    const bucket = groups.get(key) || [];
    bucket.push(c);
    groups.set(key, bucket);
  }

  let createdHouseholds = 0;
  let mergedIntoExisting = 0;
  let createdMembers = 0;
  let skippedDuplicates = 0;

  for (const bucket of groups.values()) {
    const first = bucket[0];
    const existingHh = await Household.findOne({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      primaryPhoneE164: first.phoneE164,
    });

    if (existingHh) {
      let addedToExisting = 0;
      for (const c of bucket) {
        const alreadyMember = existingHh.members.some(
          (m) => String(m.fullName || '').trim().toLowerCase() === String(c.fullName || '').trim().toLowerCase()
        );
        if (alreadyMember || existingHh.members.length >= 30) {
          skippedDuplicates += 1;
          continue;
        }
        existingHh.members.push({
          _id: new Types.ObjectId(),
          fullName: c.fullName,
          salutation: c.salutation || 'Ji',
          isPrimary: false,
          email: c.email,
          ageGroup: 'adult',
          joinSource: 'planner_import',
          invitedCeremonyIds,
          ceremonyRsvps: invitedCeremonyIds.map((cid) => ({ ceremonyId: cid, status: 'pending' as const })),
          dietaryTags: ['Veg'],
          accessibilityTags: [],
          travelLegs: [],
        });
        addedToExisting += 1;
      }
      if (addedToExisting > 0) {
        if (existingHh.members.length > existingHh.invitedSeatCap) {
          existingHh.invitedSeatCap = Math.min(30, existingHh.members.length);
          existingHh.maxMembersCap = existingHh.invitedSeatCap;
          if (
            (existingHh.inviteScope === 'individual' && existingHh.invitedSeatCap > 1) ||
            (existingHh.inviteScope === 'couple' && existingHh.invitedSeatCap > 2)
          ) {
            existingHh.inviteScope = 'named_only';
          }
        }
        await existingHh.save();
        mergedIntoExisting += 1;
        createdMembers += addedToExisting;
      }
    } else {
      const origin: WeddingContactOrigin = input.originOverride || first.defaultOrigin || 'outstation';
      const side: WeddingContactSide = input.sideOverride || first.defaultSide || 'bride';
      const effectiveScope: HouseholdInviteScope = matchedGroup?.defaultInviteScope || 'sahparivar';
      const seatCap = Math.max(
        bucket.length,
        Math.min(
          30,
          matchedGroup?.defaultSeatCap ||
            (effectiveScope === 'individual' ? 1 : effectiveScope === 'couple' ? 2 : Math.max(4, bucket.length + 1))
        )
      );
      const householdName =
        bucket.length > 1
          ? `${first.fullName.split(' ').slice(-1)[0] || first.fullName} Family`
          : first.fullName;

      const members = bucket.map((c, idx) => ({
        fullName: c.fullName,
        salutation: c.salutation || 'Ji',
        isPrimary: idx === 0,
        ...(idx === 0 ? { phoneE164: c.phoneE164 } : {}),
        ...(c.email ? { email: c.email } : {}),
        ageGroup: 'adult' as const,
        joinSource: 'planner_import' as const,
        invitedCeremonyIds,
        ceremonyRsvps: invitedCeremonyIds.map((cid) => ({ ceremonyId: cid, status: 'pending' as const })),
        dietaryTags: ['Veg'],
        accessibilityTags: [],
        travelLegs: [],
      }));

      // Atomic retry loop on familyInviteCode / momentsViewerCode collisions (11000)
      let saved = false;
      for (let attempt = 0; attempt < 6 && !saved; attempt++) {
        try {
          await Household.create({
            agencyId: input.agencyId,
            weddingId: input.weddingId,
            householdName,
            salutation: first.salutation || 'Dear',
            accessToken: generateUrlToken(20),
            familyInviteCode: generateFamilyInviteCode(householdName),
            momentsViewerCode: generateMomentsViewerCode(householdName),
            functionGroupId: matchedGroup?.groupId,
            inviteScope: effectiveScope,
            invitedSeatCap: seatCap,
            maxMembersCap: seatCap,
            side,
            guestOrigin: origin,
            needsRoom: origin === 'local' ? 'not_needed' : 'unknown',
            needsPickup: origin === 'local' ? 'not_needed' : 'unknown',
            primaryPhoneE164: first.phoneE164,
            primaryEmail: first.email,
            customTags: first.familyTag ? [first.familyTag] : [],
            members,
          });
          saved = true;
          createdHouseholds += 1;
          createdMembers += members.length;
        } catch (err: any) {
          if (err?.code === 11000 && !String(err?.message || '').includes('primaryPhoneE164')) {
            continue;
          }
          if (err?.code === 11000) {
            skippedDuplicates += bucket.length;
            saved = true;
          } else {
            throw err;
          }
        }
      }
    }

    await WeddingContact.updateMany(
      { _id: { $in: bucket.map((b) => b._id) }, agencyId: input.agencyId },
      { $addToSet: { linkedWeddingIds: new Types.ObjectId(input.weddingId) } }
    );
  }

  if (createdHouseholds > 0 || mergedIntoExisting > 0) {
    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      eventName: 'household.updated',
      audience: 'host',
      data: { action: 'contacts_promoted', createdHouseholds, mergedIntoExisting, createdMembers },
    }).catch(() => null);
  }

  return { createdHouseholds, mergedIntoExisting, createdMembers, skippedDuplicates };
}
