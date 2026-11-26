import mongoose from 'mongoose';
import Tenant from '../tenant/Tenant';
import Customer, { ICustomer } from '../messaging/Customer';
import Message, { IMessage } from '../messaging/Message';
import RealEstateLead, { IRealEstateLead } from '../../models/real_estate/RealEstateLead';
import { ICallRecord } from '../../models/telephony/CallRecord';
import { broadcastRealtimeEvent } from '../events/pusherService';

export interface StaffAssigneeCandidate {
  id?: string;
  name: string;
  isOnline?: boolean;
}

/**
 * Atomically allocates `count` staff assignments from `roster` using a persistent
 * per-tenant MongoDB cursor (`settings.developerRoundRobinCursor`), guaranteeing
 * fair rotation across consecutive single-lead and batch promotions even under concurrency.
 */
export async function allocateRoundRobinStaff(
  tenantId: string,
  roster: StaffAssigneeCandidate[],
  count: number,
  options: { onlineOnly?: boolean } = {}
): Promise<StaffAssigneeCandidate[]> {
  if (!Array.isArray(roster) || roster.length === 0 || count <= 0) return [];

  const onlineCandidates = options.onlineOnly
    ? roster.filter((s) => Boolean(s.isOnline))
    : [];
  const pool = onlineCandidates.length > 0 ? onlineCandidates : roster;

  let startIndex = 0;
  if (mongoose.Types.ObjectId.isValid(tenantId)) {
    const prevTenant = await Tenant.findByIdAndUpdate(
      tenantId,
      { $inc: { 'settings.developerRoundRobinCursor': count } },
      { new: false, select: 'settings.developerRoundRobinCursor' }
    ).lean();
    startIndex = Math.max(0, Number(prevTenant?.settings?.developerRoundRobinCursor || 0));
  }

  return Array.from({ length: count }, (_, idx) => pool[(startIndex + idx) % pool.length]);
}

const VALID_LEAD_STAGES = new Set([
  'New',
  'Contacted',
  'Site Visit Scheduled',
  'Visited',
  'Negotiation',
  'Booked',
  'Lost'
]);

export function normalizeClientPhone(rawPhone?: string | null): string {
  const trimmed = String(rawPhone || '').trim();
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (trimmed.startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}

export function normalizeSegmentsList(input: unknown): string[] {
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

export function formatBudgetCompact(min?: number, max?: number, currency: string = 'INR'): string {
  const fmt = (val: number) => {
    if (!val || val <= 0) return '';
    if (currency === 'AED') {
      if (val >= 1_000_000) return `AED ${(val / 1_000_000).toFixed(2)}M`;
      if (val >= 1_000) return `AED ${(val / 1_000).toFixed(0)}K`;
      return `AED ${Math.round(val)}`;
    }
    if (val >= 10_000_000) return `₹${(val / 10_000_000).toFixed(2)} Cr`;
    if (val >= 100_000) return `₹${(val / 100_000).toFixed(1)} L`;
    return `₹${Math.round(val).toLocaleString('en-IN')}`;
  };
  const lo = fmt(Number(min || 0));
  const hi = fmt(Number(max || 0));
  if (lo && hi && lo !== hi) return `${lo} - ${hi}`;
  return hi || lo || '';
}

export function mapLeadStageToCustomerStage(stage?: string): string {
  switch (stage) {
    case 'Contacted':
      return 'contacted';
    case 'Site Visit Scheduled':
      return 'site_visit_booked';
    case 'Visited':
      return 'qualified';
    case 'Negotiation':
      return 'negotiation';
    case 'Booked':
      return 'closed_won';
    case 'Lost':
      return 'lost';
    case 'New':
    default:
      return 'new_lead';
  }
}

export function mapCustomerStageToLeadStage(stage?: string): IRealEstateLead['stage'] | undefined {
  if (!stage) return undefined;
  const s = stage.trim();
  if (VALID_LEAD_STAGES.has(s)) return s as IRealEstateLead['stage'];
  switch (s.toLowerCase()) {
    case 'contacted':
      return 'Contacted';
    case 'qualified':
      return 'Contacted';
    case 'appointment_scheduled':
    case 'site_visit_booked':
      return 'Site Visit Scheduled';
    case 'negotiation':
      return 'Negotiation';
    case 'closed_won':
      return 'Booked';
    case 'unresponsive':
    case 'lost':
      return 'Lost';
    default:
      return undefined;
  }
}

export async function findCustomerByPhoneOrId(
  tenantId: string,
  options: { customerId?: string; phone?: string; includeDeleted?: boolean }
): Promise<ICustomer | null> {
  if (!mongoose.Types.ObjectId.isValid(tenantId)) return null;
  const tenantObjId = new mongoose.Types.ObjectId(tenantId);
  const deletedFilter = options.includeDeleted ? {} : { isDeleted: { $ne: true } };

  if (options.customerId && mongoose.Types.ObjectId.isValid(options.customerId)) {
    const byId = await Customer.findOne({
      _id: options.customerId,
      tenantId: tenantObjId,
      ...deletedFilter
    });
    if (byId) return byId;
  }

  const cleanPhone = normalizeClientPhone(options.phone);
  if (!cleanPhone) return null;

  const digits = cleanPhone.replace(/[^0-9]/g, '');
  const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;

  let customer = await Customer.findOne({ tenantId: tenantObjId, phone: cleanPhone, ...deletedFilter });
  if (!customer && digits) {
    customer = await Customer.findOne({
      tenantId: tenantObjId,
      ...deletedFilter,
      $or: [{ phone: digits }, { phone: `+${digits}` }, { phone: { $regex: `${tail10}$` } }]
    });
  }
  return customer;
}

export async function syncDeveloperLeadToCustomer(
  lead: IRealEstateLead,
  options: { createIfMissing?: boolean; syncTagsReplace?: boolean; skipBroadcast?: boolean } = {}
): Promise<ICustomer | null> {
  const tenantIdStr = String(lead.tenantId);
  if (!mongoose.Types.ObjectId.isValid(tenantIdStr)) return null;
  const tenantObjId = new mongoose.Types.ObjectId(tenantIdStr);

  const cleanPhone = normalizeClientPhone(lead.phone);
  if (!cleanPhone) return null;

  // Only include soft-deleted contacts when explicitly creating/restoring (`createIfMissing !== false`)
  let customer = await findCustomerByPhoneOrId(tenantIdStr, {
    customerId: lead.customerId,
    phone: cleanPhone,
    includeDeleted: options.createIfMissing !== false
  });

  const leadSegments = normalizeSegmentsList(lead.segments || []);

  if (!customer) {
    if (options.createIfMissing === false) return null;
    customer = new Customer({
      tenantId: tenantObjId,
      name: (lead.name || lead.fullName || 'Client').trim(),
      phone: cleanPhone,
      email: lead.email || undefined,
      chatStatus: 'open',
      leadStage: mapLeadStageToCustomerStage(lead.stage),
      tags: leadSegments,
      lastInteraction: new Date(),
      slaBreached: false,
      optOut: false,
      customFields: new Map()
    });
  } else {
    if (customer.isDeleted) {
      customer.isDeleted = false;
      customer.deletedAt = undefined;
    }
    const leadDisplayName = (lead.name || lead.fullName || '').trim();
    if (leadDisplayName) {
      customer.name = leadDisplayName;
    }
    if (lead.email) {
      customer.email = lead.email.trim().toLowerCase();
    }
    customer.leadStage = mapLeadStageToCustomerStage(lead.stage);

    if (options.syncTagsReplace) {
      customer.tags = leadSegments;
    } else if (leadSegments.length > 0) {
      customer.tags = normalizeSegmentsList([...(customer.tags || []), ...leadSegments]);
    }
  }

  if (lead.assignedAgentId && mongoose.Types.ObjectId.isValid(lead.assignedAgentId)) {
    customer.assignedTo = new mongoose.Types.ObjectId(lead.assignedAgentId);
  } else if (lead.assignedAgentId === '') {
    customer.assignedTo = undefined;
  }

  if (!customer.customFields || !(customer.customFields instanceof Map)) {
    const existingObj =
      customer.customFields && typeof customer.customFields === 'object'
        ? Object.entries(customer.customFields as any)
        : [];
    customer.customFields = new Map(existingObj);
  }

  const budgetText = formatBudgetCompact(lead.budgetMin, lead.budgetMax, lead.currency);
  customer.customFields.set('vertical', lead.vertical || 'developer_os');
  customer.customFields.set('leadId', lead._id.toString());
  customer.customFields.set('recordType', lead.recordType || 'lead');
  if (lead.interestedProject) customer.customFields.set('interestedProject', lead.interestedProject);
  if (budgetText) customer.customFields.set('budgetRange', budgetText);
  if (lead.assignedAgentName) {
    customer.customFields.set('assignedStaffName', lead.assignedAgentName);
  } else {
    customer.customFields.delete('assignedStaffName');
  }
  if (lead.source) customer.customFields.set('source', lead.source);
  if (lead.stage) customer.customFields.set('stage', lead.stage);
  if (lead.batchName) customer.customFields.set('batchName', lead.batchName);
  if (lead.lastCallSummary) customer.customFields.set('lastCallSummary', lead.lastCallSummary);
  if (lead.lastCallMode) customer.customFields.set('lastCallMode', lead.lastCallMode);
  if (lead.lastCallOutcome) customer.customFields.set('lastCallOutcome', lead.lastCallOutcome);

  await customer.save();

  const custIdStr = customer._id.toString();
  if (lead.customerId !== custIdStr) {
    lead.customerId = custIdStr;
    await lead.save();
  }

  if (!options.skipBroadcast) {
    await broadcastRealtimeEvent(tenantIdStr, 'customer:updated', {
      customerId: custIdStr,
      customer
    });
  }

  return customer;
}

/**
 * Bi-directional mirror: ensures a Contacts (`Customer`) record for `developer_os` or `broker_os`
 * exists in the Universal Clients Database (`RealEstateLead`) for that vertical.
 */
export async function syncCustomerToDeveloperDatabase(
  customer: ICustomer,
  options: { batchName?: string; vertical?: 'developer_os' | 'broker_os' } = {}
): Promise<IRealEstateLead | null> {
  const tenantIdStr = String(customer.tenantId);
  const cleanPhone = normalizeClientPhone(customer.phone);
  if (!cleanPhone) return null;

  const custVertRaw =
    customer.customFields instanceof Map
      ? customer.customFields.get('vertical')
      : (customer.customFields as any)?.vertical;
  const targetVertical: 'developer_os' | 'broker_os' =
    options.vertical === 'broker_os' || custVertRaw === 'broker_os' ? 'broker_os' : 'developer_os';
  const verticalMatch =
    targetVertical === 'broker_os'
      ? { vertical: 'broker_os' }
      : { $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] };

  const existingLeadId =
    customer.customFields instanceof Map
      ? customer.customFields.get('leadId')
      : (customer.customFields as any)?.leadId;

  let lead: IRealEstateLead | null = null;
  if (existingLeadId && mongoose.Types.ObjectId.isValid(String(existingLeadId))) {
    lead = await RealEstateLead.findOne({ _id: existingLeadId, tenantId: tenantIdStr, ...verticalMatch });
  }
  if (!lead) {
    lead = await RealEstateLead.findOne({
      tenantId: tenantIdStr,
      customerId: customer._id.toString(),
      ...verticalMatch
    });
  }
  if (!lead) {
    const digits = cleanPhone.replace(/[^0-9]/g, '');
    const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;
    lead = await RealEstateLead.findOne({
      tenantId: tenantIdStr,
      ...verticalMatch,
      $and: [
        {
          $or: [
            { phone: cleanPhone },
            { phone: digits },
            ...(tail10 ? [{ phone: { $regex: `${tail10}$` } }] : [])
          ]
        }
      ]
    });
  }

  const normalizedTags = normalizeSegmentsList(customer.tags || []);
  if (lead) {
    if (customer.name) {
      lead.name = customer.name;
      lead.fullName = customer.name;
    }
    if (customer.email) lead.email = customer.email;
    lead.customerId = customer._id.toString();
    lead.segments = normalizeSegmentsList([...(lead.segments || []), ...normalizedTags]);
    await lead.save();
  } else {
    const country: 'AE' | 'IN' = cleanPhone.startsWith('+971') ? 'AE' : 'IN';
    lead = await RealEstateLead.create({
      tenantId: tenantIdStr,
      vertical: targetVertical,
      recordType: 'database',
      customerId: customer._id.toString(),
      batchId: 'CONTACTS-SYNC',
      batchName: options.batchName || 'Contacts Sync',
      segments: normalizedTags,
      name: (customer.name || cleanPhone).trim(),
      fullName: (customer.name || cleanPhone).trim(),
      phone: cleanPhone,
      email: customer.email || undefined,
      country,
      currency: country === 'AE' ? 'AED' : 'INR',
      source: 'Database Import',
      stage: 'New',
      rating: 'Warm',
      score: 55,
      slaStatus: 'healthy'
    });
  }

  if (!lead) return null;

  if (!customer.customFields || !(customer.customFields instanceof Map)) {
    const existingObj =
      customer.customFields && typeof customer.customFields === 'object'
        ? Object.entries(customer.customFields as any)
        : [];
    customer.customFields = new Map(existingObj);
  }
  let custDirty = false;
  if (customer.customFields.get('vertical') !== targetVertical) {
    customer.customFields.set('vertical', targetVertical);
    custDirty = true;
  }
  if (customer.customFields.get('leadId') !== lead._id.toString()) {
    customer.customFields.set('leadId', lead._id.toString());
    custDirty = true;
  }
  if (!customer.customFields.get('recordType')) {
    customer.customFields.set('recordType', lead.recordType || 'database');
    custDirty = true;
  }
  if (custDirty) {
    await customer.save();
  }

  return lead;
}

/**
 * One-way cascade: deleting a client from Developer Database also soft-deletes
 * the corresponding Contact (`Customer`) and its messages so it is removed from Contacts.
 */
export async function softDeleteLinkedContactsForLeads(
  tenantId: string,
  leads: Array<{ customerId?: string; phone?: string }>
): Promise<number> {
  if (!mongoose.Types.ObjectId.isValid(tenantId) || leads.length === 0) return 0;
  const tenantObjId = new mongoose.Types.ObjectId(tenantId);

  const custIds: mongoose.Types.ObjectId[] = [];
  const phones: string[] = [];
  for (const l of leads) {
    if (l.customerId && mongoose.Types.ObjectId.isValid(String(l.customerId))) {
      custIds.push(new mongoose.Types.ObjectId(String(l.customerId)));
    }
    const norm = normalizeClientPhone(l.phone);
    if (norm) phones.push(norm);
  }

  const orClauses: any[] = [];
  if (custIds.length > 0) orClauses.push({ _id: { $in: custIds } });
  if (phones.length > 0) orClauses.push({ phone: { $in: phones } });
  if (orClauses.length === 0) return 0;

  const matched = await Customer.find({
    tenantId: tenantObjId,
    isDeleted: { $ne: true },
    $or: orClauses
  })
    .select('_id')
    .lean();

  if (matched.length === 0) return 0;

  const matchedIds = matched.map((c: any) => c._id);
  const now = new Date();
  await Customer.updateMany(
    { _id: { $in: matchedIds }, tenantId: tenantObjId },
    { $set: { isDeleted: true, deletedAt: now } }
  );
  await Message.updateMany(
    { customerId: { $in: matchedIds }, tenantId: tenantObjId, isDeleted: { $ne: true } },
    { $set: { isDeleted: true, deletedAt: now } }
  );
  await broadcastRealtimeEvent(tenantId, 'customer:deleted', {
    bulk: matchedIds.length > 1,
    customerIds: matchedIds.map(String)
  });

  return matchedIds.length;
}

/**
 * Reconciles active Contacts (`Customer`) -> Universal Database (`RealEstateLead`):
 * 1. Mirrors any active `developer_os` Contacts not yet in Universal Database into `RealEstateLead`.
 * 2. Links `customerId` if an active Contact matches by phone, and clears stale `customerId`
 *    if the Contact was deleted from Contacts (NEVER auto-resurrecting deleted Contacts).
 * 3. Returns lookup sets of active Contact IDs and normalized phones so callers can compute
 *    exact `inContacts: boolean` without extra queries.
 */
export async function syncUnlinkedContactsToDeveloperDatabase(
  tenantId: string,
  targetVertical: 'developer_os' | 'broker_os' = 'developer_os'
): Promise<{
  activeCustomerIds: Set<string>;
  activePhones: Set<string>;
}> {
  const activeCustomerIds = new Set<string>();
  const activePhones = new Set<string>();
  if (!mongoose.Types.ObjectId.isValid(tenantId)) {
    return { activeCustomerIds, activePhones };
  }
  const tenantObjId = new mongoose.Types.ObjectId(tenantId);
  const verticalMatch =
    targetVertical === 'broker_os'
      ? { vertical: 'broker_os' }
      : { $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] };

  const [activeCustomers, devLeads] = await Promise.all([
    Customer.find({
      tenantId: tenantObjId,
      isDeleted: { $ne: true }
    }),
    RealEstateLead.find({
      tenantId,
      ...verticalMatch
    })
  ]);

  const activePhoneToCustId = new Map<string, string>();
  const devActiveCustomers: ICustomer[] = [];
  for (const c of activeCustomers) {
    const cid = c._id.toString();
    activeCustomerIds.add(cid);
    const norm = normalizeClientPhone(c.phone);
    if (norm) {
      activePhones.add(norm);
      activePhoneToCustId.set(norm, cid);
    }
    const vert =
      c.customFields instanceof Map
        ? c.customFields.get('vertical')
        : (c.customFields as any)?.vertical;
    if (vert === targetVertical) {
      devActiveCustomers.push(c);
    }
  }

  const leadByCustId = new Set<string>();
  const leadByPhone = new Set<string>();
  const staleLinkIds: any[] = [];
  const relinkOps: any[] = [];

  for (const l of devLeads) {
    const norm = normalizeClientPhone(l.phone);
    if (norm) leadByPhone.add(norm);
    if (l.customerId) {
      if (activeCustomerIds.has(String(l.customerId))) {
        leadByCustId.add(String(l.customerId));
      } else {
        // Contact was deleted from Contacts: clear stale pointer but keep Database row intact!
        staleLinkIds.push(l._id);
      }
    } else if (norm && activePhoneToCustId.has(norm)) {
      const matchedCid = activePhoneToCustId.get(norm)!;
      leadByCustId.add(matchedCid);
      relinkOps.push({
        updateOne: {
          filter: { _id: l._id },
          update: { $set: { customerId: matchedCid } }
        }
      });
    }
  }

  if (staleLinkIds.length > 0) {
    await RealEstateLead.updateMany(
      { _id: { $in: staleLinkIds } },
      { $unset: { customerId: 1 } }
    ).catch(() => {});
  }
  if (relinkOps.length > 0) {
    await RealEstateLead.bulkWrite(relinkOps, { ordered: false }).catch(() => {});
  }

  // Pull active Contacts for this vertical that don't yet exist in Universal Database
  const unlinkedCustomers = devActiveCustomers.filter((c) => {
    const cid = c._id.toString();
    const norm = normalizeClientPhone(c.phone);
    return !leadByCustId.has(cid) && (!norm || !leadByPhone.has(norm));
  });
  for (let i = 0; i < unlinkedCustomers.length; i += 20) {
    await Promise.all(
      unlinkedCustomers
        .slice(i, i + 20)
        .map((c) =>
          syncCustomerToDeveloperDatabase(c, {
            batchName: 'Contacts Sync',
            vertical: targetVertical
          }).catch(() => null)
        )
    );
  }

  return { activeCustomerIds, activePhones };
}

export function formatDurationShort(seconds?: number): string {
  const s = Math.max(0, Math.round(Number(seconds || 0)));
  if (s === 0) return '0s';
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins === 0) return `${rem}s`;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export function formatCallNoteContent(call: ICallRecord): string {
  const modeLabel = call.mode === 'twilio' ? 'Twilio Call' : 'Manual Call';
  const dur = formatDurationShort(call.durationSeconds);
  const outcome = call.outcome || call.status || 'completed';
  const parts: string[] = [`[${modeLabel} · ${dur} · ${outcome} · ${call.sentiment}]`];

  if (call.summary) {
    parts.push(`Summary: ${call.summary}`);
  } else if (call.summaryBullets && call.summaryBullets.length > 0) {
    parts.push(`Summary: ${call.summaryBullets.join('; ')}`);
  }

  if (call.actionItems && call.actionItems.length > 0) {
    parts.push(`Action Items: ${call.actionItems.join('; ')}`);
  }

  if (call.transcript) {
    const preview = call.transcript.length > 360 ? `${call.transcript.slice(0, 360)}...` : call.transcript;
    parts.push(`Transcript: "${preview}"`);
  }

  return parts.join('\n');
}

export async function appendCallToLeadAndChat(params: {
  tenantId: string;
  callRecord: ICallRecord;
  lead?: IRealEstateLead | null;
  customer?: ICustomer | null;
  applyStage?: string;
  addSegments?: string[];
  nextFollowUpAt?: Date;
}): Promise<{ lead: IRealEstateLead | null; customer: ICustomer | null; message: IMessage | null }> {
  const { tenantId, callRecord } = params;
  const cleanPhone = normalizeClientPhone(callRecord.phone);

  let lead = params.lead || null;
  if (!lead && callRecord.leadId && mongoose.Types.ObjectId.isValid(callRecord.leadId.toString())) {
    lead = await RealEstateLead.findOne({ _id: callRecord.leadId, tenantId });
  }
  if (!lead && cleanPhone) {
    const digits = cleanPhone.replace(/[^0-9]/g, '');
    const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;
    lead = await RealEstateLead.findOne({
      tenantId,
      $or: [{ phone: cleanPhone }, { phone: digits }, { phone: { $regex: `${tail10}$` } }]
    }).sort({ updatedAt: -1 });
  }

  const isFirstSyncForCall = !callRecord.chatMessageId;
  const resolvedStage = mapCustomerStageToLeadStage(params.applyStage || callRecord.suggestedStage);
  const mergedSegments = normalizeSegmentsList([
    ...(lead?.segments || []),
    ...(params.addSegments || []),
    ...(callRecord.suggestedSegments || [])
  ]);

  if (lead) {
    lead.lastContactedAt = new Date();
    lead.lastCallAt = callRecord.createdAt || new Date();
    lead.lastCallMode = callRecord.mode;
    lead.lastCallOutcome = callRecord.outcome || callRecord.status;
    lead.lastCallSummary =
      callRecord.summary ||
      (callRecord.summaryBullets && callRecord.summaryBullets[0]) ||
      lead.lastCallSummary ||
      '';
    lead.lastCallSentiment = callRecord.sentiment;
    lead.slaStatus = 'healthy';
    if (!lead.firstCallAt) {
      const firstTs = callRecord.createdAt ? new Date(callRecord.createdAt) : new Date();
      lead.firstCallAt = firstTs;
      const createdTs = lead.createdAt ? new Date(lead.createdAt).getTime() : firstTs.getTime();
      lead.firstCallTatMinutes = Math.max(0, Math.round((firstTs.getTime() - createdTs) / 60000));
    }
    if (isFirstSyncForCall) {
      lead.callCount = Number(lead.callCount || 0) + 1;
    }
    if (mergedSegments.length > 0) {
      lead.segments = mergedSegments;
    }
    if (resolvedStage && lead.stage !== 'Booked') {
      lead.stage = resolvedStage;
    }
    if (params.nextFollowUpAt) {
      lead.nextFollowUpAt = params.nextFollowUpAt;
    }

    const actorLabel =
      callRecord.agentName || (callRecord.mode === 'twilio' ? 'Twilio Voice AI' : 'Sales Desk');
    const summaryText =
      callRecord.summary ||
      (callRecord.summaryBullets && callRecord.summaryBullets.join('; ')) ||
      `${callRecord.mode === 'twilio' ? 'Twilio' : 'Manual'} call logged (${callRecord.outcome || callRecord.status})`;

    lead.activities = lead.activities || [];
    if (isFirstSyncForCall) {
      lead.activities.push({
        type: 'Call',
        summary: `${callRecord.mode === 'twilio' ? 'Twilio' : 'Manual'} Call (${formatDurationShort(
          callRecord.durationSeconds
        )}): ${summaryText}`.slice(0, 500),
        actor: actorLabel,
        createdAt: new Date()
      });
    } else if (lead.activities.length > 0) {
      const lastCallAct = [...lead.activities].reverse().find((a) => a.type === 'Call');
      if (lastCallAct) {
        lastCallAct.summary = `${callRecord.mode === 'twilio' ? 'Twilio' : 'Manual'} Call (${formatDurationShort(
          callRecord.durationSeconds
        )}): ${summaryText}`.slice(0, 500);
      }
    }

    await lead.save();
  }

  let customer = params.customer || null;
  if (lead) {
    customer = await syncDeveloperLeadToCustomer(lead, {
      createIfMissing: true,
      syncTagsReplace: false
    });
  } else if (!customer) {
    customer = await findCustomerByPhoneOrId(tenantId, {
      customerId: callRecord.customerId ? callRecord.customerId.toString() : undefined,
      phone: cleanPhone
    });
    if (!customer && cleanPhone && mongoose.Types.ObjectId.isValid(tenantId)) {
      customer = await Customer.create({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        name: callRecord.contactName || cleanPhone,
        phone: cleanPhone,
        chatStatus: 'open',
        leadStage: mapLeadStageToCustomerStage(resolvedStage),
        tags: normalizeSegmentsList([...(params.addSegments || []), ...(callRecord.suggestedSegments || [])]),
        lastInteraction: new Date(),
        slaBreached: false,
        optOut: false,
        customFields: new Map([['vertical', callRecord.vertical || 'developer_os']])
      });
    }
  }

  let chatMessage: IMessage | null = null;
  if (customer) {
    const nextTags = normalizeSegmentsList([
      ...(customer.tags || []),
      ...(params.addSegments || []),
      ...(callRecord.suggestedSegments || [])
    ]);
    if (nextTags.length > 0) {
      customer.tags = nextTags;
    }
    if (!customer.customFields || !(customer.customFields instanceof Map)) {
      const existingObj =
        customer.customFields && typeof customer.customFields === 'object'
          ? Object.entries(customer.customFields as any)
          : [];
      customer.customFields = new Map(existingObj);
    }
    customer.customFields.set(
      'lastCallSummary',
      callRecord.summary || callRecord.summaryBullets?.[0] || ''
    );
    customer.customFields.set('lastCallMode', callRecord.mode);
    customer.customFields.set('lastCallOutcome', callRecord.outcome || callRecord.status);
    if (resolvedStage && customer.leadStage !== 'closed_won') {
      customer.leadStage = mapLeadStageToCustomerStage(resolvedStage);
    }
    customer.lastInteraction = new Date();
    await customer.save();

    const interactivePayload = {
      kind: 'call_summary',
      callRecordId: callRecord._id.toString(),
      mode: callRecord.mode,
      channel: callRecord.channel,
      direction: callRecord.direction,
      outcome: callRecord.outcome || callRecord.status,
      sentiment: callRecord.sentiment,
      durationSeconds: callRecord.durationSeconds,
      summary: callRecord.summary || '',
      summaryBullets: callRecord.summaryBullets || [],
      transcript: callRecord.transcript || '',
      transcriptionStatus: callRecord.transcriptionStatus,
      actionItems: callRecord.actionItems || [],
      suggestedSegments: callRecord.suggestedSegments || [],
      recordingUrl: callRecord.recordingUrl || '',
      agentName: callRecord.agentName || '',
      nextFollowUpAt: callRecord.nextFollowUpAt ? callRecord.nextFollowUpAt.toISOString() : undefined
    };

    const noteContent = formatCallNoteContent(callRecord);

    if (callRecord.chatMessageId) {
      chatMessage = await Message.findOneAndUpdate(
        { _id: callRecord.chatMessageId, tenantId: customer.tenantId },
        {
          $set: {
            content: noteContent,
            transcription: callRecord.transcript || undefined,
            interactiveData: interactivePayload
          }
        },
        { new: true }
      );
    }

    if (!chatMessage) {
      chatMessage = await Message.create({
        tenantId: customer.tenantId,
        customerId: customer._id,
        senderName:
          callRecord.agentName ||
          (callRecord.mode === 'twilio' ? 'Twilio Voice AI' : 'Sales Staff'),
        senderType: 'agent',
        direction: callRecord.direction === 'inbound' ? 'inbound' : 'outbound',
        isInternalNote: true,
        messageType: 'text',
        status: 'sent',
        content: noteContent,
        transcription: callRecord.transcript || undefined,
        interactiveData: interactivePayload
      });
    }

    callRecord.customerId = customer._id;
    callRecord.chatMessageId = chatMessage._id;
  }

  if (lead) {
    callRecord.leadId = lead._id;
  }
  await callRecord.save();

  if (customer && chatMessage) {
    await broadcastRealtimeEvent(tenantId, 'message:new', {
      customerId: customer._id.toString(),
      message: chatMessage
    });
  }
  await broadcastRealtimeEvent(tenantId, 'call:completed', {
    callRecord,
    leadId: lead?._id?.toString(),
    customerId: customer?._id?.toString()
  });

  return { lead, customer, message: chatMessage };
}

const LEAD_STAGE_RANK: Record<string, number> = {
  Lost: -1,
  New: 0,
  Contacted: 1,
  'Site Visit Scheduled': 2,
  Visited: 3,
  Negotiation: 4,
  Booked: 5
};

async function findDeveloperLeadByIdOrPhone(
  tenantId: string,
  leadId?: string,
  phone?: string,
  vertical?: 'developer_os' | 'broker_os'
): Promise<IRealEstateLead | null> {
  if (leadId && mongoose.Types.ObjectId.isValid(leadId)) {
    const byId = await RealEstateLead.findOne({ _id: leadId, tenantId });
    if (byId) return byId;
  }

  const cleanPhone = normalizeClientPhone(phone);
  if (!cleanPhone) return null;
  const digits = cleanPhone.replace(/[^0-9]/g, '');
  const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;

  const verticalMatch =
    vertical === 'broker_os'
      ? { vertical: 'broker_os' }
      : vertical === 'developer_os'
      ? { $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] }
      : {};

  return RealEstateLead.findOne({
    tenantId,
    ...verticalMatch,
    $and: [
      {
        $or: [
          { phone: cleanPhone },
          { phone: digits },
          ...(tail10 ? [{ phone: { $regex: `${tail10}$` } }] : [])
        ]
      }
    ]
  }).sort({ updatedAt: -1 });
}

export async function syncLeadFromSiteVisit(params: {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  leadId?: string;
  clientPhone?: string;
  clientName?: string;
  projectNameOrProperty?: string;
  agentName?: string;
  scheduledAt?: Date | string;
  status?: string;
  feedbackNotes?: string;
  actor?: string;
}): Promise<IRealEstateLead | null> {
  const lead = await findDeveloperLeadByIdOrPhone(
    params.tenantId,
    params.leadId,
    params.clientPhone,
    params.vertical
  );
  if (!lead) return null;

  const actor = params.actor || params.agentName || 'Site Visit Desk';
  const currentRank = LEAD_STAGE_RANK[lead.stage] ?? 0;

  if (params.status === 'Completed') {
    if (lead.stage !== 'Lost' && currentRank < 3) {
      lead.stage = 'Visited';
    }
    lead.activities = lead.activities || [];
    lead.activities.push({
      type: 'Site Visit',
      summary: `Site visit completed at ${params.projectNameOrProperty || lead.interestedProject || 'project'}${
        params.feedbackNotes ? `: ${params.feedbackNotes}` : '.'
      }`.slice(0, 500),
      actor,
      createdAt: new Date()
    });
  } else {
    if (lead.recordType === 'database') {
      lead.recordType = 'lead';
      lead.promotedToLeadAt = lead.promotedToLeadAt || new Date();
      lead.promotedBy = lead.promotedBy || actor;
    }
    if (lead.stage !== 'Lost' && currentRank < 2) {
      lead.stage = 'Site Visit Scheduled';
    }
    if (params.projectNameOrProperty && !lead.interestedProject) {
      lead.interestedProject = params.projectNameOrProperty.trim();
    }
    if (params.agentName && !lead.assignedAgentName) {
      lead.assignedAgentName = params.agentName.trim();
    }
    const whenText = params.scheduledAt
      ? new Date(params.scheduledAt).toLocaleString('en-IN', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      : '';
    lead.activities = lead.activities || [];
    lead.activities.push({
      type: 'Site Visit',
      summary: `Site visit scheduled for ${params.projectNameOrProperty || lead.interestedProject || 'property'}${
        whenText ? ` (${whenText})` : ''
      } with ${params.agentName || 'RM'}.`.slice(0, 500),
      actor,
      createdAt: new Date()
    });
  }

  lead.lastContactedAt = new Date();
  lead.slaStatus = 'healthy';
  await lead.save();

  await syncDeveloperLeadToCustomer(lead, { createIfMissing: true, syncTagsReplace: false }).catch(() => null);
  await broadcastRealtimeEvent(params.tenantId, 'clients:updated', {
    action: 'site_visit_sync',
    leadId: lead._id.toString()
  });

  return lead;
}

export async function syncLeadFromDeal(params: {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  leadId?: string;
  clientPhone?: string;
  dealNumber?: string;
  propertyOrUnitTitle?: string;
  projectName?: string;
  dealStage?: string;
  dealValue?: number;
  tokenAmount?: number;
  agentName?: string;
  actor?: string;
}): Promise<IRealEstateLead | null> {
  const lead = await findDeveloperLeadByIdOrPhone(
    params.tenantId,
    params.leadId,
    params.clientPhone,
    params.vertical
  );
  if (!lead) return null;

  const actor = params.actor || params.agentName || 'Closings Desk';
  if (lead.recordType === 'database') {
    lead.recordType = 'lead';
    lead.promotedToLeadAt = lead.promotedToLeadAt || new Date();
    lead.promotedBy = lead.promotedBy || actor;
  }

  const bookedDealStages = new Set(['Token Received', 'Agreement Executed', 'Closed Won']);
  let targetStage: IRealEstateLead['stage'] = 'Negotiation';
  if (params.dealStage && bookedDealStages.has(params.dealStage)) {
    targetStage = 'Booked';
  } else if (params.dealStage === 'Closed Lost') {
    targetStage = 'Lost';
  }

  const currentRank = LEAD_STAGE_RANK[lead.stage] ?? 0;
  const targetRank = LEAD_STAGE_RANK[targetStage] ?? 4;
  if (targetStage === 'Lost' || (lead.stage !== 'Lost' && targetRank > currentRank)) {
    lead.stage = targetStage;
  }

  if (Number(params.tokenAmount || 0) > 0) {
    lead.eoiAmount = Number(params.tokenAmount);
  }
  if (params.projectName && !lead.interestedProject) {
    lead.interestedProject = params.projectName.trim();
  }
  if (params.agentName && !lead.assignedAgentName) {
    lead.assignedAgentName = params.agentName.trim();
  }

  lead.lastContactedAt = new Date();
  lead.slaStatus = 'healthy';
  lead.activities = lead.activities || [];
  lead.activities.push({
    type: 'EOI Token',
    summary: `Deal ${params.dealNumber || ''} (${params.dealStage || 'Negotiation'}) synced for ${
      params.propertyOrUnitTitle || params.projectName || 'unit'
    }.`.slice(0, 500),
    actor,
    createdAt: new Date()
  });

  await lead.save();

  await syncDeveloperLeadToCustomer(lead, { createIfMissing: true, syncTagsReplace: false }).catch(() => null);
  await broadcastRealtimeEvent(params.tenantId, 'clients:updated', {
    action: 'deal_sync',
    leadId: lead._id.toString()
  });

  return lead;
}
