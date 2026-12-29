import { GoogleGenAI, Type } from '@google/genai';
import {
  normalizeToE164,
  resolveCountryIso2,
  getPhoneLast10Digits,
} from '../utils/phoneUtils';
import { generateUrlToken } from '../utils/cryptoUtils';
import { cacheGet, cacheSet } from '../../core/resilience/redisClient';
import { WeddingContactSide } from '../models/WeddingContact';
import { recordWeddingAiUsage } from '../models/WeddingAiUsageLedger';

export interface CleanerContactRowInput {
  rowIndex: number;
  fullName: string;
  salutation?: string;
  phoneRaw: string;
  phoneE164: string | null;
  email?: string;
  defaultSide?: WeddingContactSide;
  defaultOrigin?: 'local' | 'outstation' | 'nri';
  familyTag?: string;
  notes?: string;
  valid?: boolean;
  errors?: string[];
  duplicateInContacts?: boolean;
  alreadyInWedding?: boolean;
  sharedPhoneCount?: number;
}

export type FuzzySuggestionCategory = 'phone_fix' | 'duplicate_merge' | 'family_group';

export interface FuzzyContactSuggestion {
  id: string;
  category: FuzzySuggestionCategory;
  title: string;
  description: string;
  confidence: number;
  rowIndices: number[];
  // phone_fix
  targetRowIndex?: number;
  beforePhone?: string;
  afterPhone?: string;
  // duplicate_merge
  keepRowIndex?: number;
  dropRowIndex?: number;
  keepName?: string;
  dropName?: string;
  // family_group
  suggestedFamilyTag?: string;
  suggestedSide?: WeddingContactSide;
  memberNames?: string[];
}

interface StoredCleanPreviewSession {
  previewSessionId: string;
  agencyId: string;
  weddingId: string;
  actorUserId: string;
  venueCountry?: string;
  expiresAtMs: number;
  suggestions: FuzzyContactSuggestion[];
}

const PREVIEW_TTL_SECONDS = 30 * 60;
const MEMORY_PREVIEWS = new Map<string, StoredCleanPreviewSession>();

function sweepExpiredPreviews(now = Date.now()) {
  if (MEMORY_PREVIEWS.size < 150) return;
  for (const [k, v] of MEMORY_PREVIEWS.entries()) {
    if (v.expiresAtMs <= now) MEMORY_PREVIEWS.delete(k);
  }
}

const HONORIFICS_AND_FILLERS = new Set([
  'shri',
  'shree',
  'smt',
  'shrimati',
  'mr',
  'mrs',
  'ms',
  'miss',
  'dr',
  'prof',
  'dear',
  'ji',
  'family',
  'parivar',
  'parivaar',
  'and',
]);

function normalizeTokenStem(token: string): string {
  const clean = token.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return '';
  if (clean.length > 6 && (clean.endsWith('bhai') || clean.endsWith('bens'))) {
    return clean.slice(0, -4);
  }
  if (clean.length > 5 && (clean.endsWith('ben') || clean.endsWith('bai'))) {
    return clean.slice(0, -3);
  }
  if (clean.length > 4 && clean.endsWith('ji')) {
    return clean.slice(0, -2);
  }
  return clean;
}

function getNormalizedNameTokens(fullName: string): string[] {
  return String(fullName || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !HONORIFICS_AND_FILLERS.has(t))
    .map(normalizeTokenStem)
    .filter(Boolean);
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) dp[j] = prev;
      else dp[j] = Math.min(prev, dp[j], dp[j - 1]) + 1;
      prev = temp;
    }
  }
  return dp[n];
}

function stringSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(a, b) / maxLen;
}

function computePersonNameSimilarity(nameA: string, nameB: string): number {
  const tokA = getNormalizedNameTokens(nameA);
  const tokB = getNormalizedNameTokens(nameB);
  if (tokA.length === 0 || tokB.length === 0) return 0;

  const joinedA = tokA.join(' ');
  const joinedB = tokB.join(' ');
  if (joinedA === joinedB) return 1;

  // Different first-name stems (e.g. Rajesh Sharma vs Sunita Sharma) must stay distinct
  const firstA = tokA[0];
  const firstB = tokB[0];
  const firstSim = stringSimilarity(firstA, firstB);
  if (firstSim < 0.72) {
    return firstSim * 0.65;
  }

  // Last tokens match cleanly + matching/near first name -> likely spelling drift duplicate
  const lastA = tokA[tokA.length - 1];
  const lastB = tokB[tokB.length - 1];
  if (tokA.length > 1 && tokB.length > 1 && stringSimilarity(lastA, lastB) < 0.7) {
    return 0.45;
  }

  return stringSimilarity(joinedA, joinedB);
}

function tryCleanAndNormalizePhone(rawPhone: string, countryCodeRaw?: string): string | null {
  const country = resolveCountryIso2(countryCodeRaw);
  const stripped = String(rawPhone || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/(whatsapp|wa|mob|mobile|ph|phone|cell|tel)[:\s-]*/gi, ' ')
    .trim();
  if (!stripped) return null;

  const direct = normalizeToE164(stripped, country);
  if (direct) return direct;

  // Strip spaces, dashes, leading 00 or leading 0 before 10-digit mobile numbers
  const digits = stripped.replace(/[^\d+]/g, '');
  const digitsOnly = digits.replace(/[^\d]/g, '');
  if (digitsOnly.startsWith('0091') && digitsOnly.length === 14) {
    return normalizeToE164(`+91${digitsOnly.slice(4)}`, country);
  }
  if (digitsOnly.startsWith('0') && digitsOnly.length === 11) {
    return normalizeToE164(digitsOnly.slice(1), country);
  }
  if (digitsOnly.startsWith('910') && digitsOnly.length === 13) {
    return normalizeToE164(`+91${digitsOnly.slice(3)}`, country);
  }
  if (digitsOnly.length === 10 && country === 'IN') {
    return normalizeToE164(digitsOnly, 'IN');
  }
  return null;
}

const KNOWN_CITIES_AND_HINTS = [
  'delhi',
  'new delhi',
  'jaipur',
  'udaipur',
  'mumbai',
  'pune',
  'ahmedabad',
  'surat',
  'bengaluru',
  'bangalore',
  'hyderabad',
  'chennai',
  'kolkata',
  'chandigarh',
  'jodhpur',
  'indore',
  'lucknow',
  'dubai',
  'london',
  'singapore',
  'usa',
];

function extractCityOrLocationHint(row: CleanerContactRowInput): string {
  const hay = `${row.familyTag || ''} ${row.notes || ''}`.toLowerCase();
  for (const city of KNOWN_CITIES_AND_HINTS) {
    if (new RegExp(`\\b${city}\\b`, 'i').test(hay)) {
      return city.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }
  const cleanTag = String(row.familyTag || '').trim();
  if (cleanTag && !/^(general|guest|friends?|contacts?)$/i.test(cleanTag)) {
    return cleanTag;
  }
  return '';
}

function inferSideFromTextHints(row: CleanerContactRowInput): WeddingContactSide | undefined {
  const hay = `${row.familyTag || ''} ${row.notes || ''} ${row.fullName || ''}`.toLowerCase();
  if (/\b(ladke|dulha|groom|var paksh)\b/.test(hay) && row.defaultSide !== 'groom') return 'groom';
  if (/\b(ladki|dulhan|bride|kanya paksh)\b/.test(hay) && row.defaultSide !== 'bride') return 'bride';
  if (/\b(vvip|vip)\b/.test(hay) && row.defaultSide !== 'vip') return 'vip';
  return undefined;
}

async function refineGroupingLabelsWithGeminiIfEnabled(
  suggestions: FuzzyContactSuggestion[]
): Promise<void> {
  if (
    process.env.WEDDING_FORCE_MOCK_AI_CLEANER === 'true' ||
    process.env.WEDDING_FORCE_MOCK_PIPO === 'true'
  ) {
    return;
  }
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return;
  const groups = suggestions.filter((s) => s.category === 'family_group').slice(0, 6);
  if (groups.length === 0) return;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = (process.env.WEDDING_PIPO_MODEL || 'gemini-3.1-flash-lite').trim();
    const res = await ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text:
                'Improve or keep concise Indian wedding household labels (`suggestedFamilyTag` max 40 chars) for these grouped contact suggestions. Respond with strict JSON `{ "labels": [{ "id": string, "label": string }] }`.\n' +
                JSON.stringify(
                  groups.map((g) => ({
                    id: g.id,
                    currentLabel: g.suggestedFamilyTag,
                    members: g.memberNames,
                    reason: g.description,
                  }))
                ),
            },
          ],
        },
      ],
      config: {
        temperature: 0.1,
        maxOutputTokens: 350,
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            labels: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  label: { type: Type.STRING },
                },
                required: ['id', 'label'],
              },
            },
          },
        } as any,
      },
    });
    void recordWeddingAiUsage({
      feature: 'contact_cleaner',
      model,
      usageMetadata: (res as any)?.usageMetadata,
    });
    const parsed = JSON.parse(String(res.text || '{}'));
    const labelMap = new Map<string, string>();
    for (const item of parsed?.labels || []) {
      if (item?.id && item?.label) {
        labelMap.set(String(item.id), String(item.label).trim().slice(0, 50));
      }
    }
    for (const s of suggestions) {
      const next = labelMap.get(s.id);
      if (next) s.suggestedFamilyTag = next;
    }
  } catch {
    // Deterministic labels already populated safely
  }
}

/**
 * Generates an opt-in, strictly non-mutating AI fuzzy cleaning & Indian family grouping preview
 * for staged contact import rows.
 */
export async function previewContactFuzzyCleaning(input: {
  agencyId: string;
  weddingId: string;
  actorUserId: string;
  venueCountry?: string;
  rows: CleanerContactRowInput[];
}) {
  const rows = (Array.isArray(input.rows) ? input.rows : []).map((r, idx) => ({
    ...r,
    rowIndex: Number(r.rowIndex || idx + 1),
    fullName: String(r.fullName || '').trim(),
    phoneRaw: String(r.phoneRaw || '').trim(),
    phoneE164: r.phoneE164 ? String(r.phoneE164).trim() : null,
  }));

  const suggestions: FuzzyContactSuggestion[] = [];
  const effectivePhoneByRowIdx = new Map<number, string>();

  // 1. Phone normalization & country-code recovery
  for (const r of rows) {
    const recovered = tryCleanAndNormalizePhone(r.phoneRaw || r.phoneE164 || '', input.venueCountry);
    if (recovered) {
      effectivePhoneByRowIdx.set(r.rowIndex, recovered);
      const rawCondensed = r.phoneRaw.replace(/\s+/g, '');
      const needsFix = !r.phoneE164 || r.valid === false || rawCondensed !== recovered;
      if (needsFix) {
        suggestions.push({
          id: `sug_phone_${r.rowIndex}`,
          category: 'phone_fix',
          title: `Normalize phone for ${r.fullName || `Row ${r.rowIndex}`}`,
          description: `"${r.phoneRaw || r.phoneE164 || 'missing'}" → ${recovered}`,
          confidence: r.phoneE164 ? 0.99 : 0.94,
          rowIndices: [r.rowIndex],
          targetRowIndex: r.rowIndex,
          beforePhone: r.phoneRaw || r.phoneE164 || '',
          afterPhone: recovered,
        });
      }
    }
  }

  // 2. Fuzzy Indian duplicate detection (without merging distinct family members on shared phones)
  const droppedDuplicateIndices = new Set<number>();
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i];
    if (droppedDuplicateIndices.has(a.rowIndex)) continue;
    const phoneA = effectivePhoneByRowIdx.get(a.rowIndex) || a.phoneE164 || '';
    const last10A = getPhoneLast10Digits(phoneA);

    for (let j = i + 1; j < rows.length; j++) {
      const b = rows[j];
      if (droppedDuplicateIndices.has(b.rowIndex)) continue;
      const phoneB = effectivePhoneByRowIdx.get(b.rowIndex) || b.phoneE164 || '';
      const last10B = getPhoneLast10Digits(phoneB);

      const samePhone = Boolean(last10A && last10B && last10A === last10B);
      const nearPhone =
        Boolean(last10A && last10B && last10A.length === 10 && last10B.length === 10) &&
        levenshtein(last10A, last10B) <= 1;
      const sim = computePersonNameSimilarity(a.fullName, b.fullName);

      if ((samePhone && sim >= 0.78) || (nearPhone && sim >= 0.85)) {
        droppedDuplicateIndices.add(b.rowIndex);
        suggestions.push({
          id: `sug_dup_${a.rowIndex}_${b.rowIndex}`,
          category: 'duplicate_merge',
          title: `Merge possible duplicate: "${b.fullName}"`,
          description: `"${b.fullName}" looks like "${a.fullName}" (${samePhone ? 'same phone' : 'near-identical phone'})`,
          confidence: Number(Math.min(0.99, Math.max(0.82, sim)).toFixed(2)),
          rowIndices: [a.rowIndex, b.rowIndex],
          keepRowIndex: a.rowIndex,
          dropRowIndex: b.rowIndex,
          keepName: a.fullName,
          dropName: b.fullName,
        });
      }
    }
  }

  // 3. Smart Indian family grouping (shared phone OR surname + location/kinship clue)
  const activeRows = rows.filter((r) => !droppedDuplicateIndices.has(r.rowIndex));
  const groupedRowSet = new Set<number>();

  // 3a. Shared phone across distinct family members (e.g., parents sharing one WhatsApp phone)
  const byPhone = new Map<string, CleanerContactRowInput[]>();
  for (const r of activeRows) {
    const p = effectivePhoneByRowIdx.get(r.rowIndex) || r.phoneE164 || '';
    if (!p) continue;
    const list = byPhone.get(p) || [];
    list.push(r);
    byPhone.set(p, list);
  }

  for (const bucket of byPhone.values()) {
    if (bucket.length < 2) continue;
    const commonLast =
      getNormalizedNameTokens(bucket[0].fullName).slice(-1)[0] || '';
    const cityHint = bucket.map(extractCityOrLocationHint).find(Boolean);
    const existingTag = bucket.map((b) => String(b.familyTag || '').trim()).find(Boolean);
    const baseSurname = commonLast
      ? commonLast.replace(/\b\w/g, (c) => c.toUpperCase())
      : bucket[0].fullName.split(/\s+/)[0] || 'Guest';
    const suggestedFamilyTag =
      existingTag ||
      (cityHint ? `${baseSurname} Family — ${cityHint}` : `${baseSurname} Family`);
    const needsGroupApply = bucket.some(
      (b) => String(b.familyTag || '').trim() !== suggestedFamilyTag || Boolean(inferSideFromTextHints(b))
    );
    if (!needsGroupApply) continue;

    for (const b of bucket) groupedRowSet.add(b.rowIndex);
    const sideHint = bucket.map(inferSideFromTextHints).find(Boolean);
    suggestions.push({
      id: `sug_fam_phone_${bucket.map((b) => b.rowIndex).join('_')}`,
      category: 'family_group',
      title: `Group ${bucket.length} family members under "${suggestedFamilyTag}"`,
      description: `Shared WhatsApp number (${effectivePhoneByRowIdx.get(bucket[0].rowIndex) || bucket[0].phoneE164}): ${bucket
        .map((m) => m.fullName)
        .join(', ')}`,
      confidence: 0.92,
      rowIndices: bucket.map((b) => b.rowIndex),
      suggestedFamilyTag,
      ...(sideHint ? { suggestedSide: sideHint } : {}),
      memberNames: bucket.map((m) => m.fullName),
    });
  }

  // 3b. Shared Indian surname + common city/tag cluster (distinct phones in same household/cluster)
  const bySurnameCity = new Map<string, CleanerContactRowInput[]>();
  for (const r of activeRows) {
    if (groupedRowSet.has(r.rowIndex)) continue;
    const tokens = getNormalizedNameTokens(r.fullName);
    if (tokens.length < 2) continue;
    const surname = tokens[tokens.length - 1];
    if (!surname || surname.length < 3) continue;
    const loc = extractCityOrLocationHint(r);
    if (!loc) continue;
    const key = `${surname}::${loc.toLowerCase()}`;
    const list = bySurnameCity.get(key) || [];
    list.push(r);
    bySurnameCity.set(key, list);
  }

  for (const bucket of bySurnameCity.values()) {
    if (bucket.length < 2) continue;
    const tokens0 = getNormalizedNameTokens(bucket[0].fullName);
    const surnameDisplay = (tokens0[tokens0.length - 1] || 'Family').replace(/\b\w/g, (c) =>
      c.toUpperCase()
    );
    const locDisplay = extractCityOrLocationHint(bucket[0]);
    const suggestedFamilyTag =
      bucket[0].familyTag && !KNOWN_CITIES_AND_HINTS.includes(bucket[0].familyTag.toLowerCase())
        ? `${surnameDisplay} Family — ${locDisplay}`
        : `${surnameDisplay} Family — ${locDisplay}`;
    const needsApply = bucket.some(
      (b) => String(b.familyTag || '').trim() !== suggestedFamilyTag || Boolean(inferSideFromTextHints(b))
    );
    if (!needsApply) continue;

    const sideHint = bucket.map(inferSideFromTextHints).find(Boolean);
    suggestions.push({
      id: `sug_fam_loc_${bucket.map((b) => b.rowIndex).join('_')}`,
      category: 'family_group',
      title: `Group "${suggestedFamilyTag}" (${bucket.length} contacts)`,
      description: `Matching surname & location (${locDisplay}): ${bucket
        .map((m) => m.fullName)
        .join(', ')}`,
      confidence: 0.85,
      rowIndices: bucket.map((b) => b.rowIndex),
      suggestedFamilyTag,
      ...(sideHint ? { suggestedSide: sideHint } : {}),
      memberNames: bucket.map((m) => m.fullName),
    });
  }

  await refineGroupingLabelsWithGeminiIfEnabled(suggestions);

  const previewSessionId = `cln_${generateUrlToken(14)}`;
  const stored: StoredCleanPreviewSession = {
    previewSessionId,
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    actorUserId: input.actorUserId,
    venueCountry: input.venueCountry,
    expiresAtMs: Date.now() + PREVIEW_TTL_SECONDS * 1000,
    suggestions,
  };

  sweepExpiredPreviews();
  MEMORY_PREVIEWS.set(previewSessionId, stored);
  await cacheSet(`wed_contact_clean:${previewSessionId}`, stored, PREVIEW_TTL_SECONDS).catch(
    () => false
  );

  return {
    previewSessionId,
    summary: {
      phoneFixesCount: suggestions.filter((s) => s.category === 'phone_fix').length,
      duplicatesCount: suggestions.filter((s) => s.category === 'duplicate_merge').length,
      familyGroupsCount: suggestions.filter((s) => s.category === 'family_group').length,
      totalSuggestions: suggestions.length,
    },
    suggestions,
  };
}

/**
 * Applies ONLY the explicit `selectedSuggestionIds` confirmed by the Planner onto staged rows.
 * Rejects cross-wedding / cross-agency preview sessions cleanly with HTTP 403.
 */
export async function applyContactFuzzyCleaning(input: {
  agencyId: string;
  weddingId: string;
  actorUserId: string;
  previewSessionId: string;
  selectedSuggestionIds: string[];
  rows: CleanerContactRowInput[];
}) {
  const cleanSessionId = String(input.previewSessionId || '').trim();
  if (!cleanSessionId) {
    const err: any = new Error('previewSessionId is required.');
    err.status = 400;
    throw err;
  }

  const redisHit = await cacheGet<StoredCleanPreviewSession>(
    `wed_contact_clean:${cleanSessionId}`
  ).catch(() => null);
  const stored = redisHit || MEMORY_PREVIEWS.get(cleanSessionId) || null;
  if (!stored || stored.expiresAtMs <= Date.now()) {
    const err: any = new Error('Cleaning preview expired or not found. Run preview again.');
    err.status = 404;
    throw err;
  }

  if (
    stored.agencyId !== input.agencyId ||
    stored.weddingId !== input.weddingId ||
    stored.actorUserId !== input.actorUserId
  ) {
    const err: any = new Error(
      'Forbidden: AI contact cleaner preview does not belong to this wedding or user.'
    );
    err.status = 403;
    throw err;
  }

  const selectedSet = new Set(
    (Array.isArray(input.selectedSuggestionIds) ? input.selectedSuggestionIds : []).map(String)
  );
  const rowsCopy: CleanerContactRowInput[] = (Array.isArray(input.rows) ? input.rows : []).map(
    (r, idx) => ({
      ...r,
      rowIndex: Number(r.rowIndex || idx + 1),
      errors: Array.isArray(r.errors) ? [...r.errors] : [],
    })
  );

  const byRowIdx = new Map<number, CleanerContactRowInput>(rowsCopy.map((r) => [r.rowIndex, r]));
  const dropIndices = new Set<number>();
  const appliedSuggestionIds: string[] = [];

  for (const sug of stored.suggestions) {
    if (!selectedSet.has(sug.id)) continue;

    if (sug.category === 'phone_fix' && sug.targetRowIndex && sug.afterPhone) {
      const target = byRowIdx.get(sug.targetRowIndex);
      if (target) {
        target.phoneE164 = sug.afterPhone;
        target.phoneRaw = sug.afterPhone;
        target.errors = (target.errors || []).filter((e) => !/mobile|phone/i.test(e));
        target.valid = target.errors.length === 0;
        appliedSuggestionIds.push(sug.id);
      }
    } else if (
      sug.category === 'duplicate_merge' &&
      sug.keepRowIndex &&
      sug.dropRowIndex &&
      sug.keepRowIndex !== sug.dropRowIndex
    ) {
      const keep = byRowIdx.get(sug.keepRowIndex);
      const drop = byRowIdx.get(sug.dropRowIndex);
      if (keep && drop && !dropIndices.has(drop.rowIndex)) {
        if (!keep.email && drop.email) keep.email = drop.email;
        if (!keep.familyTag && drop.familyTag) keep.familyTag = drop.familyTag;
        if (drop.notes && !String(keep.notes || '').includes(drop.notes)) {
          keep.notes = keep.notes ? `${keep.notes}; ${drop.notes}` : drop.notes;
        }
        dropIndices.add(drop.rowIndex);
        appliedSuggestionIds.push(sug.id);
      }
    } else if (sug.category === 'family_group') {
      let anyTouched = false;
      for (const rIdx of sug.rowIndices || []) {
        const target = byRowIdx.get(rIdx);
        if (!target || dropIndices.has(rIdx)) continue;
        if (sug.suggestedFamilyTag) target.familyTag = sug.suggestedFamilyTag;
        if (sug.suggestedSide) target.defaultSide = sug.suggestedSide;
        anyTouched = true;
      }
      if (anyTouched) appliedSuggestionIds.push(sug.id);
    }
  }

  const remainingRows = rowsCopy.filter((r) => !dropIndices.has(r.rowIndex));
  const phoneCounts = new Map<string, number>();
  for (const r of remainingRows) {
    if (r.phoneE164) phoneCounts.set(r.phoneE164, (phoneCounts.get(r.phoneE164) || 0) + 1);
  }
  const finalizedRows = remainingRows.map((r, idx) => ({
    ...r,
    rowIndex: idx + 1,
    sharedPhoneCount: r.phoneE164 ? phoneCounts.get(r.phoneE164) || 1 : 0,
  }));

  const uniqueValidPhones = new Set(
    finalizedRows.filter((r) => r.valid && r.phoneE164).map((r) => r.phoneE164!)
  );
  const sharedPhoneGroups = Array.from(phoneCounts.entries()).filter(([, c]) => c > 1).length;

  return {
    rows: finalizedRows,
    appliedCount: appliedSuggestionIds.length,
    appliedSuggestionIds,
    stats: {
      totalRows: finalizedRows.length,
      validRows: finalizedRows.filter((r) => r.valid).length,
      invalidRows: finalizedRows.filter((r) => !r.valid).length,
      uniqueHouseholdsEstimate: uniqueValidPhones.size,
      sharedPhoneGroups,
    },
  };
}

