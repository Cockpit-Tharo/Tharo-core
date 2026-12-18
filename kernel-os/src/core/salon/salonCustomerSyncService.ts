import mongoose from 'mongoose';
import Tenant from '../tenant/Tenant';
import Customer, { ICustomer } from '../messaging/Customer';
import SalonClient, { ISalonClient } from '../../models/salon/SalonClient';
import { broadcastRealtimeEvent } from '../events/pusherService';
import {
  getTenantQueryValue,
  normalizeIndianPhone,
  normalizeSalonBranchId,
  resolveMongoTenantId,
} from './salonHelpers';

export function normalizeSalonCustomerPhone(rawPhone?: string | null): string {
  const trimmed = String(rawPhone || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits || digits.length < 7) return '';
  if (trimmed.startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return normalizeIndianPhone(trimmed) || `+${digits}`;
}

function normalizeTagsList(input: unknown): string[] {
  const arr = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(/[,;|]/)
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of arr) {
    const clean = String(item || '').trim().slice(0, 40);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 20) break;
  }
  return out;
}

function getCustomFieldValue(customer: any, key: string): any {
  if (!customer?.customFields) return undefined;
  if (customer.customFields instanceof Map) {
    return customer.customFields.get(key);
  }
  return (customer.customFields as Record<string, any>)[key];
}

function ensureCustomerCustomFieldsMap(customer: ICustomer): Map<string, any> {
  if (!customer.customFields || !(customer.customFields instanceof Map)) {
    const existingObj =
      customer.customFields && typeof customer.customFields === 'object'
        ? Object.entries(customer.customFields as any)
        : [];
    customer.customFields = new Map(existingObj);
  }
  return customer.customFields;
}

export async function findCustomerByPhoneOrIdForSalon(
  tenantId: string,
  options: { customerId?: string; salonClientId?: string; phone?: string; includeDeleted?: boolean }
): Promise<ICustomer | null> {
  const { mongoTenantId } = await resolveMongoTenantId(tenantId);
  if (!mongoTenantId || !mongoose.Types.ObjectId.isValid(mongoTenantId)) return null;
  const tenantObjId = new mongoose.Types.ObjectId(mongoTenantId);
  const deletedFilter = options.includeDeleted ? {} : { isDeleted: { $ne: true } };

  if (options.customerId && mongoose.Types.ObjectId.isValid(options.customerId)) {
    const byId = await Customer.findOne({
      _id: options.customerId,
      tenantId: tenantObjId,
      ...deletedFilter,
    });
    if (byId) return byId;
  }

  if (options.salonClientId && mongoose.Types.ObjectId.isValid(options.salonClientId)) {
    const byLinked = await Customer.findOne({
      tenantId: tenantObjId,
      'customFields.salonClientId': String(options.salonClientId),
      ...deletedFilter,
    });
    if (byLinked) return byLinked;
  }

  const cleanPhone = normalizeSalonCustomerPhone(options.phone);
  if (!cleanPhone) return null;

  const digits = cleanPhone.replace(/[^0-9]/g, '');
  const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;

  let customer = await Customer.findOne({
    tenantId: tenantObjId,
    phone: cleanPhone,
    ...deletedFilter,
  });
  if (!customer && digits) {
    customer = await Customer.findOne({
      tenantId: tenantObjId,
      ...deletedFilter,
      $or: [
        { phone: digits },
        { phone: `+${digits}` },
        ...(tail10 ? [{ phone: { $regex: `${tail10}$` } }] : []),
      ],
    });
  }
  return customer;
}

export async function findSalonClientByPhoneOrId(
  tenantId: string,
  options: { clientId?: string; phone?: string; branchId?: string }
): Promise<ISalonClient | null> {
  const tenantScope = await getTenantQueryValue(tenantId);
  const branchFilter =
    options.branchId && options.branchId !== 'all'
      ? { branchId: normalizeSalonBranchId(options.branchId) }
      : {};

  if (options.clientId && mongoose.Types.ObjectId.isValid(options.clientId)) {
    const byId = await SalonClient.findOne({
      _id: options.clientId,
      tenantId: tenantScope,
    });
    if (byId) return byId;
  }

  const cleanPhone = normalizeSalonCustomerPhone(options.phone);
  if (!cleanPhone) return null;

  const digits = cleanPhone.replace(/[^0-9]/g, '');
  const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;

  const phoneOr = [
    { phone: cleanPhone },
    { phone: digits },
    { phone: `+${digits}` },
    ...(tail10 ? [{ phone: { $regex: `${tail10}$` } }] : []),
  ];

  if (options.branchId && options.branchId !== 'all') {
    const branchMatch = await SalonClient.findOne({
      tenantId: tenantScope,
      ...branchFilter,
      $or: phoneOr,
    });
    if (branchMatch) return branchMatch;
  }

  return SalonClient.findOne({
    tenantId: tenantScope,
    $or: phoneOr,
  });
}

/**
 * Bi-directional mirror: syncs a `SalonClient` record into the core messaging `Customer` collection
 * by normalized E.164 phone and resolved Mongo tenantId.
 */
export async function syncSalonClientToCustomer(
  client: ISalonClient | any,
  options: {
    createIfMissing?: boolean;
    syncTagsReplace?: boolean;
    skipBroadcast?: boolean;
    branchId?: string;
  } = {}
): Promise<ICustomer | null> {
  if (!client) return null;
  const tenantRaw = String(client.tenantId || '').trim();
  const { mongoTenantId } = await resolveMongoTenantId(tenantRaw);
  if (!mongoTenantId || !mongoose.Types.ObjectId.isValid(mongoTenantId)) return null;
  const tenantObjId = new mongoose.Types.ObjectId(mongoTenantId);

  const cleanPhone = normalizeSalonCustomerPhone(client.phone);
  if (!cleanPhone) return null;

  const clientIdStr = client._id ? String(client._id) : undefined;
  let customer = await findCustomerByPhoneOrIdForSalon(mongoTenantId, {
    salonClientId: clientIdStr,
    phone: cleanPhone,
    includeDeleted: options.createIfMissing !== false,
  });

  const clientTags = normalizeTagsList(client.tags || []);
  const displayName = String(client.name || '').trim();
  const normalizedEmail = client.email ? String(client.email).trim().toLowerCase() : undefined;

  if (!customer) {
    if (options.createIfMissing === false) return null;
    customer = new Customer({
      tenantId: tenantObjId,
      name: displayName || cleanPhone,
      phone: cleanPhone,
      email: normalizedEmail || undefined,
      chatStatus: 'open',
      leadStage: Number(client.totalVisits || 0) > 1 ? 'repeat_client' : 'new_lead',
      tags: clientTags,
      lastInteraction: client.lastVisit ? new Date(client.lastVisit) : new Date(),
      slaBreached: false,
      optOut: false,
      customFields: new Map(),
    });
  } else {
    if (customer.isDeleted) {
      customer.isDeleted = false;
      customer.deletedAt = undefined;
    }
    if (displayName && displayName !== cleanPhone) {
      customer.name = displayName;
    } else if (!customer.name || !String(customer.name).trim()) {
      customer.name = displayName || cleanPhone;
    }
    if (customer.phone !== cleanPhone && cleanPhone.length >= 8) {
      // Avoid duplicate unique index conflict if another Customer already owns cleanPhone
      const conflicting = await Customer.findOne({
        tenantId: tenantObjId,
        phone: cleanPhone,
        _id: { $ne: customer._id },
      })
        .select('_id')
        .lean();
      if (!conflicting) {
        customer.phone = cleanPhone;
      }
    }
    if (normalizedEmail) {
      customer.email = normalizedEmail;
    } else if (client.email === undefined || client.email === null || client.email === '') {
      customer.email = undefined;
    }
    if (options.syncTagsReplace) {
      customer.tags = clientTags;
    } else if (clientTags.length > 0) {
      customer.tags = normalizeTagsList([...(customer.tags || []), ...clientTags]);
    }
  }

  const cf = ensureCustomerCustomFieldsMap(customer);
  cf.set('vertical', 'salon');
  if (clientIdStr) cf.set('salonClientId', clientIdStr);
  const resolvedBranchId = client.branchId || options.branchId
    ? normalizeSalonBranchId(String(client.branchId || options.branchId))
    : '';
  if (resolvedBranchId) {
    cf.set('branchId', resolvedBranchId);
  }
  if (!customer.lastChannelPhoneNumberId && resolvedBranchId) {
    try {
      const tenantDoc = await Tenant.findById(mongoTenantId).select('channels').lean();
      const chList = Array.isArray((tenantDoc as any)?.channels) ? (tenantDoc as any).channels : [];
      const matchedCh =
        chList.find((ch: any) => ch.branchId && String(ch.branchId) === resolvedBranchId) ||
        (resolvedBranchId === 'main'
          ? chList.find((ch: any) => Boolean(ch.isDefault)) || chList[0]
          : undefined);
      if (matchedCh?.phoneNumberId) {
        customer.lastChannelPhoneNumberId = String(matchedCh.phoneNumberId);
        if (!customer.channelLabel && matchedCh.label) {
          customer.channelLabel = String(matchedCh.label);
        }
      }
    } catch {
      // Non-fatal channel tag lookup
    }
  }
  if (client.segment) cf.set('segment', String(client.segment));
  if (client.membershipTier) cf.set('membershipTier', String(client.membershipTier));
  if (client.preferredStylist) cf.set('preferredStylist', String(client.preferredStylist));
  else cf.delete('preferredStylist');
  if (client.colorFormulaNotes) cf.set('colorFormula', String(client.colorFormulaNotes));
  else cf.delete('colorFormula');
  if (client.dateOfBirth) cf.set('dateOfBirth', String(client.dateOfBirth));
  else cf.delete('dateOfBirth');
  if (client.anniversaryDate) cf.set('anniversaryDate', String(client.anniversaryDate));
  else cf.delete('anniversaryDate');
  if (client.referralSource) cf.set('referralSource', String(client.referralSource));
  else cf.delete('referralSource');
  if (client.patchTestAlert) cf.set('patchTestAlert', String(client.patchTestAlert));
  else cf.delete('patchTestAlert');
  if (client.generalNotes) cf.set('generalNotes', String(client.generalNotes));
  else cf.delete('generalNotes');
  cf.set('loyaltyPoints', Number(client.loyaltyPoints || 0));
  cf.set('walletBalance', Number(client.walletBalance || 0));
  cf.set('totalVisits', Number(client.totalVisits || 0));
  cf.set('totalSpent', Number(client.totalSpent || 0));

  await customer.save();

  if (!options.skipBroadcast) {
    await broadcastRealtimeEvent(mongoTenantId, 'customer:updated', {
      customerId: customer._id.toString(),
      customer,
    }).catch(() => {});
  }

  return customer;
}

/**
 * Bi-directional mirror: syncs a core `Customer` record back into `SalonClient`
 * for Salon workspaces by normalized E.164 phone and `tenantId`.
 */
export async function syncCustomerToSalonClient(
  customer: ICustomer | any,
  options: {
    branchId?: string;
    createIfMissing?: boolean;
    syncTagsReplace?: boolean;
    skipBroadcast?: boolean;
  } = {}
): Promise<ISalonClient | null> {
  if (!customer) return null;
  const tenantRaw = String(customer.tenantId || '').trim();
  const { mongoTenantId } = await resolveMongoTenantId(tenantRaw);
  const resolvedTenantId = mongoTenantId || tenantRaw;
  if (!resolvedTenantId) return null;

  const cleanPhone = normalizeSalonCustomerPhone(customer.phone);
  if (!cleanPhone) return null;

  const existingClientId = getCustomFieldValue(customer, 'salonClientId');
  const branchId = normalizeSalonBranchId(
    options.branchId || getCustomFieldValue(customer, 'branchId') || 'main'
  );

  let salonClient = await findSalonClientByPhoneOrId(resolvedTenantId, {
    clientId: existingClientId ? String(existingClientId) : undefined,
    phone: cleanPhone,
    branchId,
  });

  const normalizedTags = normalizeTagsList(customer.tags || []);
  const custName = String(customer.name || '').trim();
  const isCustNamePhoneFallback =
    !custName || custName.replace(/[^0-9]/g, '') === cleanPhone.replace(/[^0-9]/g, '');

  if (salonClient) {
    if (custName && (!isCustNamePhoneFallback || !salonClient.name || !salonClient.name.trim())) {
      salonClient.name = custName;
    }
    if (customer.email) {
      salonClient.email = String(customer.email).trim().toLowerCase();
    }
    if (cleanPhone && salonClient.phone !== cleanPhone) {
      salonClient.phone = cleanPhone;
    }
    if (options.syncTagsReplace) {
      salonClient.tags = normalizedTags;
    } else if (normalizedTags.length > 0) {
      salonClient.tags = normalizeTagsList([...(salonClient.tags || []), ...normalizedTags]);
    }
    await salonClient.save();
  } else {
    if (options.createIfMissing === false) return null;
    salonClient = await SalonClient.create({
      tenantId: resolvedTenantId,
      branchId,
      name: custName || cleanPhone,
      phone: cleanPhone,
      email: customer.email ? String(customer.email).trim().toLowerCase() : undefined,
      segment: 'New',
      membershipTier: 'None',
      loyaltyPoints: 0,
      walletBalance: 0,
      totalVisits: 0,
      totalSpent: 0,
      tags: normalizedTags.length > 0 ? normalizedTags : ['WhatsApp Contact'],
    });
  }

  if (!salonClient) return null;

  const cf = ensureCustomerCustomFieldsMap(customer);
  let custDirty = false;
  if (cf.get('salonClientId') !== salonClient._id.toString()) {
    cf.set('salonClientId', salonClient._id.toString());
    custDirty = true;
  }
  if (!cf.get('vertical')) {
    cf.set('vertical', 'salon');
    custDirty = true;
  }
  if (custDirty && typeof customer.save === 'function') {
    await customer.save().catch(() => {});
  }

  if (!options.skipBroadcast) {
    await broadcastRealtimeEvent(resolvedTenantId, 'salon:clients_updated', {
      clientId: salonClient._id.toString(),
    }).catch(() => {});
  }

  return salonClient;
}

/**
 * Merges secondary `SalonClient` records linked to merged secondary `Customer` documents
 * into the primary `SalonClient`, preserving LTV, visits, loyalty points, wallet, packages, and treatment history.
 */
export async function mergeSalonClientsForCustomerMerge(
  tenantId: string,
  primaryCustomer: ICustomer,
  secondaryCustomers: ICustomer[]
): Promise<ISalonClient | null> {
  const tenantScope = await getTenantQueryValue(tenantId);
  const primaryClient = await syncCustomerToSalonClient(primaryCustomer, {
    createIfMissing: false,
    skipBroadcast: true,
  });

  const secondaryClients: ISalonClient[] = [];
  for (const sec of secondaryCustomers) {
    const sc = await findSalonClientByPhoneOrId(tenantId, {
      clientId: getCustomFieldValue(sec, 'salonClientId')
        ? String(getCustomFieldValue(sec, 'salonClientId'))
        : undefined,
      phone: sec.phone,
    });
    if (sc && (!primaryClient || sc._id.toString() !== primaryClient._id.toString())) {
      secondaryClients.push(sc);
    }
  }

  if (!primaryClient && secondaryClients.length === 0) {
    return null;
  }

  let survivor = primaryClient;
  if (!survivor && secondaryClients.length > 0) {
    survivor = secondaryClients.shift()!;
    survivor.phone = normalizeSalonCustomerPhone(primaryCustomer.phone) || survivor.phone;
    if (primaryCustomer.name) survivor.name = primaryCustomer.name;
    if (primaryCustomer.email) survivor.email = primaryCustomer.email;
  }
  if (!survivor) return null;

  const tagSet = new Set<string>(survivor.tags || []);
  const packages = Array.isArray(survivor.packages) ? [...survivor.packages] : [];
  const treatmentHistory = Array.isArray(survivor.treatmentHistory) ? [...survivor.treatmentHistory] : [];

  for (const secClient of secondaryClients) {
    survivor.totalVisits = Number(survivor.totalVisits || 0) + Number(secClient.totalVisits || 0);
    survivor.totalSpent = Math.round((Number(survivor.totalSpent || 0) + Number(secClient.totalSpent || 0)) * 100) / 100;
    survivor.loyaltyPoints = Number(survivor.loyaltyPoints || 0) + Number(secClient.loyaltyPoints || 0);
    survivor.walletBalance = Math.round((Number(survivor.walletBalance || 0) + Number(secClient.walletBalance || 0)) * 100) / 100;
    if (!survivor.email && secClient.email) survivor.email = secClient.email;
    if (!survivor.preferredStylist && secClient.preferredStylist) survivor.preferredStylist = secClient.preferredStylist;
    if (!survivor.colorFormulaNotes && secClient.colorFormulaNotes) survivor.colorFormulaNotes = secClient.colorFormulaNotes;
    if (!survivor.patchTestAlert && secClient.patchTestAlert) survivor.patchTestAlert = secClient.patchTestAlert;
    if (secClient.lastVisit && (!survivor.lastVisit || new Date(secClient.lastVisit) > new Date(survivor.lastVisit))) {
      survivor.lastVisit = secClient.lastVisit;
    }
    for (const t of secClient.tags || []) tagSet.add(t);
    for (const p of secClient.packages || []) packages.push(p);
    for (const h of secClient.treatmentHistory || []) treatmentHistory.push(h);
  }

  survivor.tags = normalizeTagsList(Array.from(tagSet));
  survivor.packages = packages;
  survivor.treatmentHistory = treatmentHistory.sort(
    (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
  );
  await survivor.save();

  if (secondaryClients.length > 0) {
    await SalonClient.deleteMany({
      tenantId: tenantScope,
      _id: { $in: secondaryClients.map((s) => s._id) },
    });
  }

  const cf = ensureCustomerCustomFieldsMap(primaryCustomer);
  cf.set('salonClientId', survivor._id.toString());
  cf.set('vertical', 'salon');
  await primaryCustomer.save().catch(() => {});

  return survivor;
}

/**
 * Resolves whether SalonClient mirroring should run for a tenant/vertical request.
 */
export async function isSalonCustomerSyncTenant(
  tenantId: string,
  verticalHint?: unknown
): Promise<boolean> {
  const hint = typeof verticalHint === 'string' ? verticalHint.trim().toLowerCase() : '';
  if (hint === 'salon') return true;
  if (hint && hint !== 'all' && hint !== 'general') return false;
  if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) return false;
  const tenant: any = await Tenant.findById(tenantId).select('vertical slug').lean().catch(() => null);
  return tenant?.vertical === 'salon';
}
