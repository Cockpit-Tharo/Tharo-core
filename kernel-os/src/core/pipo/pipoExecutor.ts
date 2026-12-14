import mongoose from 'mongoose';
import Customer from '../messaging/Customer';
import Tenant from '../tenant/Tenant';
import MetaTemplate from '../templates/MetaTemplate';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonClient from '../../models/salon/SalonClient';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonService from '../../models/salon/SalonService';
import SalonStaff from '../../models/salon/SalonStaff';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import DentalAppointment from '../../models/dental/DentalAppointment';
import { SalonAdapter } from '../../adapters/salon/SalonAdapter';
import { holdSlot } from '../../connectors/calendar/slotReservationEngine';
import { PIPO_HARD_CAPS } from '../wallet/walletService';
import { runGeminiAdvisorOrChat } from '../ai/geminiService';
import { PipoParsedCommand, PipoExecutionResult } from './pipoTypes';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getSalonTenantScope(tenantId: string): Promise<string[]> {
  if (tenantId === 'tharo-demo') return ['tharo-demo'];
  const tenant = /^[0-9a-fA-F]{24}$/.test(tenantId)
    ? await Tenant.findById(tenantId).select('slug').lean()
    : null;
  if ((tenant as any)?.slug === 'tharo-demo') {
    return [tenantId, 'tharo-demo'];
  }
  return [tenantId];
}

// In-memory undo storage with 60-second time-to-live (bounded size)
interface IUndoRecord {
  token: string;
  tenantId?: string;
  action: string;
  revert: () => Promise<void>;
  expiresAt: number;
}

const undoRegistry = new Map<string, IUndoRecord>();

function registerUndoRecord(record: IUndoRecord) {
  if (undoRegistry.size > 1000) {
    const now = Date.now();
    for (const [k, v] of undoRegistry.entries()) {
      if (now > v.expiresAt) undoRegistry.delete(k);
    }
  }
  undoRegistry.set(record.token, record);
}

/**
 * Mandatory MetaTemplate APPROVED check before staging WhatsApp / Broadcast dispatches.
 */
async function validateApprovedTemplateForStaging(
  tenantId: string,
  requestedTemplateName?: string
): Promise<
  | { ok: true; template: any }
  | { ok: false; errorCode: string; summary: string; availableTemplates: string[] }
> {
  const tenantFilter = mongoose.Types.ObjectId.isValid(tenantId)
    ? { tenantId: new mongoose.Types.ObjectId(tenantId) }
    : {};

  const approvedTemplates = await MetaTemplate.find({
    ...tenantFilter,
    status: 'APPROVED'
  })
    .select('name displayName category language bodyVariableCount plainTextBody')
    .limit(10)
    .lean();

  const availableNames = approvedTemplates.map((t: any) => t.name);
  const cleanRequested = String(requestedTemplateName || '').trim();

  if (!cleanRequested) {
    return {
      ok: false,
      errorCode: 'TEMPLATE_REQUIRED',
      summary: availableNames.length > 0
        ? `Please specify an approved Meta template before sending. Available approved templates: ${availableNames.join(', ')}`
        : 'No Meta-approved WhatsApp templates found for this workspace. Approve a template under Templates first.',
      availableTemplates: availableNames
    };
  }

  const matched = approvedTemplates.find(
    (t: any) =>
      t.name?.toLowerCase() === cleanRequested.toLowerCase() ||
      t.displayName?.toLowerCase() === cleanRequested.toLowerCase()
  );

  if (matched) {
    return { ok: true, template: matched };
  }

  const existingNonApproved = await MetaTemplate.findOne({
    ...tenantFilter,
    $or: [
      { name: { $regex: `^${escapeRegex(cleanRequested)}$`, $options: 'i' } },
      { displayName: { $regex: `^${escapeRegex(cleanRequested)}$`, $options: 'i' } }
    ]
  })
    .select('name status rejectionReason')
    .lean();

  if (existingNonApproved) {
    return {
      ok: false,
      errorCode: `TEMPLATE_${String((existingNonApproved as any).status || 'UNAPPROVED').toUpperCase()}`,
      summary: `Template "${(existingNonApproved as any).name}" is currently ${(existingNonApproved as any).status}${(existingNonApproved as any).rejectionReason ? ` (${(existingNonApproved as any).rejectionReason})` : ''} and cannot be dispatched until Meta approves it.`,
      availableTemplates: availableNames
    };
  }

  return {
    ok: false,
    errorCode: 'TEMPLATE_NOT_APPROVED',
    summary: availableNames.length > 0
      ? `Approved template "${cleanRequested}" was not found. Approved options: ${availableNames.join(', ')}`
      : `Approved template "${cleanRequested}" was not found and no approved templates exist on this tenant yet.`,
    availableTemplates: availableNames
  };
}

/**
 * Strict Read-Only DB Q&A (Hard-capped <= 25 rows returned).
 */
async function executeWorkspaceQuery(
  tenantId: string,
  vertical: string,
  topic: string = 'pipeline',
  rawTranscript: string = ''
): Promise<PipoExecutionResult> {
  const MAX_ROWS = PIPO_HARD_CAPS.MAX_QA_DB_ROWS; // 25 rows hard cap
  const lower = `${topic} ${rawTranscript}`.toLowerCase();

  if (vertical === 'salon') {
    const scope = await getSalonTenantScope(tenantId);
    if (lower.includes('stock') || lower.includes('inventory') || lower.includes('product')) {
      const products = await SalonProduct.find({ tenantId: { $in: scope }, isActive: true })
        .select('name sku stockLevel lowStockThreshold category price')
        .lean();
      const lowStock = products.filter((p: any) => Number(p.stockLevel ?? 0) <= Number(p.lowStockThreshold ?? 5)).slice(0, MAX_ROWS);
      return {
        success: true,
        action: 'QUERY_WORKSPACE',
        summary: `Found ${lowStock.length} low-stock salon product(s) out of ${products.length} active SKU(s): ${lowStock.slice(0, 5).map((p: any) => `${p.name} (${p.stockLevel} left)`).join(', ') || 'All stocked well'}.`,
        affectedModel: 'WorkspaceQuery',
        advisorCards: lowStock.slice(0, 5).map((p: any) => ({
          title: p.name,
          metric: `${p.stockLevel} left`,
          detail: `Threshold ${p.lowStockThreshold ?? 5} · ${p.category || 'Retail'}`
        }))
      };
    }

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const appointments = await SalonAppointment.find({
      tenantId: { $in: scope },
      scheduledTime: { $gte: startOfDay }
    })
      .select('clientName serviceName stylistName status price scheduledTime')
      .sort({ scheduledTime: 1 })
      .limit(MAX_ROWS)
      .lean();

    const revenue = appointments
      .filter((a: any) => a.status === 'completed')
      .reduce((acc: number, a: any) => acc + Number(a.price || 0), 0);

    return {
      success: true,
      action: 'QUERY_WORKSPACE',
      summary: `Today's Salon summary (≤${MAX_ROWS} rows): ${appointments.length} scheduled booking(s), completed revenue ₹${revenue.toLocaleString('en-IN')}.`,
      affectedModel: 'WorkspaceQuery',
      advisorCards: appointments.slice(0, 5).map((a: any) => ({
        title: `${a.clientName} — ${a.serviceName}`,
        metric: a.status,
        detail: `${a.stylistName || 'Stylist'} · ₹${Number(a.price || 0).toLocaleString('en-IN')}`
      }))
    };
  }

  if (vertical === 'broker_os' || vertical === 'developer_os' || vertical === 'real_estate') {
    const vertFilter =
      vertical === 'broker_os'
        ? { vertical: 'broker_os' }
        : { $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] };

    if (lower.includes('visit')) {
      const visits = await RealEstateSiteVisit.find({ tenantId, ...vertFilter })
        .select('clientName projectNameOrProperty scheduledAt status agentName')
        .sort({ scheduledAt: -1 })
        .limit(MAX_ROWS)
        .lean();
      return {
        success: true,
        action: 'QUERY_WORKSPACE',
        summary: `Showing ${visits.length} recent site visit(s) (≤${MAX_ROWS} cap).`,
        affectedModel: 'WorkspaceQuery',
        advisorCards: visits.slice(0, 5).map((v: any) => ({
          title: `${v.clientName} @ ${v.projectNameOrProperty}`,
          metric: v.status,
          detail: `Advisor: ${v.agentName}`
        }))
      };
    }

    const query: any = { tenantId, ...vertFilter };
    if (lower.includes('sla') || lower.includes('breach') || lower.includes('overdue')) {
      query.slaStatus = 'breached';
    } else if (lower.includes('hot')) {
      query.rating = 'Hot';
    }

    const leads = await RealEstateLead.find(query)
      .select('name phone stage rating slaStatus interestedProject assignedAgentName budgetMax')
      .sort({ updatedAt: -1 })
      .limit(MAX_ROWS)
      .lean();

    const breachedCount = leads.filter((l: any) => l.slaStatus === 'breached').length;
    const hotCount = leads.filter((l: any) => l.rating === 'Hot').length;

    return {
      success: true,
      action: 'QUERY_WORKSPACE',
      summary: `Queried ${leads.length} lead(s) (≤${MAX_ROWS} row cap): ${hotCount} Hot, ${breachedCount} SLA breached. Top: ${leads.slice(0, 3).map((l: any) => `${l.name} (${l.stage})`).join(', ') || 'No matching leads'}.`,
      affectedModel: 'WorkspaceQuery',
      advisorCards: leads.slice(0, 5).map((l: any) => ({
        title: `${l.name} · ${l.stage}`,
        metric: l.slaStatus === 'breached' ? 'SLA Breached' : (l.rating || 'Warm'),
        detail: `${l.interestedProject || 'General'}${l.assignedAgentName ? ` · ${l.assignedAgentName}` : ''}`
      }))
    };
  }

  // Dental / Clinic / General
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const appts = await DentalAppointment.find({
    tenantId,
    startTime: { $gte: startOfDay }
  })
    .select('patientName treatmentName doctorName status startTime')
    .sort({ startTime: 1 })
    .limit(MAX_ROWS)
    .lean();

  if (appts.length > 0) {
    return {
      success: true,
      action: 'QUERY_WORKSPACE',
      summary: `Found ${appts.length} clinic appointment(s) today (≤${MAX_ROWS} row cap).`,
      affectedModel: 'WorkspaceQuery',
      advisorCards: appts.slice(0, 5).map((a: any) => ({
        title: `${a.patientName} — ${a.treatmentName || 'Consultation'}`,
        metric: a.status,
        detail: a.doctorName || 'Clinician'
      }))
    };
  }

  const customers = await Customer.find({
    ...(mongoose.Types.ObjectId.isValid(tenantId) ? { tenantId: new mongoose.Types.ObjectId(tenantId) } : {})
  })
    .select('name phone leadStage slaBreached lastInteraction')
    .sort({ lastInteraction: -1 })
    .limit(MAX_ROWS)
    .lean();

  return {
    success: true,
    action: 'QUERY_WORKSPACE',
    summary: `Found ${customers.length} active contact(s) in workspace (≤${MAX_ROWS} row cap).`,
    affectedModel: 'WorkspaceQuery',
    advisorCards: customers.slice(0, 5).map((c: any) => ({
      title: c.name,
      metric: c.slaBreached ? 'SLA Breached' : (c.leadStage || 'open'),
      detail: c.phone
    }))
  };
}

/**
 * Grounded CRM Business Advice (Compact 5-row snapshot + temp 0.2 + 1-click action chips).
 */
async function executeBusinessAdvice(
  tenantId: string,
  vertical: string,
  question: string
): Promise<PipoExecutionResult> {
  const MAX_SNAP = PIPO_HARD_CAPS.MAX_DIAGNOSTIC_SNAPSHOT_ROWS; // 5 rows

  if (vertical === 'broker_os' || vertical === 'developer_os' || vertical === 'real_estate') {
    const vertFilter =
      vertical === 'broker_os'
        ? { vertical: 'broker_os' }
        : { $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] };

    const [priorityLeads, activeProjects] = await Promise.all([
      RealEstateLead.find({ tenantId, ...vertFilter, stage: { $nin: ['Booked', 'Lost'] } })
        .select('name phone rating stage slaStatus interestedProject budgetMax lastCallSummary')
        .sort({ slaStatus: -1, score: -1 })
        .limit(MAX_SNAP)
        .lean(),
      RealEstateProject.find({ tenantId })
        .select('name location startingPrice status configurations')
        .limit(MAX_SNAP)
        .lean()
    ]);

    const snapshotText = JSON.stringify({ priorityLeads, activeProjects });
    const playbook = `You are Pipo Business Advisor for ${vertical === 'broker_os' ? 'Channel Partner OS' : 'Developer OS'}.
Give 2-3 concise, high-impact recommendations strictly citing real lead names, SLA status, and project names from the snapshot. Never invent figures. Keep answer under 90 words.`;

    const aiAdvice = await runGeminiAdvisorOrChat({
      systemInstruction: playbook,
      userPrompt: `User Question: ${question}\nWorkspace Snapshot: ${snapshotText}`,
      temperature: 0.2,
      maxOutputTokens: 280,
      usageTracking: { tenantId, mode: 'pipo_copilot' }
    });

    const topLead = priorityLeads[0] as any;
    const summaryText =
      aiAdvice.text ||
      (topLead
        ? `Prioritize ${topLead.name} first (${topLead.rating || 'Warm'}, Stage: ${topLead.stage}, SLA: ${topLead.slaStatus}${topLead.interestedProject ? `, ${topLead.interestedProject}` : ''}).`
        : 'All pipeline leads are currently up to date — focus on nurturing active prospects toward site visits.');

    return {
      success: true,
      action: 'BUSINESS_ADVICE',
      summary: summaryText,
      affectedModel: 'WorkspaceQuery',
      advisorCards: priorityLeads.slice(0, 3).map((l: any) => ({
        title: l.name,
        metric: l.slaStatus === 'breached' ? 'Call First (SLA)' : (l.rating || l.stage),
        detail: `${l.interestedProject || 'No project tagged'}${l.lastCallSummary ? ` · ${l.lastCallSummary.slice(0, 60)}` : ''}`
      })),
      suggestedActions: topLead
        ? [
            {
              label: `Schedule Site Visit for ${topLead.name}`,
              prompt: `Schedule site visit for ${topLead.name} tomorrow at 4 PM`,
              actionType: 'SCHEDULE_SITE_VISIT'
            },
            {
              label: `Move ${topLead.name} to Negotiation`,
              prompt: `Move ${topLead.name} to negotiation stage`,
              actionType: 'MOVE_STAGE'
            }
          ]
        : []
    };
  }

  if (vertical === 'salon') {
    const scope = await getSalonTenantScope(tenantId);
    const [atRiskClients, topServices] = await Promise.all([
      SalonClient.find({ tenantId: { $in: scope } })
        .select('name phone segment totalVisits preferredStylist')
        .sort({ totalVisits: -1 })
        .limit(MAX_SNAP)
        .lean(),
      SalonService.find({ tenantId: { $in: scope }, isActive: true })
        .select('name category price')
        .sort({ price: -1 })
        .limit(MAX_SNAP)
        .lean()
    ]);

    const aiAdvice = await runGeminiAdvisorOrChat({
      systemInstruction:
        'You are Pipo Salon Growth Advisor. Cite exact client & service names from the snapshot. Never invent metrics. Under 80 words.',
      userPrompt: `Question: ${question}\nSnapshot: ${JSON.stringify({ atRiskClients, topServices })}`,
      temperature: 0.2,
      maxOutputTokens: 250,
      usageTracking: { tenantId, mode: 'pipo_copilot' }
    });

    const topClient = atRiskClients[0] as any;
    return {
      success: true,
      action: 'BUSINESS_ADVICE',
      summary:
        aiAdvice.text ||
        (topClient
          ? `Follow up with ${topClient.name} (${topClient.segment}, ${topClient.totalVisits} visits) and pitch high-ticket services like ${(topServices[0] as any)?.name || 'Signature Treatments'}.`
          : 'Focus on rebooking completed chairs within 30 days.'),
      affectedModel: 'WorkspaceQuery',
      advisorCards: atRiskClients.slice(0, 3).map((c: any) => ({
        title: c.name,
        metric: `${c.totalVisits ?? 0} visits`,
        detail: `${c.segment || 'Client'}${c.preferredStylist ? ` · Stylist: ${c.preferredStylist}` : ''}`
      })),
      suggestedActions: topClient
        ? [
            {
              label: `Book ${topClient.name} Tomorrow`,
              prompt: `Book ${(topServices[0] as any)?.name || 'Hair Spa'} for ${topClient.name} tomorrow 4 PM`,
              actionType: 'HOLD_SLOT'
            }
          ]
        : []
    };
  }

  // Clinic / Default advisor
  const topContacts = await Customer.find({
    ...(mongoose.Types.ObjectId.isValid(tenantId) ? { tenantId: new mongoose.Types.ObjectId(tenantId) } : {})
  })
    .select('name phone leadStage slaBreached')
    .sort({ slaBreached: -1, lastInteraction: -1 })
    .limit(MAX_SNAP)
    .lean();

  const aiAdvice = await runGeminiAdvisorOrChat({
    systemInstruction:
      'You are Pipo Clinical Practice Advisor. Cite exact contact names from snapshot. Never make clinical diagnoses or invent numbers. Under 80 words.',
    userPrompt: `Question: ${question}\nSnapshot: ${JSON.stringify({ topContacts })}`,
    temperature: 0.2,
    maxOutputTokens: 250,
    usageTracking: { tenantId, mode: 'pipo_copilot' }
  });

  const first = topContacts[0] as any;
  return {
    success: true,
    action: 'BUSINESS_ADVICE',
    summary:
      aiAdvice.text ||
      (first
        ? `Prioritize calling ${first.name} (${first.slaBreached ? 'SLA breached' : first.leadStage}) to lock consultation follow-up.`
        : 'Zero overdue patient follow-ups in queue right now.'),
    affectedModel: 'WorkspaceQuery',
    advisorCards: topContacts.slice(0, 3).map((c: any) => ({
      title: c.name,
      metric: c.slaBreached ? 'SLA Breached' : (c.leadStage || 'Active'),
      detail: c.phone
    })),
    suggestedActions: first
      ? [
          {
            label: `Book Follow-Up for ${first.name}`,
            prompt: `Book appointment for ${first.name} tomorrow 11 AM`,
            actionType: 'SCHEDULE_APPOINTMENT'
          }
        ]
      : []
  };
}

/**
 * Executes a parsed Pipo command against the CRM data layer.
 */
export async function executePipoCommand(
  tenantId: string,
  command: PipoParsedCommand,
  userId?: string,
  vertical: string = 'clinic',
  branchId: string = 'main'
): Promise<PipoExecutionResult> {
  const { action, entities, summaryText } = command;
  const undoToken = `undo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const registerTenantUndo = (record: Omit<IUndoRecord, 'tenantId'>): void =>
    registerUndoRecord({ ...record, tenantId });

  if (action === 'REJECT_OFF_TOPIC') {
    return {
      success: false,
      action: 'REJECT_OFF_TOPIC',
      errorCode: 'OFF_TOPIC_REJECTED',
      summary: summaryText || 'Pipo AI only handles Tharo OS workspace queries, business advice, bookings, leads, and WhatsApp operations.',
      affectedModel: 'WorkspaceQuery'
    };
  }

  if (action === 'QUERY_WORKSPACE') {
    return executeWorkspaceQuery(tenantId, vertical, entities.queryTopic || 'pipeline', command.rawTranscript);
  }

  if (action === 'BUSINESS_ADVICE') {
    return executeBusinessAdvice(tenantId, vertical, command.rawTranscript);
  }

  // Mandatory APPROVED MetaTemplate Check across ALL verticals before staging WhatsApp/Broadcast
  if (action === 'STAGE_WHATSAPP' || action === 'DISPATCH_BROADCAST') {
    const validation = await validateApprovedTemplateForStaging(tenantId, entities.templateName);
    if (!validation.ok) {
      return {
        success: false,
        action,
        errorCode: validation.errorCode,
        summary: validation.summary,
        availableTemplates: validation.availableTemplates,
        affectedModel: 'Message'
      };
    }

    return {
      success: true,
      action,
      summary: summaryText || `Validated approved template "${validation.template.name}" and staged WhatsApp confirmation card`,
      affectedModel: 'Message',
      requiresConfirmation: true,
      stagedPayload: {
        ...entities,
        templateName: validation.template.name,
        templateCategory: validation.template.category,
        templateLanguage: validation.template.language,
        templateBodyPreview: validation.template.plainTextBody || ''
      }
    };
  }

  // Real Estate (Broker OS / Developer OS) specific actions
  if (vertical === 'broker_os' || vertical === 'developer_os' || vertical === 'real_estate') {
    const targetVert = vertical === 'broker_os' ? 'broker_os' : 'developer_os';

    if (action === 'SCHEDULE_SITE_VISIT') {
      const clientName = (entities.customerName || 'Client').trim();
      const phone = entities.phone || '+919876543210';
      const projectName = entities.projectName || 'Skyline Elysium Towers';
      const scheduledAt = entities.scheduledAt ? new Date(entities.scheduledAt) : new Date(Date.now() + 24 * 3600 * 1000);

      const visit = await RealEstateSiteVisit.create({
        tenantId,
        vertical: targetVert,
        clientName,
        clientPhone: phone,
        agentName: entities.advisorName || 'Sales Advisor',
        projectNameOrProperty: projectName,
        scheduledAt,
        status: 'Booked',
        notes: `Scheduled via Pipo AI: ${command.rawTranscript}`
      });

      registerTenantUndo({
        token: undoToken,
        action,
        expiresAt: Date.now() + 60000,
        revert: async () => {
          await RealEstateSiteVisit.deleteOne({ _id: visit._id });
        }
      });

      return {
        success: true,
        action,
        summary: summaryText || `Scheduled site visit for ${clientName} at ${projectName}`,
        affectedModel: 'RealEstateSiteVisit',
        affectedId: visit._id.toString(),
        undoToken
      };
    }

    if (action === 'MOVE_STAGE' && entities.customerName) {
      const lead = await RealEstateLead.findOne({
        tenantId,
        name: { $regex: escapeRegex(entities.customerName), $options: 'i' }
      });
      if (lead) {
        const prevStage = lead.stage;
        const stageMap: Record<string, any> = {
          new: 'New',
          contacted: 'Contacted',
          visited: 'Visited',
          negotiation: 'Negotiation',
          booked: 'Booked',
          closed_won: 'Booked',
          lost: 'Lost'
        };
        const nextStage = stageMap[String(entities.stage || entities.status || 'contacted').toLowerCase()] || 'Contacted';
        lead.stage = nextStage;
        await lead.save();

        registerTenantUndo({
          token: undoToken,
          action,
          expiresAt: Date.now() + 60000,
          revert: async () => {
            await RealEstateLead.updateOne({ _id: lead._id }, { $set: { stage: prevStage } });
          }
        });

        return {
          success: true,
          action,
          summary: `Moved ${lead.name} from ${prevStage} to ${nextStage}`,
          affectedModel: 'RealEstateLead',
          affectedId: lead._id.toString(),
          undoToken
        };
      }
    }
  }

  if (vertical === 'salon') {
    const tenantScope = await getSalonTenantScope(tenantId);

    switch (action) {
      case 'CREATE_LEAD': {
        const rawName = (entities.customerName || 'New Salon Client').trim();
        const phone = entities.phone || `+91 90000 ${String(Date.now()).slice(-5)}`;
        const segment = entities.verticalFields?.segment || entities.status || 'New';

        let client = entities.phone
          ? await SalonClient.findOne({ tenantId: { $in: tenantScope }, phone: entities.phone })
          : await SalonClient.findOne({
              tenantId: { $in: tenantScope },
              name: { $regex: `^${escapeRegex(rawName)}$`, $options: 'i' }
            });

        let isNew = false;
        let previousSnapshot: { segment?: string; generalNotes?: string; preferredStylist?: string; tags?: string[] } | null = null;

        if (!client) {
          isNew = true;
          client = await SalonClient.create({
            tenantId,
            branchId,
            name: rawName,
            phone,
            gender: 'female',
            segment: ['VIP', 'Regular', 'New', 'At-Risk', 'Inactive'].includes(segment) ? segment : 'New',
            membershipTier: segment === 'VIP' ? 'Gold' : 'None',
            preferredStylist: entities.verticalFields?.preferredStylist,
            generalNotes: entities.notes || (!entities.phone ? 'Added via Pipo AI — please confirm WhatsApp number' : 'Added via Pipo AI'),
            tags: ['#pipo-voice', segment],
            loyaltyPoints: 0,
            walletBalance: 0,
            totalVisits: 0,
            totalSpent: 0
          });
        } else {
          previousSnapshot = {
            segment: client.segment,
            generalNotes: client.generalNotes,
            preferredStylist: client.preferredStylist,
            tags: [...(client.tags || [])]
          };
          if (['VIP', 'Regular', 'New', 'At-Risk', 'Inactive'].includes(segment)) {
            client.segment = segment;
          }
          if (entities.verticalFields?.preferredStylist) {
            client.preferredStylist = entities.verticalFields.preferredStylist;
          }
          if (entities.notes) {
            client.generalNotes = client.generalNotes ? `${client.generalNotes}\n${entities.notes}` : entities.notes;
          }
          if (!client.tags.includes('#pipo-voice')) client.tags.push('#pipo-voice');
          await client.save();
        }

        if (entities.phone && /^[0-9a-fA-F]{24}$/.test(tenantId)) {
          try {
            const existingCustomer = await Customer.findOne({ tenantId, phone: entities.phone });
            if (!existingCustomer) {
              await Customer.create({
                tenantId: new mongoose.Types.ObjectId(tenantId),
                phone: entities.phone,
                name: rawName,
                chatStatus: 'open',
                leadStage: segment.toLowerCase(),
                tags: ['#pipo-voice', '#salon-client'],
                lastInteraction: new Date(),
                slaBreached: false,
                optOut: false,
                customFields: new Map([['vertical', 'salon'], ['segment', segment]])
              });
            }
          } catch {
            // Non-blocking messaging mirror
          }
        }

        registerTenantUndo({
          token: undoToken,
          action,
          expiresAt: Date.now() + 60000,
          revert: async () => {
            if (isNew) {
              await SalonClient.deleteOne({ _id: client!._id });
            } else if (previousSnapshot) {
              await SalonClient.updateOne({ _id: client!._id }, { $set: previousSnapshot });
            }
          }
        });

        return {
          success: true,
          action,
          summary: summaryText || `Saved ${segment} salon client ${rawName}`,
          affectedModel: 'SalonClient',
          affectedId: client._id.toString(),
          undoToken
        };
      }

      case 'HOLD_SLOT': {
        const scheduledAt = entities.scheduledAt ? new Date(entities.scheduledAt) : new Date(Date.now() + 24 * 3600 * 1000);
        const requestedService = entities.verticalFields?.serviceName || entities.verticalFields?.treatment;
        const requestedStylist = entities.verticalFields?.stylistName || entities.verticalFields?.stylist;

        let serviceDoc = requestedService
          ? await SalonService.findOne({
              tenantId: { $in: tenantScope },
              isActive: true,
              name: { $regex: escapeRegex(String(requestedService).split('&')[0].trim()), $options: 'i' }
            }).lean()
          : null;
        if (!serviceDoc) {
          serviceDoc = await SalonService.findOne({ tenantId: { $in: tenantScope }, isActive: true }).sort({ price: 1 }).lean();
        }

        const serviceName = (serviceDoc as any)?.name || requestedService || 'Precision Layer Cut & Blow Dry';
        const serviceCategory = (serviceDoc as any)?.category || 'Hair & Styling';
        const durationMinutes = Number((serviceDoc as any)?.durationMinutes || 45);
        const price = Number((serviceDoc as any)?.price || 950);

        let staffDoc = requestedStylist
          ? await SalonStaff.findOne({
              tenantId: { $in: tenantScope },
              isActive: true,
              name: { $regex: escapeRegex(String(requestedStylist)), $options: 'i' }
            }).lean()
          : null;
        if (!staffDoc) {
          const allStaff = await SalonStaff.find({
            tenantId: { $in: tenantScope },
            isActive: true,
            status: { $nin: ['off_duty', 'absent'] }
          })
            .sort({ status: 1, name: 1 })
            .lean();
          const catPrefix = serviceCategory.split('&')[0].trim().toLowerCase();
          staffDoc =
            allStaff.find(
              (s: any) =>
                Array.isArray(s.specialties) &&
                s.specialties.some((sp: string) => sp.toLowerCase().includes(catPrefix) || serviceName.toLowerCase().includes(sp.toLowerCase()))
            ) || allStaff[0] || null;
        }

        const stylistName = (staffDoc as any)?.name || requestedStylist || 'Floor Stylist';
        const chairNumber = (staffDoc as any)?.chairNumber || 'Station 1';
        const clientNameInput = entities.customerName?.trim();
        let clientDoc = null;
        let createdClientId: string | null = null;
        if (entities.phone) {
          clientDoc = await SalonClient.findOne({ tenantId: { $in: tenantScope }, phone: entities.phone }).lean();
        }
        if (!clientDoc && clientNameInput) {
          clientDoc = await SalonClient.findOne({
            tenantId: { $in: tenantScope },
            name: { $regex: `^${escapeRegex(clientNameInput)}$`, $options: 'i' }
          }).lean();
        }
        if (!clientDoc && clientNameInput && clientNameInput.toLowerCase() !== 'walk-in client') {
          const createdClient = await SalonClient.create({
            tenantId,
            branchId,
            name: clientNameInput,
            phone: entities.phone || `+91 90000 ${String(Date.now()).slice(-5)}`,
            gender: 'female',
            segment: 'New',
            preferredStylist: stylistName,
            tags: ['#pipo-booking'],
            loyaltyPoints: 0,
            walletBalance: 0,
            totalVisits: 0,
            totalSpent: 0
          });
          clientDoc = createdClient.toObject();
          createdClientId = createdClient._id.toString();
        }

        const finalClientName = (clientDoc as any)?.name || clientNameInput || 'Walk-in Client';
        const finalClientPhone = (clientDoc as any)?.phone || entities.phone || '+91 98000 00000';
        const endTime = new Date(scheduledAt.getTime() + durationMinutes * 60000);

        const appt = await SalonAppointment.create({
          tenantId,
          branchId,
          clientId: (clientDoc as any)?._id?.toString(),
          clientName: finalClientName,
          clientPhone: finalClientPhone,
          serviceId: (serviceDoc as any)?._id?.toString(),
          serviceName,
          serviceCategory,
          stylistId: (staffDoc as any)?._id?.toString(),
          stylistName,
          chairNumber,
          scheduledTime: scheduledAt,
          endTime,
          durationMinutes,
          price,
          status: 'confirmed',
          notes: `Booked via Pipo AI: ${command.rawTranscript}`,
          source: 'manual'
        });

        registerTenantUndo({
          token: undoToken,
          action,
          expiresAt: Date.now() + 60000,
          revert: async () => {
            await SalonAppointment.deleteOne({ _id: appt._id });
            if (createdClientId) {
              await SalonClient.deleteOne({ _id: createdClientId });
            }
          }
        });

        const formattedTime = scheduledAt.toLocaleTimeString('en-IN', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata'
        });

        return {
          success: true,
          action,
          summary: `Booked ${serviceName} for ${finalClientName} with ${stylistName} (${chairNumber}) at ${formattedTime}`,
          affectedModel: 'SalonAppointment',
          affectedId: appt._id.toString(),
          undoToken
        };
      }

      case 'UPDATE_STATUS': {
        const targetStatus = String(entities.status || entities.verticalFields?.status || 'checked_in');
        const apptFilter: any = { tenantId: { $in: tenantScope } };
        if (entities.customerName) {
          apptFilter.clientName = { $regex: escapeRegex(entities.customerName), $options: 'i' };
        }
        const appt = await SalonAppointment.findOne(apptFilter).sort({ scheduledTime: -1 });
        if (!appt) {
          return {
            success: false,
            action,
            summary: `No matching salon appointment found${entities.customerName ? ` for ${entities.customerName}` : ''}`,
            affectedModel: 'SalonAppointment'
          };
        }

        const prevStatus = appt.status;
        appt.status = targetStatus as any;
        await appt.save();

        if (targetStatus === 'completed' && !appt.completionProcessed && appt.clientId && /^[0-9a-fA-F]{24}$/.test(tenantId)) {
          try {
            const clientObj = await SalonClient.findOne({ _id: appt.clientId, tenantId });
            if (clientObj) {
              const customer = await Customer.findOne({ tenantId, phone: clientObj.phone });
              if (customer) {
                await new SalonAdapter().onServiceCompleted(tenantId, customer._id.toString(), { stylistName: appt.stylistName });
              }
            }
            appt.completionProcessed = true;
            await appt.save();
          } catch {
            // Non-blocking
          }
        }

        registerTenantUndo({
          token: undoToken,
          action,
          expiresAt: Date.now() + 60000,
          revert: async () => {
            await SalonAppointment.updateOne({ _id: appt._id }, { $set: { status: prevStatus } });
          }
        });

        return {
          success: true,
          action,
          summary: `Updated ${appt.clientName}'s ${appt.serviceName} slot to ${targetStatus.replace('_', ' ')}`,
          affectedModel: 'SalonAppointment',
          affectedId: appt._id.toString(),
          undoToken
        };
      }

      case 'ADD_NOTE':
      default: {
        const noteText = entities.notes || command.rawTranscript;
        if (entities.customerName) {
          const client = await SalonClient.findOne({
            tenantId: { $in: tenantScope },
            name: { $regex: escapeRegex(entities.customerName), $options: 'i' }
          });
          if (client) {
            const prevNotes = client.generalNotes || '';
            client.generalNotes = prevNotes ? `${prevNotes}\n• ${noteText}` : noteText;
            await client.save();
            registerTenantUndo({
              token: undoToken,
              action: 'ADD_NOTE',
              expiresAt: Date.now() + 60000,
              revert: async () => {
                await SalonClient.updateOne({ _id: client._id }, { $set: { generalNotes: prevNotes } });
              }
            });
            return {
              success: true,
              action: 'ADD_NOTE',
              summary: `Saved voice note to ${client.name}'s salon profile`,
              affectedModel: 'SalonClient',
              affectedId: client._id.toString(),
              undoToken
            };
          }
        }
        return {
          success: true,
          action: 'ADD_NOTE',
          summary: summaryText || `Logged salon voice note: "${noteText.slice(0, 40)}..."`,
          affectedModel: 'SalonClient',
          undoToken
        };
      }
    }
  }

  switch (action) {
    case 'CREATE_LEAD': {
      const phone = entities.phone || '+919876543210';
      const name = entities.customerName || 'New Lead';

      let customer = await Customer.findOne({ tenantId, phone });
      let isNew = false;

      if (!customer) {
        isNew = true;
        customer = new Customer({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          phone,
          name,
          chatStatus: 'open',
          leadStage: entities.status || 'new_lead',
          tags: ['#pipo-voice', '#lead'],
          lastInteraction: new Date(),
          slaBreached: false,
          optOut: false,
          customFields: new Map()
        });
      } else {
        customer.name = name;
        if (entities.status) customer.leadStage = entities.status;
        if (!customer.tags.includes('#pipo-voice')) customer.tags.push('#pipo-voice');
      }

      if (entities.verticalFields) {
        for (const [k, v] of Object.entries(entities.verticalFields)) {
          customer.customFields.set(k, v);
        }
      }

      await customer.save();

      registerTenantUndo({
        token: undoToken,
        action,
        expiresAt: Date.now() + 60000,
        revert: async () => {
          if (isNew) {
            await Customer.deleteOne({ _id: customer!._id, tenantId: customer!.tenantId });
          } else {
            customer!.tags = customer!.tags.filter((t) => t !== '#pipo-voice');
            await customer!.save();
          }
        }
      });

      return {
        success: true,
        action,
        summary: summaryText || `Created lead ${name} (${phone})`,
        affectedModel: 'Customer',
        affectedId: customer._id.toString(),
        undoToken
      };
    }

    case 'HOLD_SLOT': {
      const phone = entities.phone || '+919876543210';
      const name = entities.customerName || 'Consultation Patient';

      let customer = await Customer.findOne({ tenantId, phone });
      if (!customer) {
        customer = await Customer.create({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          phone,
          name,
          chatStatus: 'open',
          leadStage: 'consultation_booked',
          tags: ['#pipo-booking'],
          lastInteraction: new Date(),
          slaBreached: false,
          optOut: false
        });
      }

      const scheduledAt = entities.scheduledAt ? new Date(entities.scheduledAt) : new Date(Date.now() + 24 * 3600 * 1000);
      const doctor = entities.verticalFields?.doctor || 'Dr. Sneha';
      const treatment = entities.verticalFields?.treatment || 'Consultation';

      const reservationResult = await holdSlot({
        tenantId,
        customerId: customer._id.toString(),
        customerPhone: phone,
        resourceId: `dr_${doctor.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        resourceName: doctor,
        serviceName: treatment,
        startTime: scheduledAt,
        durationMinutes: 30,
        holdMinutes: 60,
        notes: `Booked via Pipo voice note for ${name}`
      });

      registerTenantUndo({
        token: undoToken,
        action,
        expiresAt: Date.now() + 60000,
        revert: async () => {
          if (reservationResult.reservation) {
            const SlotReservation = mongoose.model('SlotReservation');
            await SlotReservation.deleteOne({ _id: reservationResult.reservation._id });
          }
        }
      });

      return {
        success: true,
        action,
        summary: summaryText || `Booked appointment for ${name} with ${doctor}`,
        affectedModel: 'Appointment',
        affectedId: reservationResult.reservation?._id?.toString() || customer._id.toString(),
        undoToken
      };
    }

    case 'ADD_NOTE':
    default: {
      const noteText = entities.notes || command.rawTranscript;
      return {
        success: true,
        action: 'ADD_NOTE',
        summary: summaryText || `Logged staff voice note: "${noteText.slice(0, 40)}..."`,
        affectedModel: 'Customer',
        undoToken
      };
    }
  }
}

/**
 * Reverts an action using its 60-second undo token, enforcing tenant ownership.
 */
export async function revertPipoAction(
  undoToken: string,
  callerTenantId?: string
): Promise<{ success: boolean; message: string }> {
  const record = undoRegistry.get(undoToken);
  if (!record) {
    return { success: false, message: 'Undo window has expired or token is invalid.' };
  }

  if (callerTenantId && record.tenantId && record.tenantId !== callerTenantId) {
    return { success: false, message: 'Forbidden: undo token does not belong to this workspace.' };
  }

  if (Date.now() > record.expiresAt) {
    undoRegistry.delete(undoToken);
    return { success: false, message: 'Undo window has expired (exceeded 60 seconds).' };
  }

  try {
    await record.revert();
    undoRegistry.delete(undoToken);
    return { success: true, message: `Successfully reverted ${record.action}.` };
  } catch (err: any) {
    return { success: false, message: `Failed to revert: ${err.message}` };
  }
}
