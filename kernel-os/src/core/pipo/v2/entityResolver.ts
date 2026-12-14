import mongoose from 'mongoose';
import RealEstateLead from '../../../models/real_estate/RealEstateLead';
import RealEstateProperty from '../../../models/real_estate/RealEstateProperty';
import RealEstateProject from '../../../models/real_estate/RealEstateProject';
import RealEstateUnit from '../../../models/real_estate/RealEstateUnit';
import RealEstateDeal from '../../../models/real_estate/RealEstateDeal';
import RealEstateSiteVisit from '../../../models/real_estate/RealEstateSiteVisit';
import RealEstateMandate from '../../../models/real_estate/RealEstateMandate';
import RealEstateSubBroker from '../../../models/real_estate/RealEstateSubBroker';
import RealEstateManagedAsset from '../../../models/real_estate/RealEstateManagedAsset';
import RealEstateCommission from '../../../models/real_estate/RealEstateCommission';
import RealEstateLease from '../../../models/real_estate/RealEstateLease';
import RealEstateActivityTask from '../../../models/real_estate/RealEstateActivityTask';
import RealEstateCpTag from '../../../models/real_estate/RealEstateCpTag';
import RealEstateBuyerRequirement from '../../../models/real_estate/RealEstateBuyerRequirement';
import RealEstateSnag from '../../../models/real_estate/RealEstateSnag';
import RealEstateListingImport from '../../../models/real_estate/RealEstateListingImport';
import RealEstatePortalRequest from '../../../models/real_estate/RealEstatePortalRequest';
import RealEstateCampaign from '../../../models/real_estate/RealEstateCampaign';
import SalonAppointment from '../../../models/salon/SalonAppointment';
import SalonClient from '../../../models/salon/SalonClient';
import SalonWaitlist from '../../../models/salon/SalonWaitlist';
import SalonProduct from '../../../models/salon/SalonProduct';
import SalonInventoryBatch from '../../../models/salon/SalonInventoryBatch';
import SalonStockMovement from '../../../models/salon/SalonStockMovement';
import SalonService from '../../../models/salon/SalonService';
import SalonStaff from '../../../models/salon/SalonStaff';
import SalonExpense from '../../../models/salon/SalonExpense';
import SalonInvoice from '../../../models/salon/SalonInvoice';
import SalonPackageTemplate from '../../../models/salon/SalonPackage';
import { SalonFormSubmission } from '../../../models/salon/SalonDigitalForm';
import MetaTemplate from '../../templates/MetaTemplate';
import { escapeRegex } from '../../real_estate/realEstateSecurity';
import { formatINR, formatIndianDate, normalizeIndianPhone } from './formatters';

export interface EntityResolution<T = any> {
  status: 'FOUND' | 'AMBIGUOUS' | 'NOT_FOUND' | 'DEFERRED_REF';
  doc?: T;
  candidates?: Array<{ id: string; label: string; subtitle?: string }>;
  refExpression?: string;
}

const STEP_REF_REGEX = /^\{\{\s*step_\d+\.[a-zA-Z0-9_.\[\]]+\s*\}\}$/;

export function isStepRef(value: unknown): boolean {
  return typeof value === 'string' && STEP_REF_REGEX.test(value.trim());
}

function isObjectId(val: unknown): boolean {
  return typeof val === 'string' && mongoose.Types.ObjectId.isValid(val) && val.length === 24;
}

export async function resolveClient(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateLead.findOne({ _id: raw, tenantId }).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const normalizedPhone = normalizeIndianPhone(raw);
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 8) {
    const byPhone = await RealEstateLead.find({
      tenantId,
      phone: { $regex: escapeRegex(digits.slice(-10)), $options: 'i' }
    })
      .limit(5)
      .lean();
    if (byPhone.length === 1) return { status: 'FOUND', doc: byPhone[0] };
    if (byPhone.length > 1) {
      return {
        status: 'AMBIGUOUS',
        candidates: byPhone.map((c: any) => ({
          id: String(c._id),
          label: c.name || c.phone,
          subtitle: `${c.phone || ''} · ${c.status || 'New'}${c.budget ? ` · ${formatINR(c.budget)}` : ''}`
        }))
      };
    }
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateLead.find({
    tenantId,
    $or: [{ name: rx }, { email: rx }, { phone: rx }, ...(normalizedPhone ? [{ phone: normalizedPhone }] : [])]
  })
    .sort({ updatedAt: -1 })
    .limit(6)
    .lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  // Exact case-insensitive name match breaks ambiguity cleanly
  const exact = matches.filter((m: any) => String(m.name || '').trim().toLowerCase() === raw.toLowerCase());
  if (exact.length === 1) return { status: 'FOUND', doc: exact[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((c: any) => ({
      id: String(c._id),
      label: c.name || 'Unnamed Client',
      subtitle: `${c.phone || 'No phone'} · ${c.status || 'New'}${c.location ? ` · ${c.location}` : ''}`
    }))
  };
}

const PROPERTY_STOP_WORDS = new Set([
  'a', 'an', 'the', 'any', 'some', 'our', 'my', 'your', 'in', 'at', 'of', 'for', 'to', 'with',
  'property', 'properties', 'project', 'projects', 'listing', 'listings', 'unit', 'units', 'wala',
  'wali', 'wale', 'apna', 'apni', 'apne', 'hamara', 'humara', 'koi', 'bhi', 'jo', 'ka', 'ki', 'ke',
  'mein', 'me', 'hai', 'uska', 'uski', 'uske', 'one', 'first', 'that', 'this',
  'वाला', 'वाली', 'वाले', 'कोई', 'भी', 'अपना', 'अपनी', 'अपने', 'हमारा', 'जो', 'का', 'की', 'के', 'में', 'है', 'उसका', 'उसकी', 'एक'
]);

const HINDI_PROP_TERM_MAP: Array<[RegExp, string]> = [
  [/मुंबई|बंबई|मुम्बई/g, 'mumbai'],
  [/अपार्टमेंट|फ्लैट|फ़्लैट/g, 'apartment'],
  [/विला|बंगला/g, 'villa'],
  [/पेंटहाउस/g, 'penthouse'],
  [/ऑफिस|दफ्तर/g, 'office'],
  [/दुकान|रिटेल/g, 'retail'],
  [/बांद्रा|बान्द्रा/g, 'bandra'],
  [/वरली|वर्ली/g, 'worli'],
  [/लोअर\s*परेल/g, 'lower parel'],
  [/प्रभादेवी/g, 'prabhadevi'],
  [/ठाणे/g, 'thane'],
  [/बीएचके|bhk/gi, 'bhk']
];

function extractPropertySearchTokens(rawQuery: string): string[] {
  let normalized = rawQuery.toLowerCase();
  for (const [rx, repl] of HINDI_PROP_TERM_MAP) {
    normalized = normalized.replace(rx, ` ${repl} `);
  }
  return normalized
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !PROPERTY_STOP_WORDS.has(t));
}

function mapPropertyCandidates(docs: any[]): Array<{ id: string; label: string; subtitle?: string }> {
  return docs.map((p: any) => ({
    id: String(p._id),
    label: p.title || p.name || p.propertyCode || 'Property',
    subtitle: `${p.community || p.city || p.location || ''}${p.propertyType ? ` · ${p.propertyType}` : ''}${p.price ? ` · ${formatINR(p.price)}` : ''}${p.bedrooms ? ` · ${p.bedrooms} BHK` : ''}`
  }));
}

const BROKER_PROP_VERTICAL_FILTER = {
  $or: [{ vertical: 'broker_os' }, { vertical: { $exists: false } }]
};

export async function listAvailablePropertyCandidates(
  tenantId: string,
  hintQuery?: string,
  limit = 5
): Promise<Array<{ id: string; label: string; subtitle?: string }>> {
  const tokens = hintQuery ? extractPropertySearchTokens(hintQuery) : [];
  if (tokens.length > 0) {
    const tokenClauses = tokens.map((tok) => {
      const rx = new RegExp(escapeRegex(tok), 'i');
      const bhkMatch = tok.match(/^(\d)$/);
      return {
        $or: [
          { title: rx },
          { community: rx },
          { city: rx },
          { propertyType: rx },
          { address: rx },
          ...(bhkMatch ? [{ bedrooms: Number(bhkMatch[1]) }] : [])
        ]
      };
    });
    const narrowed = await RealEstateProperty.find({
      tenantId,
      ...BROKER_PROP_VERTICAL_FILTER,
      $or: tokenClauses
    })
      .sort({ featured: -1, updatedAt: -1 })
      .limit(limit)
      .lean();
    if (narrowed.length > 0) return mapPropertyCandidates(narrowed);
  }

  const allProps = await RealEstateProperty.find({ tenantId, ...BROKER_PROP_VERTICAL_FILTER })
    .sort({ featured: -1, updatedAt: -1 })
    .limit(limit)
    .lean();
  return mapPropertyCandidates(allProps);
}

export async function listRecentClientCandidates(
  tenantId: string,
  limit = 5
): Promise<Array<{ id: string; label: string; subtitle?: string }>> {
  const leads = await RealEstateLead.find({ tenantId })
    .sort({ updatedAt: -1 })
    .limit(limit)
    .lean();
  return leads.map((c: any) => ({
    id: String(c._id),
    label: c.name || c.phone || 'Client',
    subtitle: `${c.phone || 'No phone'} · ${c.stage || c.status || 'New'}`
  }));
}

export async function resolveProperty(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateProperty.findOne({ _id: raw, tenantId }).lean();
    if (doc) return { status: 'FOUND', doc };
    // Also check RealEstateProject / RealEstateUnit fallback
    const proj = await RealEstateProject.findOne({ _id: raw, tenantId }).lean();
    if (proj) return { status: 'FOUND', doc: proj };
    return { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateProperty.find({
    tenantId,
    ...BROKER_PROP_VERTICAL_FILTER,
    $or: [{ title: rx }, { community: rx }, { city: rx }, { propertyType: rx }, { propertyCode: rx }, { address: rx }, { 'developerDetails.builderName': rx }, { 'developerDetails.projectReraId': rx }]
  })
    .sort({ updatedAt: -1 })
    .limit(6)
    .lean();

  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };
  if (matches.length > 1) {
    const exact = matches.filter(
      (m: any) =>
        String(m.title || '').trim().toLowerCase() === raw.toLowerCase() ||
        String(m.propertyCode || '').trim().toLowerCase() === raw.toLowerCase()
    );
    if (exact.length === 1) return { status: 'FOUND', doc: exact[0] };
    return {
      status: 'AMBIGUOUS',
      candidates: mapPropertyCandidates(matches)
    };
  }

  // Fallback to Broker OS mandate RealEstateProject only (never leak developer_os projects)
  const projMatches = await RealEstateProject.find({
    tenantId,
    vertical: 'broker_os',
    $or: [{ name: rx }, { developerName: rx }, { location: rx }, { reraNumber: rx }]
  })
    .limit(5)
    .lean();
  if (projMatches.length === 1) return { status: 'FOUND', doc: projMatches[0] };
  if (projMatches.length > 1) {
    return {
      status: 'AMBIGUOUS',
      candidates: projMatches.map((p: any) => ({
        id: String(p._id),
        label: p.name || 'Project',
        subtitle: `${p.developerName || ''} · ${p.location || ''}`
      }))
    };
  }

  // Tokenized multi-field match (handles "any Mumbai apartment", "Mumbai flat", "Worli 3 BHK", "मुंबई वाला अपार्टमेंट")
  const tokens = extractPropertySearchTokens(raw).filter((t) => t !== 'bhk');
  if (tokens.length > 0) {
    const andClauses = tokens.map((tok) => {
      const tokRx = new RegExp(escapeRegex(tok), 'i');
      const numMatch = tok.match(/^(\d)$/);
      return {
        $or: [
          { title: tokRx },
          { community: tokRx },
          { city: tokRx },
          { propertyType: tokRx },
          { listingType: tokRx },
          { address: tokRx },
          { 'developerDetails.builderName': tokRx },
          ...(numMatch ? [{ bedrooms: Number(numMatch[1]) }] : [])
        ]
      };
    });

    const tokenMatches = await RealEstateProperty.find({
      tenantId,
      ...BROKER_PROP_VERTICAL_FILTER,
      $and: andClauses
    })
      .sort({ featured: -1, updatedAt: -1 })
      .limit(6)
      .lean();
    if (tokenMatches.length === 1) return { status: 'FOUND', doc: tokenMatches[0] };
    if (tokenMatches.length > 1) {
      return {
        status: 'AMBIGUOUS',
        candidates: mapPropertyCandidates(tokenMatches)
      };
    }

    // Relax from $and to any primary location/type token (e.g., if user said "Mumbai flat" and DB has city="Mumbai" + title="Studio")
    if (tokens.length > 1) {
      const relaxedMatches = await RealEstateProperty.find({
        tenantId,
        ...BROKER_PROP_VERTICAL_FILTER,
        $or: andClauses
      })
        .sort({ featured: -1, updatedAt: -1 })
        .limit(6)
        .lean();
      if (relaxedMatches.length > 0) {
        return {
          status: relaxedMatches.length === 1 ? 'FOUND' : 'AMBIGUOUS',
          ...(relaxedMatches.length === 1
            ? { doc: relaxedMatches[0] }
            : { candidates: mapPropertyCandidates(relaxedMatches) })
        };
      }
    }
  }

  return { status: 'NOT_FOUND' };
}

export async function resolveDeal(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateDeal.findOne({ _id: raw, tenantId }).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateDeal.find({
    tenantId,
    $or: [{ dealNumber: rx }, { clientName: rx }, { propertyOrUnitTitle: rx }, { projectName: rx }, { unitNumber: rx }]
  })
    .sort({ updatedAt: -1 })
    .limit(6)
    .lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((d: any) => ({
      id: String(d._id),
      label: d.dealNumber ? `${d.dealNumber} — ${d.clientName}` : `${d.clientName || 'Client'} — ${d.propertyOrUnitTitle || 'Property'}`,
      subtitle: `${d.propertyOrUnitTitle || ''} · ${d.stage || 'Qualified'}${d.dealValue ? ` · ${formatINR(d.dealValue)}` : ''}`
    }))
  };
}

export async function resolveVisit(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateSiteVisit.findOne({ _id: raw, tenantId }).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateSiteVisit.find({
    tenantId,
    $or: [{ clientName: rx }, { projectNameOrProperty: rx }, { clientPhone: rx }, { agentName: rx }]
  })
    .sort({ scheduledAt: -1 })
    .limit(6)
    .lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((v: any) => ({
      id: String(v._id),
      label: `${v.clientName || 'Client'} @ ${v.projectNameOrProperty || 'Property'}`,
      subtitle: `${formatIndianDate(v.scheduledAt)} · ${v.status || 'Booked'}`
    }))
  };
}

export async function resolveManagedAsset(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateManagedAsset.findOne({ _id: raw, tenantId }).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateManagedAsset.find({
    tenantId,
    $or: [{ propertyTitle: rx }, { ownerName: rx }, { societyName: rx }, { unitNumber: rx }, { tenantName: rx }]
  })
    .sort({ updatedAt: -1 })
    .limit(6)
    .lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((a: any) => ({
      id: String(a._id),
      label: a.propertyTitle || a.unitNumber || 'Managed Asset',
      subtitle: `Owner: ${a.ownerName || 'Unknown'} · ${a.occupancyStatus || 'Active'}`
    }))
  };
}

export async function resolveSubBroker(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateSubBroker.findOne({ _id: raw, tenantId }).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateSubBroker.find({
    tenantId,
    $or: [{ contactPerson: rx }, { agencyName: rx }, { phone: rx }, { reraNumber: rx }, { subBrokerCode: rx }]
  })
    .limit(6)
    .lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((s: any) => ({
      id: String(s._id),
      label: s.agencyName || s.contactPerson || 'Sub-Broker',
      subtitle: `${s.contactPerson || ''} · ${s.phone || ''}`
    }))
  };
}

export async function resolveMandate(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateMandate.findOne({ _id: raw, tenantId }).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateMandate.find({
    tenantId,
    $or: [{ projectName: rx }, { developerName: rx }, { reraNumber: rx }]
  })
    .limit(6)
    .lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((m: any) => ({
      id: String(m._id),
      label: m.projectName || 'Mandate',
      subtitle: `${m.developerName || ''} · ${m.status || 'Active'}`
    }))
  };
}

export async function resolveCommission(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateCommission.findOne({ _id: raw, tenantId }).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateCommission.find({
    tenantId,
    $or: [{ invoiceRef: rx }, { dealNumber: rx }, { developerName: rx }, { clientName: rx }, { propertyTitle: rx }]
  })
    .sort({ updatedAt: -1 })
    .limit(6)
    .lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((c: any) => ({
      id: String(c._id),
      label: c.invoiceRef || c.dealNumber || c.clientName || 'Commission',
      subtitle: `${formatINR(c.grossCommission || c.expectedAmount)} · ${c.ledgerStatus || c.payoutStatus || 'Expected'}`
    }))
  };
}

export async function resolveLease(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateLease.findOne({ _id: raw, tenantId }).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateLease.find({
    tenantId,
    $or: [{ tenantName: rx }, { ownerName: rx }, { propertyTitle: rx }]
  })
    .sort({ updatedAt: -1 })
    .limit(6)
    .lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((l: any) => ({
      id: String(l._id),
      label: `${l.propertyTitle || 'Lease'} (${l.tenantName || 'Tenant'})`,
      subtitle: `${formatINR(l.monthlyRent)}/mo · Ends ${formatIndianDate(l.leaseEndDate)}`
    }))
  };
}

export async function resolveTask(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateActivityTask.findOne({ _id: raw, tenantId }).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateActivityTask.find({
    tenantId,
    $or: [{ title: rx }, { relatedEntityName: rx }, { notes: rx }]
  })
    .sort({ dueAt: 1 })
    .limit(6)
    .lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((t: any) => ({
      id: String(t._id),
      label: t.title || 'Task',
      subtitle: `${t.status || 'OPEN'} · Due ${formatIndianDate(t.dueAt)}`
    }))
  };
}

export async function resolveCpTag(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateCpTag.findOne({ _id: raw, tenantId }).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateCpTag.find({
    tenantId,
    $or: [{ leadName: rx }, { developerName: rx }, { projectName: rx }, { tagCode: rx }, { leadPhone: rx }]
  })
    .sort({ createdAt: -1 })
    .limit(6)
    .lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((t: any) => ({
      id: String(t._id),
      label: `${t.leadName || 'Client'} × ${t.developerName || t.projectName || 'Developer'}`,
      subtitle: `${t.status || 'Active'} · Expires ${formatIndianDate(t.expiresAt)}`
    }))
  };
}

export async function resolveApprovedMetaTemplate(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  const templates = await MetaTemplate.find({
    tenantId,
    status: 'APPROVED'
  })
    .select('_id name language category components')
    .limit(25)
    .lean();

  if (templates.length === 0) return { status: 'NOT_FOUND' };

  const raw = String(query || '').trim().toLowerCase();
  if (!raw) {
    if (templates.length === 1) return { status: 'FOUND', doc: templates[0] };
    return {
      status: 'AMBIGUOUS',
      candidates: templates.slice(0, 6).map((t: any) => ({
        id: String(t.name),
        label: t.name,
        subtitle: `${t.category || 'UTILITY'} · ${t.language || 'en'}`
      }))
    };
  }

  const exact = templates.find((t: any) => String(t.name).toLowerCase() === raw);
  if (exact) return { status: 'FOUND', doc: exact };

  const partial = templates.filter((t: any) => String(t.name).toLowerCase().includes(raw));
  if (partial.length === 1) return { status: 'FOUND', doc: partial[0] };
  if (partial.length > 1) {
    return {
      status: 'AMBIGUOUS',
      candidates: partial.slice(0, 6).map((t: any) => ({
        id: String(t.name),
        label: t.name,
        subtitle: `${t.category || 'UTILITY'} · ${t.language || 'en'}`
      }))
    };
  }

  return { status: 'NOT_FOUND' };
}

export async function resolveUnit(
  tenantId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const doc = await RealEstateUnit.findOne({ _id: raw, tenantId }).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const matches = await RealEstateUnit.find({
    tenantId,
    $or: [{ unitNumber: rx }, { tower: rx }, { configuration: rx }]
  })
    .limit(6)
    .lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((u: any) => ({
      id: String(u._id),
      label: `Unit ${u.unitNumber || ''}${u.tower ? ` (${u.tower})` : ''}`,
      subtitle: `${u.configuration || ''} · ${u.status || 'Available'}`
    }))
  };
}

/** Model map for persistent per-step Undo (DELETE / RESTORE) */
export const PIPO_UNDO_MODELS: Record<string, mongoose.Model<any>> = {
  RealEstateLead,
  RealEstateProperty,
  RealEstateProject,
  RealEstateUnit,
  RealEstateDeal,
  RealEstateSiteVisit,
  RealEstateMandate,
  RealEstateSubBroker,
  RealEstateManagedAsset,
  RealEstateCommission,
  RealEstateLease,
  RealEstateActivityTask,
  RealEstateCpTag,
  RealEstateBuyerRequirement,
  RealEstateSnag,
  RealEstateListingImport,
  RealEstatePortalRequest,
  RealEstateCampaign,
  SalonAppointment,
  SalonClient,
  SalonWaitlist,
  SalonProduct,
  SalonInventoryBatch,
  SalonStockMovement,
  SalonService,
  SalonStaff,
  SalonExpense,
  SalonInvoice,
  SalonPackageTemplate,
  SalonFormSubmission
};
