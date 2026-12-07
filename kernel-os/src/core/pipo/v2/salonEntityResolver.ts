import mongoose from 'mongoose';
import SalonClient from '../../../models/salon/SalonClient';
import SalonService from '../../../models/salon/SalonService';
import SalonStaff from '../../../models/salon/SalonStaff';
import SalonAppointment from '../../../models/salon/SalonAppointment';
import SalonProduct from '../../../models/salon/SalonProduct';
import SalonWaitlist from '../../../models/salon/SalonWaitlist';
import { escapeRegex } from '../../real_estate/realEstateSecurity';
import { buildSalonFilter } from '../../salon/salonHelpers';
import { EntityResolution, isStepRef } from './entityResolver';
import { formatINR, formatIndianDateTime, normalizeIndianPhone } from './formatters';

function isObjectId(val: unknown): boolean {
  return typeof val === 'string' && mongoose.Types.ObjectId.isValid(val) && val.length === 24;
}

export async function resolveSalonClient(
  tenantId: string,
  branchId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const filter = await buildSalonFilter(tenantId, { branchId, extra: { _id: raw } });
    const doc = await SalonClient.findOne(filter).lean();
    if (doc) return { status: 'FOUND', doc };
    // Also fallback across tenant without strict branch filter in case client visits across branches
    const tenantOnlyFilter = await buildSalonFilter(tenantId, { extra: { _id: raw } });
    const crossBranch = await SalonClient.findOne(tenantOnlyFilter).lean();
    return crossBranch ? { status: 'FOUND', doc: crossBranch } : { status: 'NOT_FOUND' };
  }

  const normalizedPhone = normalizeIndianPhone(raw);
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 8) {
    const filter = await buildSalonFilter(tenantId, {
      extra: { phone: { $regex: escapeRegex(digits.slice(-10)), $options: 'i' } }
    });
    const byPhone = await SalonClient.find(filter).limit(5).lean();
    if (byPhone.length === 1) return { status: 'FOUND', doc: byPhone[0] };
    if (byPhone.length > 1) {
      return {
        status: 'AMBIGUOUS',
        candidates: byPhone.map((c: any) => ({
          id: String(c._id),
          label: c.name || c.phone,
          subtitle: `${c.phone || ''} · ${c.segment || 'Regular'} · ${c.loyaltyPoints ?? 0} pts`
        }))
      };
    }
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const filter = await buildSalonFilter(tenantId, {
    searchOr: [
      { name: rx },
      { email: rx },
      { phone: rx },
      ...(normalizedPhone ? [{ phone: normalizedPhone }] : [])
    ]
  });
  const matches = await SalonClient.find(filter).sort({ totalVisits: -1, updatedAt: -1 }).limit(6).lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  const exact = matches.filter((m: any) => String(m.name || '').trim().toLowerCase() === raw.toLowerCase());
  if (exact.length === 1) return { status: 'FOUND', doc: exact[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((c: any) => ({
      id: String(c._id),
      label: c.name || 'Salon Client',
      subtitle: `${c.phone || 'No phone'} · ${c.segment || 'Regular'}${c.preferredStylist ? ` · Stylist: ${c.preferredStylist}` : ''}`
    }))
  };
}

export async function resolveSalonService(
  tenantId: string,
  branchId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const filter = await buildSalonFilter(tenantId, { branchId, extra: { _id: raw } });
    const doc = await SalonService.findOne(filter).lean();
    if (doc) return { status: 'FOUND', doc };
    const tenantDoc = await SalonService.findOne(await buildSalonFilter(tenantId, { extra: { _id: raw } })).lean();
    return tenantDoc ? { status: 'FOUND', doc: tenantDoc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const filter = await buildSalonFilter(tenantId, {
    branchId,
    extra: { isActive: true },
    searchOr: [{ name: rx }, { category: rx }]
  });
  let matches = await SalonService.find(filter).sort({ price: 1 }).limit(6).lean();
  if (matches.length === 0) {
    // Fallback without strict branch filter (shared service catalog across branches)
    const fallbackFilter = await buildSalonFilter(tenantId, {
      extra: { isActive: true },
      searchOr: [{ name: rx }, { category: rx }]
    });
    matches = await SalonService.find(fallbackFilter).sort({ price: 1 }).limit(6).lean();
  }

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  const exact = matches.find((s: any) => String(s.name || '').trim().toLowerCase() === raw.toLowerCase());
  if (exact) return { status: 'FOUND', doc: exact };

  const nameMatches = matches.filter((s: any) => String(s.name || '').toLowerCase().includes(raw.toLowerCase()));
  if (nameMatches.length === 1) return { status: 'FOUND', doc: nameMatches[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((s: any) => ({
      id: String(s._id),
      label: s.name,
      subtitle: `${s.category || 'Treatment'} · ${s.durationMinutes || 45} min · ${formatINR(s.price)}`
    }))
  };
}

export async function resolveSalonStaff(
  tenantId: string,
  branchId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const filter = await buildSalonFilter(tenantId, { branchId, extra: { _id: raw } });
    const doc = await SalonStaff.findOne(filter).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const filter = await buildSalonFilter(tenantId, {
    branchId,
    extra: { isActive: true },
    searchOr: [{ name: rx }, { role: rx }, { chairNumber: rx }]
  });
  const matches = await SalonStaff.find(filter).sort({ status: 1, name: 1 }).limit(6).lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  const exact = matches.find((s: any) => String(s.name || '').trim().toLowerCase() === raw.toLowerCase());
  if (exact) return { status: 'FOUND', doc: exact };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((s: any) => ({
      id: String(s._id),
      label: s.name,
      subtitle: `${s.role || 'Stylist'} · ${s.chairNumber || 'Station'} · ${s.status || 'available'}`
    }))
  };
}

export async function resolveSalonProduct(
  tenantId: string,
  branchId: string,
  query: string | undefined | null
): Promise<EntityResolution> {
  if (!query || !String(query).trim()) return { status: 'NOT_FOUND' };
  const raw = String(query).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const filter = await buildSalonFilter(tenantId, { branchId, extra: { _id: raw } });
    const doc = await SalonProduct.findOne(filter).lean();
    return doc ? { status: 'FOUND', doc } : { status: 'NOT_FOUND' };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const filter = await buildSalonFilter(tenantId, {
    branchId,
    extra: { isActive: true },
    searchOr: [{ name: rx }, { sku: rx }, { barcode: rx }, { brand: rx }]
  });
  const matches = await SalonProduct.find(filter).sort({ stockLevel: 1 }).limit(6).lean();

  if (matches.length === 0) return { status: 'NOT_FOUND' };
  if (matches.length === 1) return { status: 'FOUND', doc: matches[0] };

  const exact = matches.find(
    (p: any) =>
      String(p.name || '').trim().toLowerCase() === raw.toLowerCase() ||
      String(p.sku || '').trim().toLowerCase() === raw.toLowerCase()
  );
  if (exact) return { status: 'FOUND', doc: exact };

  return {
    status: 'AMBIGUOUS',
    candidates: matches.map((p: any) => ({
      id: String(p._id),
      label: `${p.name} (${p.sku})`,
      subtitle: `Stock: ${p.stockLevel ?? 0} (min ${p.lowStockThreshold ?? 5}) · ${p.category} · ${formatINR(p.price)}`
    }))
  };
}

export async function resolveSalonAppointment(
  tenantId: string,
  branchId: string,
  clientQuery: string | undefined | null
): Promise<EntityResolution> {
  if (!clientQuery || !String(clientQuery).trim()) return { status: 'NOT_FOUND' };
  const raw = String(clientQuery).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const direct = await SalonAppointment.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: raw } })
    ).lean();
    if (direct) return { status: 'FOUND', doc: direct };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const filter = await buildSalonFilter(tenantId, {
    branchId,
    extra: { status: { $nin: ['cancelled', 'no_show'] } },
    searchOr: [{ clientName: rx }, { clientPhone: rx }, { clientId: raw }]
  });
  const appts = await SalonAppointment.find(filter).sort({ scheduledTime: -1 }).limit(6).lean();

  if (appts.length === 0) return { status: 'NOT_FOUND' };
  if (appts.length === 1) return { status: 'FOUND', doc: appts[0] };

  // Prefer today/future active appointment over past completed ones if exactly 1 non-completed exists
  const active = appts.filter((a: any) => a.status !== 'completed');
  if (active.length === 1) return { status: 'FOUND', doc: active[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: appts.map((a: any) => ({
      id: String(a._id),
      label: `${a.clientName} — ${a.serviceName}`,
      subtitle: `${formatIndianDateTime(a.scheduledTime)} · ${a.stylistName} · ${a.status}`
    }))
  };
}

export async function resolveSalonWaitlistEntry(
  tenantId: string,
  branchId: string,
  clientQuery: string | undefined | null
): Promise<EntityResolution> {
  if (!clientQuery || !String(clientQuery).trim()) return { status: 'NOT_FOUND' };
  const raw = String(clientQuery).trim();
  if (isStepRef(raw)) return { status: 'DEFERRED_REF', refExpression: raw };

  if (isObjectId(raw)) {
    const direct = await SalonWaitlist.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: raw } })
    ).lean();
    if (direct) return { status: 'FOUND', doc: direct };
  }

  const rx = new RegExp(escapeRegex(raw), 'i');
  const filter = await buildSalonFilter(tenantId, {
    branchId,
    extra: { status: { $in: ['Waiting', 'Notified'] } },
    searchOr: [{ clientName: rx }, { clientPhone: rx }, { clientId: raw }]
  });
  const entries = await SalonWaitlist.find(filter).sort({ createdAt: -1 }).limit(6).lean();

  if (entries.length === 0) return { status: 'NOT_FOUND' };
  if (entries.length === 1) return { status: 'FOUND', doc: entries[0] };

  return {
    status: 'AMBIGUOUS',
    candidates: entries.map((w: any) => ({
      id: String(w._id),
      label: `${w.clientName} — ${w.serviceName}`,
      subtitle: `${w.requestedDate} · ${w.preferredTime} · ${w.status}`
    }))
  };
}
