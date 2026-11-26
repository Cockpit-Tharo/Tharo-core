import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { parse as csvParse } from 'csv-parse/sync';
import { stringify as csvStringify } from 'csv-stringify/sync';
import RealEstateLead, { IRealEstateLead } from '../../models/real_estate/RealEstateLead';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import CallRecord from '../../models/telephony/CallRecord';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import User from '../auth/User';
import systemLogService from '../logging/systemLogService';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { broadcastRealtimeEvent } from '../events/pusherService';
import {
  escapeRegex,
  requireValidObjectId,
  resolveTenantId
} from './realEstateSecurity';
import {
  allocateRoundRobinStaff,
  normalizeClientPhone,
  normalizeSegmentsList,
  softDeleteLinkedContactsForLeads,
  syncDeveloperLeadToCustomer
} from './developerClientSyncService';

const router = Router();

function resolveClientsVertical(req: Request): 'developer_os' | 'broker_os' {
  const raw = String(
    req.query.vertical || req.body?.vertical || req.headers['x-active-vertical'] || ''
  )
    .trim()
    .toLowerCase();
  return raw === 'broker_os' || raw === 'broker' ? 'broker_os' : 'developer_os';
}

function buildClientsVerticalMatch(vertical: 'developer_os' | 'broker_os') {
  return vertical === 'broker_os'
    ? { vertical: 'broker_os' }
    : { $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] };
}

const VALID_SOURCES = new Set([
  'Meta Ads',
  'Google Ads',
  'PropertyFinder',
  '99acres',
  'MagicBricks',
  'Housing.com',
  'Bayut',
  'Walk-in',
  'Referral',
  'Channel Partner',
  'Dynamic Micro-Listing',
  'Website',
  'Database Import',
  'CSV Import'
]);

const VALID_TYPES = new Set([
  'Apartment',
  'Villa',
  'Penthouse',
  'Commercial Office',
  'Retail Shop',
  'Plot'
]);

const VALID_STAGES = new Set([
  'New',
  'Contacted',
  'Site Visit Scheduled',
  'Visited',
  'Negotiation',
  'Booked',
  'Lost'
]);

function sanitizeCsvValue(val: unknown): string {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) return `'${str}`;
  return str;
}

function parseNumericBudget(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, raw);
  const str = String(raw || '').trim().toLowerCase();
  if (!str) return 0;
  const num = parseFloat(str.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num)) return 0;
  if (/\bcr|crore\b/.test(str)) return Math.round(num * 10_000_000);
  if (/\bl|lakh|lakhs\b/.test(str)) return Math.round(num * 100_000);
  if (/\bm|million\b/.test(str)) return Math.round(num * 1_000_000);
  if (/\bk\b/.test(str)) return Math.round(num * 1_000);
  return Math.round(num);
}

function autoMapCsvRow(
  rawRow: Record<string, any>,
  columnMap?: Record<string, string>
): Record<string, any> {
  if (columnMap && Object.keys(columnMap).length > 0) {
    const mapped: Record<string, any> = {};
    for (const [targetField, headerName] of Object.entries(columnMap)) {
      if (headerName && rawRow[headerName] !== undefined) {
        mapped[targetField] = rawRow[headerName];
      }
    }
    return mapped;
  }

  const pick = (patterns: RegExp[]): any => {
    for (const [key, value] of Object.entries(rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
      if (patterns.some((p) => p.test(cleanKey)) && value !== undefined && String(value).trim() !== '') {
        return value;
      }
    }
    return undefined;
  };

  return {
    name: pick([/^full\s?name$/, /^client\s?name$/, /^lead\s?name$/, /^contact\s?name$/, /^name$/]),
    phone: pick([/^phone/, /^mobile/, /^whatsapp/, /^contact\s?no/, /^tel/]),
    email: pick([/^email/, /^e mail/]),
    interestedProject: pick([/project/, /^tower/, /^property\s?interest/]),
    budgetMin: pick([/budget\s?min/, /^min\s?budget/]),
    budgetMax: pick([/budget\s?max/, /^max\s?budget/, /^budget$/]),
    currency: pick([/^currency$/]),
    preferredCity: pick([/^city$/, /^location$/, /^preferred\s?city/, /^preferred\s?locations/]),
    preferredType: pick([/unit\s?type/, /property\s?type/, /^preferred\s?type/, /^config/]),
    source: pick([/^source$/, /^channel$/, /^lead\s?source$/]),
    country: pick([/^country$/]),
    rating: pick([/^rating$/, /^temp/, /^priority$/]),
    segments: pick([/^segments?$/, /^tags?$/, /^labels?$/]),
    notes: pick([/^notes?$/, /^remarks?$/, /^comment/])
  };
}

async function syncLeadsInChunks(
  leads: IRealEstateLead[],
  options: { createIfMissing?: boolean; syncTagsReplace?: boolean } = {},
  chunkSize = 20
): Promise<void> {
  for (let i = 0; i < leads.length; i += chunkSize) {
    const slice = leads.slice(i, i + chunkSize);
    await Promise.all(
      slice.map((doc) => syncDeveloperLeadToCustomer(doc, options).catch(() => null))
    );
  }
}

// ── 1. GET /leads/staff : Real tenant agents + developer staff roster ─────────
router.get('/leads/staff', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const users = mongoose.Types.ObjectId.isValid(tenantId)
      ? await User.find({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          isActive: true,
          role: { $in: ['TENANT_ADMIN', 'AGENT', 'VIEWER'] }
        })
          .select('name email role isOnline')
          .sort({ name: 1 })
          .lean()
      : [];

    const existingNames = await RealEstateLead.distinct('assignedAgentName', {
      tenantId,
      ...buildClientsVerticalMatch(resolveClientsVertical(req)),
      assignedAgentName: { $nin: [null, ''] }
    });

    const staffMap = new Map<
      string,
      { id: string; name: string; email?: string; role?: string; isOnline?: boolean }
    >();

    for (const u of users) {
      const name = String(u.name || u.email || 'Team Member').trim();
      staffMap.set(name.toLowerCase(), {
        id: String(u._id),
        name,
        email: u.email,
        role: u.role,
        isOnline: Boolean(u.isOnline)
      });
    }

    for (const rawName of existingNames) {
      const cleanName = String(rawName || '').trim();
      if (!cleanName || staffMap.has(cleanName.toLowerCase())) continue;
      staffMap.set(cleanName.toLowerCase(), {
        id: `roster:${cleanName}`,
        name: cleanName,
        role: 'Sales Advisor',
        isOnline: true
      });
    }

    if (staffMap.size < 2) {
      for (const fallbackName of ['Arjun Deshmukh', 'Priya Sethi', 'Tariq Al-Sayed']) {
        if (!staffMap.has(fallbackName.toLowerCase())) {
          staffMap.set(fallbackName.toLowerCase(), {
            id: `roster:${fallbackName}`,
            name: fallbackName,
            role: 'Sales Advisor',
            isOnline: true
          });
        }
      }
    }

    res.json({ success: true, staff: Array.from(staffMap.values()) });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 2. POST /leads/bulk-import : Fast Bulk CSV or structured rows import ──────
router.post('/leads/bulk-import', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      csvText,
      rows,
      columnMap,
      batchName,
      segments,
      recordType = 'database',
      duplicateMode = 'skip',
      syncToChats = true
    } = req.body || {};

    let rawRecords: Array<Record<string, any>> = [];
    if (typeof csvText === 'string' && csvText.trim()) {
      rawRecords = csvParse(csvText.trim(), {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true
      });
    } else if (Array.isArray(rows)) {
      rawRecords = rows;
    }

    if (!Array.isArray(rawRecords) || rawRecords.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Provide non-empty CSV text or rows array to import.'
      });
    }

    const capped = rawRecords.slice(0, 2000);
    const cleanBatchName = String(
      batchName ||
        `Database Import · ${new Date().toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}`
    )
      .trim()
      .slice(0, 80);
    const batchId = `BATCH-${Date.now()}`;
    const baseSegments = normalizeSegmentsList(segments);
    const targetRecordType: 'database' | 'lead' = recordType === 'lead' ? 'lead' : 'database';
    const targetVertical = resolveClientsVertical(req);

    const existingDocs = await RealEstateLead.find({
      tenantId,
      ...buildClientsVerticalMatch(targetVertical)
    })
      .select('_id phone segments notes interestedProject')
      .lean();

    const phoneIndex = new Map<string, any>();
    for (const doc of existingDocs) {
      const norm = normalizeClientPhone(doc.phone);
      if (norm) phoneIndex.set(norm, doc);
    }

    const seenPhonesInBatch = new Set<string>();
    const toInsert: any[] = [];
    const bulkUpdateOps: any[] = [];
    let skippedCount = 0;
    let invalidCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < capped.length; i++) {
      const mapped = autoMapCsvRow(capped[i], columnMap);
      const name = String(mapped.name || mapped.fullName || '').trim();
      const phone = normalizeClientPhone(mapped.phone);

      if (!phone || phone.replace(/[^0-9]/g, '').length < 7) {
        invalidCount++;
        if (errors.length < 25) {
          errors.push(`Row ${i + 1}: Missing or invalid phone number.`);
        }
        continue;
      }

      if (seenPhonesInBatch.has(phone)) {
        skippedCount++;
        continue;
      }
      seenPhonesInBatch.add(phone);

      const rowSegments = normalizeSegmentsList([
        ...baseSegments,
        ...normalizeSegmentsList(mapped.segments)
      ]);
      const rawCountry = String(mapped.country || '').trim().toUpperCase();
      const country: 'AE' | 'IN' | 'GLOBAL' =
        rawCountry === 'AE' || phone.startsWith('+971')
          ? 'AE'
          : rawCountry === 'GLOBAL'
          ? 'GLOBAL'
          : 'IN';
      const currency: 'AED' | 'INR' =
        String(mapped.currency || '').trim().toUpperCase() === 'AED' || country === 'AE'
          ? 'AED'
          : 'INR';

      const budgetMin = parseNumericBudget(mapped.budgetMin);
      const budgetMax = Math.max(budgetMin, parseNumericBudget(mapped.budgetMax));
      const rawSource = String(mapped.source || 'CSV Import').trim();
      const source = VALID_SOURCES.has(rawSource) ? rawSource : 'CSV Import';
      const rawType = String(mapped.preferredType || 'Apartment').trim();
      const preferredType = VALID_TYPES.has(rawType) ? rawType : 'Apartment';
      const rawRating = String(mapped.rating || 'Warm').trim();
      const rating = rawRating === 'Hot' || rawRating === 'Cold' ? rawRating : 'Warm';
      const city = String(mapped.preferredCity || '').trim();

      const existing = phoneIndex.get(phone);
      if (existing) {
        if (duplicateMode === 'update') {
          const mergedSegs = normalizeSegmentsList([...(existing.segments || []), ...rowSegments]);
          bulkUpdateOps.push({
            updateOne: {
              filter: { _id: existing._id, tenantId },
              update: {
                $set: {
                  ...(name ? { name, fullName: name } : {}),
                  ...(mapped.email ? { email: String(mapped.email).trim() } : {}),
                  ...(mapped.interestedProject
                    ? { interestedProject: String(mapped.interestedProject).trim() }
                    : {}),
                  ...(mapped.notes ? { notes: String(mapped.notes).trim() } : {}),
                  segments: mergedSegs,
                  batchId,
                  batchName: cleanBatchName
                }
              }
            }
          });
        } else {
          skippedCount++;
        }
        continue;
      }

      toInsert.push({
        tenantId,
        vertical: targetVertical,
        recordType: targetRecordType,
        batchId,
        batchName: cleanBatchName,
        segments: rowSegments,
        name: name || `Client ${phone.slice(-4)}`,
        fullName: name || `Client ${phone.slice(-4)}`,
        phone,
        email: mapped.email ? String(mapped.email).trim() : undefined,
        country,
        source,
        stage: 'New',
        score: rating === 'Hot' ? 85 : rating === 'Cold' ? 40 : 62,
        budgetMin,
        budgetMax,
        currency,
        preferredType,
        preferredLocations: city ? [city] : [],
        preferredCity: city || undefined,
        rating,
        interestedProject: mapped.interestedProject ? String(mapped.interestedProject).trim() : undefined,
        notes: mapped.notes ? String(mapped.notes).trim() : undefined,
        slaStatus: 'healthy',
        ...(targetRecordType === 'lead'
          ? { promotedToLeadAt: new Date(), promotedBy: req.user?.email || 'Bulk Import' }
          : {})
      });
    }

    let insertedDocs: IRealEstateLead[] = [];
    if (toInsert.length > 0) {
      insertedDocs = (await RealEstateLead.insertMany(toInsert, {
        ordered: false
      })) as unknown as IRealEstateLead[];
    }

    let updatedCount = 0;
    const updatedIds: any[] = [];
    if (bulkUpdateOps.length > 0) {
      const writeRes = await RealEstateLead.bulkWrite(bulkUpdateOps, { ordered: false });
      updatedCount = writeRes.modifiedCount || bulkUpdateOps.length;
      for (const op of bulkUpdateOps) {
        if (op?.updateOne?.filter?._id) updatedIds.push(op.updateOne.filter._id);
      }
    }

    // Always connect Developer Database & Leads imports with Contacts (`Customer`)
    if (syncToChats !== false) {
      const docsToSync: IRealEstateLead[] = [...insertedDocs];
      if (updatedIds.length > 0) {
        const refreshedUpdated = await RealEstateLead.find({ _id: { $in: updatedIds }, tenantId });
        docsToSync.push(...refreshedUpdated);
      }
      if (docsToSync.length > 0) {
        await syncLeadsInChunks(docsToSync, { createIfMissing: true, syncTagsReplace: false }, 20);
      }
    }

    await broadcastRealtimeEvent(tenantId, 'clients:updated', {
      action: 'bulk_import',
      recordType: targetRecordType,
      batchName: cleanBatchName,
      importedCount: insertedDocs.length
    });

    systemLogService.logInfo(
      'REAL_ESTATE',
      'DEVELOPER_CLIENTS_BULK_IMPORT',
      `Imported ${insertedDocs.length} contacts (updated ${updatedCount}, skipped ${skippedCount}) into ${targetRecordType} batch "${cleanBatchName}".`,
      { tenantId, vertical: targetVertical, req }
    );

    res.status(201).json({
      success: true,
      batchId,
      batchName: cleanBatchName,
      recordType: targetRecordType,
      importedCount: insertedDocs.length,
      updatedCount,
      skippedCount,
      invalidCount,
      errors
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 3. GET /leads/export : Safe CSV Export of Database or Leads ───────────────
router.get('/leads/export', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { recordType, leadStatus, segment, batchName, assignedAgent, stage, search, ids } = req.query;
    const andClauses: any[] = [buildClientsVerticalMatch(resolveClientsVertical(req))];

    if (recordType === 'database') {
      if (leadStatus === 'not_in_leads') {
        andClauses.push({ recordType: 'database' });
      } else if (leadStatus === 'in_leads') {
        andClauses.push({ $or: [{ recordType: 'lead' }, { recordType: { $exists: false } }] });
      }
    } else if (recordType === 'lead') {
      andClauses.push({ $or: [{ recordType: 'lead' }, { recordType: { $exists: false } }] });
    }

    const query: Record<string, any> = { tenantId, $and: andClauses };
    if (ids && typeof ids === 'string') {
      const validIds = ids
        .split(',')
        .map((id) => id.trim())
        .filter((id) => mongoose.Types.ObjectId.isValid(id));
      if (validIds.length > 0) query._id = { $in: validIds };
    }
    if (segment && segment !== 'all') query.segments = String(segment);
    if (batchName && batchName !== 'all') query.batchName = String(batchName);
    if (stage && stage !== 'all') query.stage = String(stage);
    if (assignedAgent && assignedAgent !== 'all') {
      if (assignedAgent === 'unassigned') {
        andClauses.push({
          $or: [{ assignedAgentName: { $exists: false } }, { assignedAgentName: '' }, { assignedAgentName: null }]
        });
      } else {
        query.assignedAgentName = String(assignedAgent);
      }
    }
    if (search) {
      const safeSearch = escapeRegex(search);
      andClauses.push({
        $or: [
          { name: { $regex: safeSearch, $options: 'i' } },
          { phone: { $regex: safeSearch, $options: 'i' } },
          { email: { $regex: safeSearch, $options: 'i' } },
          { interestedProject: { $regex: safeSearch, $options: 'i' } },
          { batchName: { $regex: safeSearch, $options: 'i' } }
        ]
      });
    }

    const leads = await RealEstateLead.find(query).sort({ updatedAt: -1 }).limit(5000).lean();

    const rows = leads.map((l: any) => [
      sanitizeCsvValue(l.name || l.fullName || ''),
      sanitizeCsvValue(l.phone || ''),
      sanitizeCsvValue(l.email || ''),
      sanitizeCsvValue(l.recordType === 'database' ? 'Database' : 'Lead'),
      sanitizeCsvValue(l.stage || 'New'),
      sanitizeCsvValue(l.rating || 'Warm'),
      sanitizeCsvValue(l.score ?? 50),
      sanitizeCsvValue(l.assignedAgentName || 'Unassigned'),
      sanitizeCsvValue((l.segments || []).join('; ')),
      sanitizeCsvValue(l.batchName || ''),
      sanitizeCsvValue(l.interestedProject || ''),
      sanitizeCsvValue(l.budgetMin ?? 0),
      sanitizeCsvValue(l.budgetMax ?? 0),
      sanitizeCsvValue(l.currency || 'INR'),
      sanitizeCsvValue(l.source || ''),
      sanitizeCsvValue(l.country || 'IN'),
      sanitizeCsvValue(l.callCount ?? 0),
      sanitizeCsvValue(l.lastCallMode || ''),
      sanitizeCsvValue(l.lastCallOutcome || ''),
      sanitizeCsvValue(l.lastCallSummary || ''),
      sanitizeCsvValue(l.nextFollowUpAt ? new Date(l.nextFollowUpAt).toISOString() : ''),
      sanitizeCsvValue(l.notes || ''),
      sanitizeCsvValue(l.createdAt ? new Date(l.createdAt).toISOString() : '')
    ]);

    const csvOutput = csvStringify(
      [
        [
          'Name',
          'Phone',
          'Email',
          'Section',
          'Stage',
          'Rating',
          'Score',
          'Assigned Staff',
          'Segments',
          'Batch',
          'Interested Project',
          'Budget Min',
          'Budget Max',
          'Currency',
          'Source',
          'Country',
          'Call Count',
          'Last Call Mode',
          'Last Call Outcome',
          'Last Call Summary',
          'Next Follow-Up',
          'Notes',
          'Created At'
        ],
        ...rows
      ],
      { quoted: true }
    );

    const filename = `developer-clients-${recordType || 'all'}-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send('\uFEFF' + csvOutput);
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// ── 4. POST /leads/batch-promote : Send Database contacts to Leads + Atomic RR ──
router.post('/leads/batch-promote', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      ids,
      batchName,
      segments,
      stage,
      assignmentMode = 'unassigned',
      assignedAgent,
      roundRobinStaff,
      onlineOnly = false
    } = req.body || {};

    const validIds = Array.isArray(ids)
      ? ids.filter((id) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
      : [];

    if (validIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one Database contact to promote.' });
    }

    const docs = await RealEstateLead.find({
      _id: { $in: validIds.slice(0, 500) },
      tenantId
    }).sort({ createdAt: 1 });

    if (docs.length === 0) {
      return res.status(404).json({ success: false, error: 'No matching contacts found.' });
    }

    const addSegments = normalizeSegmentsList(segments);
    const targetStage = stage && VALID_STAGES.has(stage) ? stage : 'New';
    const actor = req.user?.email || 'Sales Manager';
    const assignmentSummary: Record<string, number> = {};

    let allocatedAssignees: Array<{ id?: string; name: string }> = [];
    if (assignmentMode === 'round_robin' && Array.isArray(roundRobinStaff) && roundRobinStaff.length > 0) {
      const cleanRoster = roundRobinStaff.filter((s) => s && s.name);
      allocatedAssignees = await allocateRoundRobinStaff(tenantId, cleanRoster, docs.length, {
        onlineOnly: Boolean(onlineOnly)
      });
    } else if (assignmentMode === 'single' && assignedAgent?.name) {
      allocatedAssignees = docs.map(() => assignedAgent);
    }

    const updatedLeads: IRealEstateLead[] = [];

    for (let i = 0; i < docs.length; i++) {
      const lead = docs[i];
      lead.recordType = 'lead';
      lead.promotedToLeadAt = lead.promotedToLeadAt || new Date();
      lead.promotedBy = lead.promotedBy || actor;
      if (batchName) lead.batchName = String(batchName).trim().slice(0, 80);
      if (stage && VALID_STAGES.has(stage)) {
        lead.stage = targetStage as IRealEstateLead['stage'];
      }
      if (addSegments.length > 0) {
        lead.segments = normalizeSegmentsList([...(lead.segments || []), ...addSegments]);
      }

      const assignee = allocatedAssignees[i];
      if (assignee?.name) {
        lead.assignedAgentName = assignee.name.trim();
        lead.assignedAgentId =
          assignee.id && mongoose.Types.ObjectId.isValid(assignee.id) ? assignee.id : undefined;
        assignmentSummary[lead.assignedAgentName] = (assignmentSummary[lead.assignedAgentName] || 0) + 1;
      }

      lead.activities = lead.activities || [];
      lead.activities.push({
        type: 'Note',
        summary: `Promoted from Database to Leads${
          lead.assignedAgentName ? ` and assigned to ${lead.assignedAgentName}` : ''
        }.`,
        actor,
        createdAt: new Date()
      });

      await lead.save();
      updatedLeads.push(lead);
    }

    await syncLeadsInChunks(updatedLeads, { createIfMissing: true, syncTagsReplace: false }, 20);

    await broadcastRealtimeEvent(tenantId, 'clients:updated', {
      action: 'batch_promote',
      promotedCount: updatedLeads.length
    });

    systemLogService.logInfo(
      'REAL_ESTATE',
      'DEVELOPER_BATCH_PROMOTE',
      `Promoted ${updatedLeads.length} Database contacts to Leads.`,
      { tenantId, vertical: resolveClientsVertical(req), req }
    );

    res.json({
      success: true,
      promotedCount: updatedLeads.length,
      assignmentSummary,
      leads: updatedLeads
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 5. POST /leads/batch-assign : Direct or Atomic Round-Robin Staff Assignment ─
router.post('/leads/batch-assign', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { ids, assignmentMode = 'single', assignedAgent, roundRobinStaff, onlineOnly = false } =
      req.body || {};
    const validIds = Array.isArray(ids)
      ? ids.filter((id) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
      : [];

    if (validIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one client to assign.' });
    }

    const docs = await RealEstateLead.find({
      _id: { $in: validIds.slice(0, 500) },
      tenantId
    }).sort({ createdAt: 1 });

    if (docs.length === 0) {
      return res.status(404).json({ success: false, error: 'No matching clients found.' });
    }

    let allocatedAssignees: Array<{ id?: string; name: string }> = [];
    if (assignmentMode === 'round_robin' && Array.isArray(roundRobinStaff)) {
      const cleanRoster = roundRobinStaff.filter((s) => s && s.name);
      if (cleanRoster.length === 0) {
        return res.status(400).json({ success: false, error: 'Select at least one staff member.' });
      }
      allocatedAssignees = await allocateRoundRobinStaff(tenantId, cleanRoster, docs.length, {
        onlineOnly: Boolean(onlineOnly)
      });
    } else if (assignmentMode === 'single') {
      if (!assignedAgent?.name) {
        return res.status(400).json({ success: false, error: 'Select a staff member.' });
      }
      allocatedAssignees = docs.map(() => assignedAgent);
    }

    const actor = req.user?.email || 'Sales Manager';
    const assignmentSummary: Record<string, number> = {};
    const toSync: IRealEstateLead[] = [];

    for (let i = 0; i < docs.length; i++) {
      const lead = docs[i];
      if (assignmentMode === 'unassign') {
        lead.assignedAgentName = undefined;
        lead.assignedAgentId = '';
      } else {
        const assignee = allocatedAssignees[i];
        lead.assignedAgentName = assignee.name.trim();
        lead.assignedAgentId =
          assignee.id && mongoose.Types.ObjectId.isValid(assignee.id) ? assignee.id : undefined;
        assignmentSummary[lead.assignedAgentName] = (assignmentSummary[lead.assignedAgentName] || 0) + 1;
      }

      lead.activities = lead.activities || [];
      lead.activities.push({
        type: 'Note',
        summary:
          assignmentMode === 'unassign'
            ? 'Staff assignment cleared.'
            : `Assigned to ${lead.assignedAgentName}.`,
        actor,
        createdAt: new Date()
      });

      await lead.save();
      if (lead.recordType !== 'database' || lead.customerId) {
        toSync.push(lead);
      }
    }

    await syncLeadsInChunks(toSync, { createIfMissing: true, syncTagsReplace: false }, 20);
    await broadcastRealtimeEvent(tenantId, 'clients:updated', {
      action: 'batch_assign',
      updatedCount: docs.length
    });

    res.json({
      success: true,
      updatedCount: docs.length,
      assignmentSummary,
      leads: docs
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 6. POST /leads/batch-segment : Add / Remove / Replace Segments + Sync ─────
router.post('/leads/batch-segment', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { ids, action = 'add', segments } = req.body || {};
    const validIds = Array.isArray(ids)
      ? ids.filter((id) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
      : [];

    if (validIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one contact.' });
    }

    const cleanSegments = normalizeSegmentsList(segments);
    if (cleanSegments.length === 0 && action !== 'replace') {
      return res.status(400).json({ success: false, error: 'Provide at least one segment.' });
    }

    const docs = await RealEstateLead.find({
      _id: { $in: validIds.slice(0, 500) },
      tenantId
    });

    const removeSet = new Set(cleanSegments.map((s) => s.toLowerCase()));
    const toSync: IRealEstateLead[] = [];

    for (const lead of docs) {
      const current = normalizeSegmentsList(lead.segments || []);
      if (action === 'replace') {
        lead.segments = cleanSegments;
      } else if (action === 'remove') {
        lead.segments = current.filter((s) => !removeSet.has(s.toLowerCase()));
      } else {
        lead.segments = normalizeSegmentsList([...current, ...cleanSegments]);
      }

      await lead.save();
      toSync.push(lead);
    }

    await syncLeadsInChunks(toSync, { createIfMissing: false, syncTagsReplace: true }, 20);
    await broadcastRealtimeEvent(tenantId, 'clients:updated', {
      action: 'batch_segment',
      updatedCount: docs.length
    });

    res.json({
      success: true,
      updatedCount: docs.length,
      segments: cleanSegments,
      leads: docs
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 6b. POST /leads/batch-demote : Safe Undo — Move Leads back to Database ────
router.post('/leads/batch-demote', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { ids } = req.body || {};
    const validIds = Array.isArray(ids)
      ? ids.filter((id) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
      : [];
    if (validIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one lead to move back.' });
    }

    const docs = await RealEstateLead.find({ _id: { $in: validIds.slice(0, 500) }, tenantId });
    const actor = req.user?.email || 'Sales Manager';

    for (const lead of docs) {
      lead.recordType = 'database';
      lead.activities = lead.activities || [];
      lead.activities.push({
        type: 'Note',
        summary: 'Moved back to Database pool.',
        actor,
        createdAt: new Date()
      });
      await lead.save();
      if (lead.customerId && mongoose.Types.ObjectId.isValid(lead.customerId)) {
        await Customer.updateOne(
          { _id: lead.customerId, tenantId },
          { $set: { 'customFields.recordType': 'database' } }
        ).catch(() => {});
      }
    }

    await broadcastRealtimeEvent(tenantId, 'clients:updated', {
      action: 'batch_demote',
      updatedCount: docs.length
    });

    res.json({ success: true, movedCount: docs.length });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 6c. POST /leads/batch-delete : Delete from Database AND Contacts ──────────
router.post('/leads/batch-delete', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    if (req.user?.role === 'VIEWER') {
      return res.status(403).json({ success: false, error: 'Read-only accounts cannot delete clients.' });
    }

    const { ids } = req.body || {};
    const validIds = Array.isArray(ids)
      ? ids.filter((id) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
      : [];
    if (validIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one record to delete.' });
    }

    const targetDocs = await RealEstateLead.find({
      _id: { $in: validIds.slice(0, 500) },
      tenantId
    })
      .select('_id customerId phone')
      .lean();

    const result = await RealEstateLead.deleteMany({
      _id: { $in: validIds.slice(0, 500) },
      tenantId
    });

    // One-way cascade: deleting from Database also soft-deletes linked Contacts (`Customer`)
    const deletedContactsCount = await softDeleteLinkedContactsForLeads(tenantId, targetDocs as any);

    await broadcastRealtimeEvent(tenantId, 'clients:updated', {
      action: 'batch_delete',
      deletedCount: result.deletedCount || 0,
      deletedContactsCount
    });

    systemLogService.logInfo(
      'REAL_ESTATE',
      'DEVELOPER_CLIENTS_BATCH_DELETE',
      `Deleted ${result.deletedCount || 0} client record(s) from Database and ${deletedContactsCount} linked contact(s) from Contacts.`,
      { tenantId, vertical: resolveClientsVertical(req), req }
    );

    res.json({
      success: true,
      deletedCount: result.deletedCount || 0,
      deletedContactsCount
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 6d. POST /leads/batch-add-to-contacts : Add/Restore Database rows in Contacts ──
router.post('/leads/batch-add-to-contacts', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { ids } = req.body || {};
    const validIds = Array.isArray(ids)
      ? ids.filter((id) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
      : [];
    if (validIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one client to add to Contacts.' });
    }

    const docs = await RealEstateLead.find({
      _id: { $in: validIds.slice(0, 500) },
      tenantId
    });

    if (docs.length === 0) {
      return res.status(404).json({ success: false, error: 'No matching clients found.' });
    }

    await syncLeadsInChunks(docs, { createIfMissing: true, syncTagsReplace: false }, 20);

    await broadcastRealtimeEvent(tenantId, 'clients:updated', {
      action: 'batch_add_to_contacts',
      addedCount: docs.length
    });

    res.json({
      success: true,
      addedCount: docs.length,
      leads: docs
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 6e. Call Queue Builder & Route (Overdue -> 15m TAT Breached -> Due Today -> Uncalled -> Follow-Up) ──
export type CallQueueBucket =
  | 'selected'
  | 'overdue_followup'
  | 'tat_breached'
  | 'due_today'
  | 'new_uncalled'
  | 'followup_needed';

export async function buildCallQueueForTenant(params: {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  scope?: 'my' | 'team';
  userId?: string;
  userEmail?: string;
  assignedAgent?: string;
  ids?: string[];
  batchName?: string;
  segment?: string;
  limit?: number;
}) {
  const {
    tenantId,
    vertical = 'developer_os',
    scope = 'team',
    userId,
    userEmail,
    assignedAgent,
    ids,
    batchName,
    segment,
    limit = 50
  } = params;
  const safeLimit = Math.min(100, Math.max(1, Number(limit || 50)));

  if (Array.isArray(ids) && ids.length > 0) {
    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id)).slice(0, 100);
    if (validIds.length === 0) {
      return {
        queue: [],
        counts: { overdue: 0, tatBreached: 0, dueToday: 0, newUncalled: 0, followUpNeeded: 0, total: 0 }
      };
    }
    const docs = await RealEstateLead.find({
      _id: { $in: validIds },
      tenantId
    }).lean();
    const docMap = new Map(docs.map((d: any) => [String(d._id), d]));
    const ordered = validIds
      .map((id) => docMap.get(id))
      .filter(Boolean)
      .map((lead: any) => ({
        ...lead,
        queueBucket: 'selected' as CallQueueBucket,
        queueReason: 'Selected Batch',
        priorityRank: 0
      }));

    return {
      queue: ordered,
      counts: {
        overdue: 0,
        tatBreached: 0,
        dueToday: 0,
        newUncalled: 0,
        followUpNeeded: 0,
        total: ordered.length
      }
    };
  }

  const andClauses: any[] = [
    buildClientsVerticalMatch(vertical),
    { $or: [{ recordType: 'lead' }, { recordType: { $exists: false } }] }
  ];

  if (scope === 'my') {
    const currentUser =
      userId && mongoose.Types.ObjectId.isValid(userId)
        ? await User.findById(userId).select('name email').lean()
        : null;
    const myClauses: any[] = [
      { assignedAgentName: { $exists: false } },
      { assignedAgentName: '' },
      { assignedAgentName: null }
    ];
    if (userId) myClauses.push({ assignedAgentId: String(userId) });
    if (currentUser?.name) myClauses.push({ assignedAgentName: String(currentUser.name).trim() });
    if (userEmail) myClauses.push({ assignedAgentName: String(userEmail).trim() });
    andClauses.push({ $or: myClauses });
  } else if (assignedAgent && assignedAgent !== 'all') {
    if (assignedAgent === 'unassigned') {
      andClauses.push({
        $or: [
          { assignedAgentName: { $exists: false } },
          { assignedAgentName: '' },
          { assignedAgentName: null }
        ]
      });
    } else {
      andClauses.push({
        $or: [{ assignedAgentName: assignedAgent }, { assignedAgentId: assignedAgent }]
      });
    }
  }

  const query: Record<string, any> = {
    tenantId,
    stage: { $nin: ['Booked', 'Lost'] },
    $and: andClauses
  };
  if (batchName && batchName !== 'all') query.batchName = batchName;
  if (segment && segment !== 'all') query.segments = segment;

  const candidates = await RealEstateLead.find(query).limit(300).lean();

  const now = new Date();
  const tatCutoffTs = now.getTime() - 15 * 60000;
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  let overdue = 0;
  let tatBreached = 0;
  let dueToday = 0;
  let newUncalled = 0;
  let followUpNeeded = 0;

  const enriched = candidates.map((lead: any) => {
    const followUpAt = lead.nextFollowUpAt ? new Date(lead.nextFollowUpAt) : null;
    const isFollowUpValid = followUpAt && !Number.isNaN(followUpAt.getTime());
    const callCount = Number(lead.callCount || 0);
    const createdTs = lead.createdAt ? new Date(lead.createdAt).getTime() : now.getTime();

    if (isFollowUpValid && followUpAt!.getTime() < now.getTime()) {
      overdue++;
      return {
        ...lead,
        queueBucket: 'overdue_followup' as CallQueueBucket,
        queueReason: 'Overdue Follow-Up',
        priorityRank: 1,
        _sortTs: followUpAt!.getTime()
      };
    }

    if (callCount === 0 && createdTs < tatCutoffTs) {
      tatBreached++;
      return {
        ...lead,
        queueBucket: 'tat_breached' as CallQueueBucket,
        queueReason: '15m TAT Breached',
        priorityRank: 2,
        _sortTs: createdTs
      };
    }

    if (
      isFollowUpValid &&
      followUpAt!.getTime() >= now.getTime() &&
      followUpAt!.getTime() <= endOfToday.getTime()
    ) {
      dueToday++;
      return {
        ...lead,
        queueBucket: 'due_today' as CallQueueBucket,
        queueReason: 'Callback Due Today',
        priorityRank: 3,
        _sortTs: followUpAt!.getTime()
      };
    }

    if (callCount === 0) {
      newUncalled++;
      return {
        ...lead,
        queueBucket: 'new_uncalled' as CallQueueBucket,
        queueReason: 'New Uncalled Lead',
        priorityRank: 4,
        // Higher score & newer arrival first
        _sortTs: -Number(lead.score || 50) * 1_000_000_000 - createdTs
      };
    }

    followUpNeeded++;
    return {
      ...lead,
      queueBucket: 'followup_needed' as CallQueueBucket,
      queueReason: 'Follow-Up Needed',
      priorityRank: 5,
      _sortTs: new Date(lead.lastCallAt || lead.updatedAt || 0).getTime()
    };
  });

  enriched.sort((a: any, b: any) => {
    if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
    return a._sortTs - b._sortTs;
  });

  const queue = enriched.slice(0, safeLimit).map(({ _sortTs, ...rest }: any) => rest);
  return {
    queue,
    counts: {
      overdue,
      tatBreached,
      dueToday,
      newUncalled,
      followUpNeeded,
      total: enriched.length
    }
  };
}

router.get('/leads/call-queue', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rawIds =
      typeof req.query.ids === 'string'
        ? req.query.ids
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    const result = await buildCallQueueForTenant({
      tenantId,
      vertical: resolveClientsVertical(req),
      scope: req.query.scope === 'my' ? 'my' : 'team',
      userId: req.user?.userId,
      userEmail: req.user?.email,
      assignedAgent: typeof req.query.assignedAgent === 'string' ? req.query.assignedAgent : undefined,
      ids: rawIds,
      batchName: typeof req.query.batchName === 'string' ? req.query.batchName : undefined,
      segment: typeof req.query.segment === 'string' ? req.query.segment : undefined,
      limit: Number(req.query.limit || 50)
    });

    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 6f. Sales Team Pulse Analytics ───────────────────────────────────────────
const MISSED_CALL_STATUSES = new Set(['no-answer', 'busy', 'failed', 'canceled']);
const MISSED_OUTCOMES = new Set(['No Answer', 'Busy', 'Voicemail', 'Wrong Number']);
const CONNECTED_OUTCOMES = new Set([
  'Connected',
  'Interested',
  'Callback Requested',
  'Site Visit Booked'
]);

function isCallConnected(call: any): boolean {
  const outcome = String(call.outcome || '');
  if (MISSED_OUTCOMES.has(outcome)) return false;
  if (CONNECTED_OUTCOMES.has(outcome)) return true;
  if (MISSED_CALL_STATUSES.has(String(call.status || ''))) return false;
  return call.status === 'completed' && Number(call.durationSeconds || 0) > 15;
}

export async function computeDeveloperSalesAnalytics(params: {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  range?: 'today' | '7d' | '30d' | 'all';
  project?: string;
  source?: string;
}) {
  const { tenantId, vertical = 'developer_os', range = '30d', project, source } = params;
  const now = new Date();
  let sinceDate: Date | null = null;
  if (range === 'today') {
    sinceDate = new Date(now);
    sinceDate.setHours(0, 0, 0, 0);
  } else if (range === '7d') {
    sinceDate = new Date(now.getTime() - 7 * 86400000);
  } else if (range === '30d') {
    sinceDate = new Date(now.getTime() - 30 * 86400000);
  }

  const verticalMatch = buildClientsVerticalMatch(vertical);
  const createdFilter = sinceDate ? { createdAt: { $gte: sinceDate } } : {};

  const leadFilter: Record<string, any> = {
    tenantId,
    ...verticalMatch
  };
  if (project && project !== 'all') leadFilter.interestedProject = project;
  if (source && source !== 'all') leadFilter.source = source;

  const tenantObjId = mongoose.Types.ObjectId.isValid(tenantId)
    ? new mongoose.Types.ObjectId(tenantId)
    : null;

  const [allLeads, allCalls, siteVisits, deals] = await Promise.all([
    RealEstateLead.find(leadFilter).lean(),
    tenantObjId
      ? CallRecord.find({ tenantId: tenantObjId, ...createdFilter }).lean()
      : Promise.resolve([] as any[]),
    RealEstateSiteVisit.find({
      tenantId,
      ...verticalMatch,
      ...createdFilter
    }).lean(),
    RealEstateDeal.find({
      tenantId,
      ...verticalMatch,
      ...createdFilter
    }).lean()
  ]);

  const leadById = new Map<string, any>();
  const leadByTail10 = new Map<string, any>();
  for (const l of allLeads as any[]) {
    leadById.set(String(l._id), l);
    const digits = normalizeClientPhone(l.phone).replace(/[^0-9]/g, '');
    if (digits.length >= 10) leadByTail10.set(digits.slice(-10), l);
  }

  // Isolate CallRecords to leads belonging to this vertical (or explicit call.vertical match)
  const calls = (allCalls as any[]).filter((c) => {
    if (c.leadId && leadById.has(String(c.leadId))) return true;
    const digits = normalizeClientPhone(c.phone).replace(/[^0-9]/g, '');
    const tail10 = digits.length >= 10 ? digits.slice(-10) : '';
    if (tail10 && leadByTail10.has(tail10)) return true;
    return c.vertical === vertical;
  });

  const activeLeads = (allLeads as any[]).filter((l) => l.recordType !== 'database');
  const universalDatabase = allLeads.length;
  const calledLeads = activeLeads.filter((l) => Number(l.callCount || 0) > 0).length;

  let twilioCalls = 0;
  let manualCalls = 0;
  let connectedCalls = 0;
  let totalTalkSeconds = 0;
  for (const c of calls as any[]) {
    if (c.mode === 'twilio') twilioCalls++;
    else manualCalls++;
    if (isCallConnected(c)) connectedCalls++;
    totalTalkSeconds += Number(c.durationSeconds || 0);
  }
  const totalCalls = calls.length;
  const connectRatePct = totalCalls > 0 ? Math.round((connectedCalls / totalCalls) * 100) : 0;
  const avgTalkSeconds = totalCalls > 0 ? Math.round(totalTalkSeconds / totalCalls) : 0;

  const siteVisitsBooked = (siteVisits as any[]).filter((v) => v.status !== 'Cancelled').length;
  const siteVisitsCompleted = (siteVisits as any[]).filter((v) => v.status === 'Completed').length;

  const activeDeals = (deals as any[]).filter((d) => d.stage !== 'Closed Lost');
  const bookedDeals = activeDeals.filter((d) =>
    ['Token Received', 'Agreement Executed', 'Closed Won'].includes(d.stage)
  );
  const dealsValueFromDeals = activeDeals.reduce((acc, d) => acc + Number(d.dealValue || 0), 0);
  const eoiFromLeads = activeLeads.reduce((acc, l) => acc + Number(l.eoiAmount || 0), 0);
  const totalValue = dealsValueFromDeals > 0 ? dealsValueFromDeals : eoiFromLeads;

  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  // Per-Rep Leaderboard
  interface RepAcc {
    name: string;
    assignedLeads: number;
    uncalledLeads: number;
    overdueFollowUps: number;
    totalCalls: number;
    twilioCalls: number;
    manualCalls: number;
    connectedCalls: number;
    totalTalkSeconds: number;
    siteVisitsCount: number;
    dealsCount: number;
    bookedValue: number;
  }
  const repMap = new Map<string, RepAcc>();
  const ensureRep = (rawName?: string): RepAcc => {
    const clean = String(rawName || '').trim() || 'Unassigned';
    const key = clean.toLowerCase();
    let rec = repMap.get(key);
    if (!rec) {
      rec = {
        name: clean,
        assignedLeads: 0,
        uncalledLeads: 0,
        overdueFollowUps: 0,
        totalCalls: 0,
        twilioCalls: 0,
        manualCalls: 0,
        connectedCalls: 0,
        totalTalkSeconds: 0,
        siteVisitsCount: 0,
        dealsCount: 0,
        bookedValue: 0
      };
      repMap.set(key, rec);
    }
    return rec;
  };

  for (const l of activeLeads) {
    const rep = ensureRep(l.assignedAgentName);
    rep.assignedLeads++;
    if (Number(l.callCount || 0) === 0 && !['Booked', 'Lost'].includes(l.stage)) {
      rep.uncalledLeads++;
    }
    if (
      l.nextFollowUpAt &&
      new Date(l.nextFollowUpAt).getTime() < now.getTime() &&
      !['Booked', 'Lost'].includes(l.stage)
    ) {
      rep.overdueFollowUps++;
    }
  }

  for (const c of calls as any[]) {
    const matchedLead = c.leadId ? leadById.get(String(c.leadId)) : undefined;
    const rep = ensureRep(c.agentName || matchedLead?.assignedAgentName || 'Sales Desk');
    rep.totalCalls++;
    if (c.mode === 'twilio') rep.twilioCalls++;
    else rep.manualCalls++;
    if (isCallConnected(c)) rep.connectedCalls++;
    rep.totalTalkSeconds += Number(c.durationSeconds || 0);
  }

  for (const v of siteVisits as any[]) {
    if (v.status === 'Cancelled') continue;
    const rep = ensureRep(v.agentName || 'Unassigned');
    rep.siteVisitsCount++;
  }

  for (const d of activeDeals) {
    const rep = ensureRep(d.agentName || 'Unassigned');
    rep.dealsCount++;
    rep.bookedValue += Number(d.dealValue || 0);
  }

  const repLeaderboard = Array.from(repMap.values())
    .map((r) => ({
      ...r,
      connectRatePct: r.totalCalls > 0 ? Math.round((r.connectedCalls / r.totalCalls) * 100) : 0,
      avgTalkSeconds: r.totalCalls > 0 ? Math.round(r.totalTalkSeconds / r.totalCalls) : 0
    }))
    .sort((a, b) => {
      if (b.bookedValue !== a.bookedValue) return b.bookedValue - a.bookedValue;
      if (b.siteVisitsCount !== a.siteVisitsCount) return b.siteVisitsCount - a.siteVisitsCount;
      return b.totalCalls - a.totalCalls;
    });

  // Source & Batch ROI
  const visitPhones = new Set(
    (siteVisits as any[])
      .filter((v) => v.status !== 'Cancelled')
      .map((v) => normalizeClientPhone(v.clientPhone).replace(/[^0-9]/g, '').slice(-10))
      .filter(Boolean)
  );
  const dealPhones = new Set(
    bookedDeals
      .map((d) => normalizeClientPhone(d.clientPhone).replace(/[^0-9]/g, '').slice(-10))
      .filter(Boolean)
  );

  const buildRoiGroups = (keyFn: (l: any) => string) => {
    const map = new Map<
      string,
      { name: string; leadsCount: number; calledCount: number; siteVisitsCount: number; bookedCount: number }
    >();
    for (const l of activeLeads) {
      const name = keyFn(l) || 'Direct';
      let grp = map.get(name);
      if (!grp) {
        grp = { name, leadsCount: 0, calledCount: 0, siteVisitsCount: 0, bookedCount: 0 };
        map.set(name, grp);
      }
      grp.leadsCount++;
      if (Number(l.callCount || 0) > 0) grp.calledCount++;
      const tail = normalizeClientPhone(l.phone).replace(/[^0-9]/g, '').slice(-10);
      if (
        ['Site Visit Scheduled', 'Visited'].includes(l.stage) ||
        (tail && visitPhones.has(tail))
      ) {
        grp.siteVisitsCount++;
      }
      if (l.stage === 'Booked' || (tail && dealPhones.has(tail))) {
        grp.bookedCount++;
      }
    }
    return Array.from(map.values())
      .map((g) => ({
        ...g,
        calledPct: g.leadsCount > 0 ? Math.round((g.calledCount / g.leadsCount) * 100) : 0,
        conversionRatePct: g.leadsCount > 0 ? Math.round((g.bookedCount / g.leadsCount) * 100) : 0
      }))
      .sort((a, b) => b.leadsCount - a.leadsCount)
      .slice(0, 12);
  };

  const sourceRoi = buildRoiGroups((l) => String(l.source || 'Direct'));
  const batchRoi = buildRoiGroups((l) => String(l.batchName || 'Direct Entry'));

  const toRadarItem = (l: any) => ({
    _id: String(l._id),
    name: l.name,
    phone: l.phone,
    interestedProject: l.interestedProject || '',
    stage: l.stage,
    source: l.source || '',
    assignedAgentName: l.assignedAgentName || 'Unassigned',
    nextFollowUpAt: l.nextFollowUpAt ? new Date(l.nextFollowUpAt).toISOString() : undefined,
    lastCallSummary: l.lastCallSummary || '',
    callCount: Number(l.callCount || 0),
    createdAt: l.createdAt ? new Date(l.createdAt).toISOString() : undefined
  });

  const overdueFollowUps = activeLeads
    .filter(
      (l) =>
        l.nextFollowUpAt &&
        new Date(l.nextFollowUpAt).getTime() < now.getTime() &&
        !['Booked', 'Lost'].includes(l.stage)
    )
    .sort((a, b) => new Date(a.nextFollowUpAt).getTime() - new Date(b.nextFollowUpAt).getTime())
    .slice(0, 15)
    .map(toRadarItem);

  const uncalledNewLeads = activeLeads
    .filter((l) => Number(l.callCount || 0) === 0 && !['Booked', 'Lost'].includes(l.stage))
    .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime())
    .slice(0, 15)
    .map(toRadarItem);

  const callbacksDueToday = activeLeads
    .filter((l) => {
      if (!l.nextFollowUpAt || ['Booked', 'Lost'].includes(l.stage)) return false;
      const ts = new Date(l.nextFollowUpAt).getTime();
      return ts >= now.getTime() && ts <= endOfToday.getTime();
    })
    .sort((a, b) => new Date(a.nextFollowUpAt).getTime() - new Date(b.nextFollowUpAt).getTime())
    .slice(0, 15)
    .map(toRadarItem);

  // 15-Minute First-Call TAT SLA Stats
  const tatTargetMinutes = 15;
  const tatCutoffTs = now.getTime() - tatTargetMinutes * 60000;
  let totalFirstCalledCount = 0;
  let calledWithinTatCount = 0;
  let totalTatMinutesSum = 0;
  let currentlyBreachedCount = 0;
  for (const l of activeLeads) {
    if (typeof l.firstCallTatMinutes === 'number') {
      totalFirstCalledCount++;
      totalTatMinutesSum += l.firstCallTatMinutes;
      if (l.firstCallTatMinutes <= tatTargetMinutes) calledWithinTatCount++;
    } else if (
      Number(l.callCount || 0) === 0 &&
      !['Booked', 'Lost'].includes(l.stage) &&
      l.createdAt &&
      new Date(l.createdAt).getTime() < tatCutoffTs
    ) {
      currentlyBreachedCount++;
    }
  }
  const tatCompliancePct =
    totalFirstCalledCount > 0 ? Math.round((calledWithinTatCount / totalFirstCalledCount) * 100) : 100;
  const avgFirstCallTatMinutes =
    totalFirstCalledCount > 0 ? Math.round(totalTatMinutesSum / totalFirstCalledCount) : 0;

  // Developer Lead Registrations & Tag Validity Rollup
  let regTotal = 0;
  let regAccepted = 0;
  let regRejected = 0;
  let regExpiringSoon = 0;
  const devRegMap = new Map<
    string,
    { developerName: string; total: number; accepted: number; rejected: number }
  >();
  const expiringList: Array<{
    leadId: string;
    leadName: string;
    phone: string;
    registrationCode: string;
    developerName: string;
    projectName: string;
    expiresAt: string;
    daysLeft: number;
    status: string;
  }> = [];

  for (const l of allLeads as any[]) {
    if (!Array.isArray(l.developerRegistrations)) continue;
    for (const reg of l.developerRegistrations) {
      regTotal++;
      if (reg.status === 'Accepted' || reg.status === 'Converted') regAccepted++;
      if (reg.status === 'Rejected - Duplicate') regRejected++;
      const devName = String(reg.developerName || 'Developer').trim();
      let dEntry = devRegMap.get(devName);
      if (!dEntry) {
        dEntry = { developerName: devName, total: 0, accepted: 0, rejected: 0 };
        devRegMap.set(devName, dEntry);
      }
      dEntry.total++;
      if (reg.status === 'Accepted' || reg.status === 'Converted') dEntry.accepted++;
      if (reg.status === 'Rejected - Duplicate') dEntry.rejected++;

      const expTs = reg.expiresAt ? new Date(reg.expiresAt).getTime() : 0;
      const daysLeft = expTs > 0 ? Math.ceil((expTs - now.getTime()) / 86400000) : 0;
      if (reg.status === 'Accepted' && daysLeft <= 7) {
        regExpiringSoon++;
        expiringList.push({
          leadId: String(l._id),
          leadName: l.name,
          phone: l.phone,
          registrationCode: reg.registrationCode,
          developerName: devName,
          projectName: reg.projectName,
          expiresAt: new Date(reg.expiresAt).toISOString(),
          daysLeft,
          status: daysLeft < 0 ? 'Expired' : reg.status
        });
      }
    }
  }
  expiringList.sort((a, b) => a.daysLeft - b.daysLeft);

  return {
    range,
    funnel: {
      universalDatabase,
      activeLeads: activeLeads.length,
      calledLeads,
      totalCalls,
      twilioCalls,
      manualCalls,
      connectedCalls,
      connectRatePct,
      totalTalkSeconds,
      avgTalkSeconds,
      siteVisitsBooked,
      siteVisitsCompleted,
      dealsBooked: bookedDeals.length,
      totalValue
    },
    tatStats: {
      tatTargetMinutes,
      calledWithinTatCount,
      totalFirstCalledCount,
      tatCompliancePct,
      avgFirstCallTatMinutes,
      currentlyBreachedCount
    },
    developerRegistrations: {
      total: regTotal,
      accepted: regAccepted,
      rejected: regRejected,
      expiringSoonCount: regExpiringSoon,
      acceptanceRatePct: regTotal > 0 ? Math.round((regAccepted / regTotal) * 100) : 0,
      byDeveloper: Array.from(devRegMap.values()).map((d) => ({
        ...d,
        acceptanceRatePct: d.total > 0 ? Math.round((d.accepted / d.total) * 100) : 0
      })),
      expiringList: expiringList.slice(0, 15)
    },
    repLeaderboard,
    sourceRoi,
    batchRoi,
    slaRadar: {
      overdueFollowUps,
      uncalledNewLeads,
      callbacksDueToday
    }
  };
}

router.get('/sales-analytics', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rawRange = String(req.query.range || '30d');
    const range: 'today' | '7d' | '30d' | 'all' =
      rawRange === 'today' || rawRange === '7d' || rawRange === '30d' || rawRange === 'all'
        ? rawRange
        : '30d';

    const analytics = await computeDeveloperSalesAnalytics({
      tenantId,
      vertical: resolveClientsVertical(req),
      range,
      project: typeof req.query.project === 'string' ? req.query.project : undefined,
      source: typeof req.query.source === 'string' ? req.query.source : undefined
    });

    res.json({ success: true, ...analytics });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 6g. Sell.do Channel Partner Lead Registration & First-to-Register Dedupe ───
export async function registerLeadWithDeveloper(params: {
  tenantId: string;
  leadId: string;
  developerName: string;
  projectName: string;
  validityDays?: number;
  submittedVia?: 'Tharo Developer Portal' | 'WhatsApp' | 'Email / Portal';
  channelPartnerName?: string;
  notes?: string;
  actor?: string;
}) {
  const lead = await RealEstateLead.findOne({ _id: params.leadId, tenantId: params.tenantId });
  if (!lead) {
    throw new Error('Client lead not found.');
  }

  const devName = String(params.developerName || '').trim();
  const projName = String(params.projectName || lead.interestedProject || '').trim();
  if (!devName || !projName) {
    throw new Error('Developer name and project name are required.');
  }

  const validityDays = Math.min(365, Math.max(1, Number(params.validityDays || 45)));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + validityDays * 86400000);
  const registrationCode = `CP-REG-${Math.floor(100000 + Math.random() * 900000)}`;
  const acknowledgementRef = `ACK-${Date.now().toString(36).toUpperCase()}`;

  const devLower = devName.toLowerCase();
  const projLower = projName.toLowerCase();

  let conflictReason: string | undefined;

  // 1. Check existing active registration on same lead
  const selfConflict = (lead.developerRegistrations || []).find(
    (r: any) =>
      String(r.developerName || '').trim().toLowerCase() === devLower &&
      String(r.projectName || '').trim().toLowerCase() === projLower &&
      r.status === 'Accepted' &&
      r.expiresAt &&
      new Date(r.expiresAt).getTime() > now.getTime()
  );
  if (selfConflict) {
    conflictReason = `Already protected under ${selfConflict.registrationCode} until ${new Date(
      selfConflict.expiresAt
    ).toLocaleDateString('en-IN')}.`;
  }

  const normPhone = normalizeClientPhone(lead.phone);
  const digits = normPhone.replace(/[^0-9]/g, '');
  const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;

  // 2. Check other leads within the same vertical (strictly decoupled from developer_os)
  if (!conflictReason && tail10) {
    const leadVertical = (lead as any).vertical === 'developer_os' ? 'developer_os' : 'broker_os';
    const phonePeers = await RealEstateLead.find({
      tenantId: params.tenantId,
      vertical: leadVertical,
      _id: { $ne: lead._id },
      phone: { $regex: `${tail10}$` }
    })
      .select('vertical name assignedAgentName createdAt developerRegistrations interestedProject')
      .lean();

    for (const peer of phonePeers as any[]) {
      const peerActiveCp = (peer.developerRegistrations || []).find(
        (r: any) =>
          String(r.developerName || '').trim().toLowerCase() === devLower &&
          String(r.projectName || '').trim().toLowerCase() === projLower &&
          r.status === 'Accepted' &&
          r.expiresAt &&
          new Date(r.expiresAt).getTime() > now.getTime()
      );
      if (peerActiveCp) {
        conflictReason = `Conflict: Earlier CP registration ${peerActiveCp.registrationCode} (${peerActiveCp.channelPartnerName || peer.assignedAgentName || 'Partner'}) is active.`;
        break;
      }
    }
  }

  const regEntry = {
    registrationCode,
    developerName: devName,
    projectName: projName,
    submittedAt: now,
    validityDays,
    expiresAt,
    status: (conflictReason ? 'Rejected - Duplicate' : 'Accepted') as
      | 'Accepted'
      | 'Rejected - Duplicate',
    conflictReason,
    acknowledgementRef,
    registeredBy: params.actor || lead.assignedAgentName || 'Channel Partner Desk',
    channelPartnerName:
      params.channelPartnerName || lead.channelPartnerName || lead.assignedAgentName || 'Partner Firm',
    submittedVia: params.submittedVia || 'Tharo Developer Portal',
    notes: params.notes ? String(params.notes).trim() : undefined
  };

  if (lead.recordType === 'database') {
    lead.recordType = 'lead';
    lead.promotedToLeadAt = lead.promotedToLeadAt || now;
    lead.promotedBy = lead.promotedBy || regEntry.registeredBy;
  }
  if (!lead.interestedProject) {
    lead.interestedProject = projName;
  }
  lead.developerRegistrations = lead.developerRegistrations || [];
  lead.developerRegistrations.push(regEntry as any);
  lead.activities = lead.activities || [];
  lead.activities.push({
    type: 'Note',
    summary: conflictReason
      ? `Developer registration ${registrationCode} (${devName} / ${projName}) flagged duplicate: ${conflictReason}`
      : `Registered buyer with ${devName} (${projName}) · Code ${registrationCode} valid ${validityDays}d.`,
    actor: regEntry.registeredBy || 'Channel Partner Desk',
    createdAt: now
  });
  await lead.save();

  await syncDeveloperLeadToCustomer(lead, { createIfMissing: true, syncTagsReplace: false }).catch(
    () => null
  );
  await broadcastRealtimeEvent(params.tenantId, 'clients:updated', {
    action: 'developer_registration',
    leadId: lead._id.toString(),
    registrationCode
  });

  const waText = `Lead Registration Proof (${registrationCode})\nBuyer: ${lead.name} (${lead.phone})\nDeveloper: ${devName}\nProject: ${projName}\nSubmitted: ${now.toLocaleString('en-IN')}\nValidity: ${validityDays} days (until ${expiresAt.toLocaleDateString('en-IN')})\nRef: ${acknowledgementRef}`;
  const whatsappRegistrationUrl = `https://wa.me/?text=${encodeURIComponent(waText)}`;

  return {
    lead,
    registration: regEntry,
    conflict: Boolean(conflictReason),
    whatsappRegistrationUrl
  };
}

router.get('/cp-registrations', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
    const developerFilter =
      typeof req.query.developerName === 'string' ? req.query.developerName.trim().toLowerCase() : '';

    const activeVertical = resolveClientsVertical(req);
    const leads = await RealEstateLead.find({
      tenantId,
      ...buildClientsVerticalMatch(activeVertical),
      'developerRegistrations.0': { $exists: true }
    })
      .select('name phone interestedProject assignedAgentName channelPartnerName developerRegistrations vertical')
      .lean();

    const nowTs = Date.now();
    const flattened: any[] = [];
    for (const l of leads as any[]) {
      for (const reg of l.developerRegistrations || []) {
        if (statusFilter !== 'all' && reg.status !== statusFilter) continue;
        if (
          developerFilter &&
          !String(reg.developerName || '').toLowerCase().includes(developerFilter)
        ) {
          continue;
        }
        const expTs = reg.expiresAt ? new Date(reg.expiresAt).getTime() : 0;
        const daysLeft = expTs > 0 ? Math.ceil((expTs - nowTs) / 86400000) : 0;
        flattened.push({
          leadId: String(l._id),
          leadName: l.name,
          leadPhone: l.phone,
          leadVertical: l.vertical || 'broker_os',
          assignedAgentName: l.assignedAgentName || '',
          ...reg,
          daysLeft
        });
      }
    }

    flattened.sort(
      (a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime()
    );

    const summary = {
      total: flattened.length,
      accepted: flattened.filter((r) => r.status === 'Accepted' || r.status === 'Converted').length,
      rejected: flattened.filter((r) => r.status === 'Rejected - Duplicate').length,
      expiringSoon: flattened.filter((r) => r.status === 'Accepted' && r.daysLeft <= 7).length
    };

    res.json({ success: true, registrations: flattened.slice(0, 200), summary });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/leads/:id/registrations', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'lead ID')) return;

    const result = await registerLeadWithDeveloper({
      tenantId,
      leadId: req.params.id,
      developerName: req.body?.developerName,
      projectName: req.body?.projectName,
      validityDays: req.body?.validityDays,
      submittedVia: req.body?.submittedVia,
      channelPartnerName: req.body?.channelPartnerName,
      notes: req.body?.notes,
      actor: req.user?.email || req.body?.registeredBy
    });

    res.status(201).json({ success: true, ...result });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/leads/:id/registrations/:regCode', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'lead ID')) return;

    const lead = await RealEstateLead.findOne({ _id: req.params.id, tenantId });
    if (!lead) return res.status(404).json({ success: false, error: 'Client not found.' });

    const reg = (lead.developerRegistrations || []).find(
      (r: any) => r.registrationCode === req.params.regCode
    );
    if (!reg) {
      return res.status(404).json({ success: false, error: 'Registration record not found.' });
    }

    const allowedStatuses = new Set([
      'Submitted',
      'Accepted',
      'Rejected - Duplicate',
      'Expired',
      'Converted'
    ]);
    if (req.body?.status && allowedStatuses.has(req.body.status)) {
      reg.status = req.body.status;
      if (req.body.status === 'Rejected - Duplicate' && req.body?.conflictReason) {
        reg.conflictReason = String(req.body.conflictReason).trim();
      } else if (req.body.status === 'Accepted') {
        reg.conflictReason = undefined;
      }
    }

    const renewDays = Number(req.body?.renewDays || 0);
    if (renewDays > 0) {
      const baseTs = Math.max(Date.now(), reg.expiresAt ? new Date(reg.expiresAt).getTime() : Date.now());
      reg.expiresAt = new Date(baseTs + Math.min(180, renewDays) * 86400000);
      reg.validityDays = Number(reg.validityDays || 45) + Math.min(180, renewDays);
      reg.status = 'Accepted';
    }

    lead.activities = lead.activities || [];
    lead.activities.push({
      type: 'Note',
      summary: `Registration ${reg.registrationCode} (${reg.developerName}) updated to ${reg.status}${
        renewDays > 0 ? ` (+${renewDays}d renewed)` : ''
      }.`,
      actor: req.user?.email || 'Partner Desk',
      createdAt: new Date()
    });

    await lead.save();
    await broadcastRealtimeEvent(tenantId, 'clients:updated', {
      action: 'registration_updated',
      leadId: lead._id.toString(),
      registrationCode: reg.registrationCode
    });

    res.json({ success: true, registration: reg, lead });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 7. GET /leads/:id/dossier : Full Lead + Customer + Call Records + Chats ───
router.get('/leads/:id/dossier', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'lead ID')) return;

    const lead = await RealEstateLead.findOne({ _id: req.params.id, tenantId });
    if (!lead) return res.status(404).json({ success: false, error: 'Client not found.' });

    const customer = await syncDeveloperLeadToCustomer(lead, {
      createIfMissing: false,
      syncTagsReplace: false,
      skipBroadcast: true
    });

    const cleanPhone = normalizeClientPhone(lead.phone);
    const digits = cleanPhone.replace(/[^0-9]/g, '');
    const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;

    const callQueryOr: any[] = [{ leadId: lead._id }];
    if (customer?._id) callQueryOr.push({ customerId: customer._id });
    if (tail10) callQueryOr.push({ phone: { $regex: `${tail10}$` } });

    const calls = mongoose.Types.ObjectId.isValid(tenantId)
      ? await CallRecord.find({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          $or: callQueryOr
        })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
      : [];

    const recentMessages =
      customer?._id && mongoose.Types.ObjectId.isValid(tenantId)
        ? (
            await Message.find({
              tenantId: new mongoose.Types.ObjectId(tenantId),
              customerId: customer._id,
              isDeleted: { $ne: true }
            })
              .sort({ createdAt: -1 })
              .limit(15)
              .lean()
          ).reverse()
        : [];

    const serializedLead =
      typeof (lead as any).toObject === 'function' ? (lead as any).toObject() : lead;

    res.json({
      success: true,
      lead: {
        ...serializedLead,
        inContacts: Boolean(customer)
      },
      customer,
      calls,
      recentMessages
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 8. POST /leads/:id/sync-chat : Ensure Customer exists & return for Chats ──
router.post('/leads/:id/sync-chat', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'lead ID')) return;

    const lead = await RealEstateLead.findOne({ _id: req.params.id, tenantId });
    if (!lead) return res.status(404).json({ success: false, error: 'Client not found.' });

    const customer = await syncDeveloperLeadToCustomer(lead, {
      createIfMissing: true,
      syncTagsReplace: false
    });

    res.json({
      success: true,
      lead,
      customer
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 9. POST /leads/:id/followup-whatsapp : 1-Click Missed Call WA Follow-Up ───
router.post('/leads/:id/followup-whatsapp', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'lead ID')) return;

    const lead = await RealEstateLead.findOne({ _id: req.params.id, tenantId });
    if (!lead) return res.status(404).json({ success: false, error: 'Client not found.' });

    const customer = await syncDeveloperLeadToCustomer(lead, {
      createIfMissing: true,
      syncTagsReplace: false
    });
    if (!customer) {
      return res.status(400).json({ success: false, error: 'Could not sync contact for WhatsApp dispatch.' });
    }

    const customMessage =
      String(req.body?.message || '').trim() ||
      `Hello ${lead.name}, we just tried reaching you regarding ${
        lead.interestedProject || 'your property inquiry'
      }. Please reply with a convenient time for a quick call or site visit details.`;

    let dispatchedLive = false;
    try {
      const smartRes = await sendWhatsAppSmartMessage({
        tenantId,
        customerId: customer._id.toString(),
        customText: customMessage,
        senderRole: 'agent'
      });
      dispatchedLive = Boolean(smartRes && smartRes.wamid);
    } catch {
      // Fallback: store message in thread cleanly when WhatsApp channel is not live in local dev
    }

    if (!dispatchedLive) {
      const fallbackMsg = await Message.create({
        tenantId: customer.tenantId,
        customerId: customer._id,
        senderName: req.user?.email || lead.assignedAgentName || 'Sales Desk',
        senderType: 'agent',
        direction: 'outbound',
        isInternalNote: false,
        messageType: 'text',
        status: 'sent',
        content: customMessage
      });
      customer.lastInteraction = new Date();
      await customer.save();
      await broadcastRealtimeEvent(tenantId, 'message:new', {
        customerId: customer._id.toString(),
        message: fallbackMsg
      });
    }

    lead.activities = lead.activities || [];
    lead.activities.push({
      type: 'WhatsApp',
      summary: `Sent missed-call WhatsApp follow-up: "${customMessage.slice(0, 120)}"`,
      actor: req.user?.email || lead.assignedAgentName || 'Sales Desk',
      createdAt: new Date()
    });
    lead.lastContactedAt = new Date();
    await lead.save();

    res.json({
      success: true,
      dispatchedLive,
      lead,
      customer
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
