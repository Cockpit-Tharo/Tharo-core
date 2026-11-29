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
    $or: [{ title: rx }, { community: rx }, { city: rx }, { propertyCode: rx }, { address: rx }, { 'developerDetails.builderName': rx }, { 'developerDetails.projectReraId': rx }]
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
      candidates: matches.map((p: any) => ({
        id: String(p._id),
        label: p.title || p.propertyCode || 'Property',
        subtitle: `${p.community || p.city || ''}${p.price ? ` · ${formatINR(p.price)}` : ''}${p.bedrooms ? ` · ${p.bedrooms} BHK` : ''}`
      }))
    };
  }

  // Fallback to RealEstateProject if not in resale/primary properties
  const projMatches = await RealEstateProject.find({
    tenantId,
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
  RealEstateCampaign
};
