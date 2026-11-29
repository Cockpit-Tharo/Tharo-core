import { z } from 'zod';
import RealEstateCampaign from '../../../../models/real_estate/RealEstateCampaign';
import RealEstatePortalRequest from '../../../../models/real_estate/RealEstatePortalRequest';
import MetaTemplate from '../../../templates/MetaTemplate';
import Customer from '../../../messaging/Customer';
import { sendWhatsAppSmartMessage } from '../../../messaging/smartInterceptor';
import { BrokerToolDefinition } from '../types';
import { formatINR, normalizeIndianPhone, parseIndianCurrency } from '../formatters';
import { isStepRef, resolveApprovedMetaTemplate, resolveClient } from '../entityResolver';

export const growthWhatsappTools: BrokerToolDefinition[] = [
  {
    name: 'growth.campaigns_list_or_create',
    domain: 'GROWTH_WHATSAPP',
    title: 'Indian Ad Campaigns (Meta / Google / Portals)',
    description: 'Lists active Indian real estate campaigns (mode="list") or creates a new INR campaign (mode="create") — strictly India channels only.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'marketing',
    handbookHint: '{ mode: "list"|"create", name?: string, channel?: "Meta Ads (Instagram / FB)"|"Google Search & YouTube"|"99acres & MagicBricks"|"CP Roadshow & Events"|"Print & Hoarding", linkedProject?: string, budget?: number, reraDisclaimerText?: string }',
    inputSchema: z.object({
      mode: z.enum(['list', 'create']).default('list'),
      name: z.string().optional(),
      channel: z
        .enum([
          'Meta Ads (Instagram / FB)',
          'Google Search & YouTube',
          '99acres & MagicBricks',
          'CP Roadshow & Events',
          'Print & Hoarding'
        ])
        .optional(),
      linkedProject: z.string().optional(),
      budget: z.union([z.number(), z.string()]).optional(),
      reraDisclaimerText: z.string().optional()
    }),
    prepare: async (args) => {
      if (args.mode === 'list') {
        return { resolvedArgs: args, previewFields: [{ key: 'mode', label: 'Action', value: 'List campaigns' }], preFlightWarnings: [] };
      }
      const budgetNum = parseIndianCurrency(args.budget);
      if (!args.name || !args.linkedProject || !budgetNum) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: 'To create a campaign, please provide Campaign Name, Linked Project, and Budget in INR.'
        };
      }
      return {
        resolvedArgs: { ...args, budget: budgetNum },
        previewFields: [
          { key: 'name', label: 'Campaign', value: args.name, editable: true },
          { key: 'channel', label: 'Channel', value: args.channel || 'Meta Ads (Instagram / FB)' },
          { key: 'linkedProject', label: 'Project', value: args.linkedProject, editable: true },
          { key: 'budget', label: 'Budget', value: formatINR(budgetNum) }
        ],
        preFlightWarnings: [],
        title: `Create Campaign: ${args.name}`,
        deepLinkTab: 'marketing'
      };
    },
    execute: async (args, ctx) => {
      if (args.mode === 'list') {
        const list = await RealEstateCampaign.find({ tenantId: ctx.tenantId }).sort({ updatedAt: -1 }).limit(10).lean();
        return {
          success: true,
          summary: `Found ${list.length} campaign(s).`,
          deepLinkTab: 'marketing',
          data: { campaigns: list },
          cards: (list as any[]).map((c) => ({
            title: c.name,
            subtitle: `${c.channel} · ${c.linkedProject}`,
            badge: c.status,
            deepLinkTab: 'marketing',
            metrics: [
              { label: 'Budget / Spent', value: `${formatINR(c.spent)} / ${formatINR(c.budget)}` },
              { label: 'Leads / Visits', value: `${c.leadsCount} / ${c.siteVisitsCount}` }
            ]
          }))
        };
      }

      const budgetNum = parseIndianCurrency(args.budget) || 0;
      const created = await RealEstateCampaign.create({
        tenantId: ctx.tenantId,
        name: args.name!.trim(),
        channel: args.channel || 'Meta Ads (Instagram / FB)',
        linkedProject: args.linkedProject!.trim(),
        country: 'IN',
        currency: 'INR',
        budget: budgetNum,
        spent: 0,
        status: 'Active',
        reraDisclaimerText: args.reraDisclaimerText
      });

      return {
        success: true,
        summary: `Created campaign "${created.name}" for ${created.linkedProject} (${formatINR(budgetNum)}).`,
        affectedModel: 'RealEstateCampaign',
        affectedId: String(created._id),
        deepLinkTab: 'marketing',
        outputs: { campaignId: String(created._id) },
        undo: { operation: 'DELETE', modelName: 'RealEstateCampaign', documentId: String(created._id) }
      };
    }
  },
  {
    name: 'growth.request_portal_integration',
    domain: 'GROWTH_WHATSAPP',
    title: 'Request Indian Portal Integration',
    description: 'Submits an onboarding request for 99acres, MagicBricks, Housing.com, NoBroker, Meta Lead Ads, or Google Ads lead capture.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'marketing',
    handbookHint: '{ portalName: "99acres"|"MagicBricks"|"Housing.com"|"NoBroker"|"Meta Lead Ads"|"Google Ads", city?: string, contactPerson: string, contactPhone: string, monthlyLeadVolume?: string, notes?: string }',
    inputSchema: z.object({
      portalName: z.enum(['99acres', 'MagicBricks', 'Housing.com', 'NoBroker', 'Meta Lead Ads', 'Google Ads']),
      city: z.string().optional(),
      contactPerson: z.string().min(1),
      contactPhone: z.string().min(6),
      monthlyLeadVolume: z.string().optional(),
      notes: z.string().optional()
    }),
    prepare: async (args) => ({
      resolvedArgs: { ...args, contactPhone: normalizeIndianPhone(args.contactPhone) },
      previewFields: [
        { key: 'portalName', label: 'Portal', value: args.portalName },
        { key: 'city', label: 'City', value: args.city || 'Mumbai', editable: true },
        { key: 'contactPerson', label: 'Contact Person', value: args.contactPerson, editable: true },
        { key: 'contactPhone', label: 'Phone', value: normalizeIndianPhone(args.contactPhone), editable: true }
      ],
      preFlightWarnings: [],
      title: `Request Portal Sync: ${args.portalName}`,
      deepLinkTab: 'marketing'
    }),
    execute: async (args, ctx) => {
      const created = await RealEstatePortalRequest.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        portalName: args.portalName,
        city: args.city || 'Mumbai',
        monthlyLeadVolume: args.monthlyLeadVolume || '100-500 / month',
        contactPerson: args.contactPerson.trim(),
        contactPhone: normalizeIndianPhone(args.contactPhone),
        notes: args.notes,
        status: 'Requested',
        requestedBy: ctx.userName || 'Advisor'
      });

      return {
        success: true,
        summary: `Submitted ${created.portalName} portal integration request for ${created.city}.`,
        affectedModel: 'RealEstatePortalRequest',
        affectedId: String(created._id),
        deepLinkTab: 'marketing',
        undo: { operation: 'DELETE', modelName: 'RealEstatePortalRequest', documentId: String(created._id) }
      };
    }
  },
  {
    name: 'whatsapp.list_approved_templates',
    domain: 'GROWTH_WHATSAPP',
    title: 'List Approved Meta WhatsApp Templates',
    description: 'Lists Meta templates with status === APPROVED available for outbound client WhatsApp updates.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'marketing',
    handbookHint: '{}',
    inputSchema: z.object({}),
    execute: async (_args, ctx) => {
      const list = await MetaTemplate.find({ tenantId: ctx.tenantId, status: 'APPROVED' })
        .select('name category language')
        .limit(20)
        .lean();
      return {
        success: true,
        summary:
          list.length > 0
            ? `Found ${list.length} Meta-approved WhatsApp template(s).`
            : 'No APPROVED Meta WhatsApp templates found for this workspace. Submit and approve a template in Templates first.',
        deepLinkTab: 'marketing',
        data: { templates: list },
        cards: (list as any[]).map((t) => ({
          title: t.name,
          subtitle: `Category: ${t.category || 'UTILITY'} · Language: ${t.language || 'en'}`,
          badge: 'APPROVED',
          deepLinkTab: 'marketing'
        }))
      };
    }
  },
  {
    name: 'whatsapp.send_approved_template',
    domain: 'GROWTH_WHATSAPP',
    title: 'Send Approved WhatsApp Template',
    description: 'Sends a verified Meta APPROVED WhatsApp template to a client (strict manual confirmation only — never auto-runs, cannot be undone once dispatched).',
    riskTier: 'T3',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'leads',
    handbookHint: '{ clientQuery: string, templateName?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      templateName: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const clientRes = await resolveClient(ctx.tenantId, args.clientQuery);
      if (clientRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'clientQuery',
            entityType: 'client',
            prompt: `Multiple clients matched "${args.clientQuery}". Pick the WhatsApp recipient:`,
            candidates: clientRes.candidates!
          }
        };
      }
      if (clientRes.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Client "${args.clientQuery}" not found.` };
      }

      const tplRes = await resolveApprovedMetaTemplate(ctx.tenantId, args.templateName);
      if (tplRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'templateName',
            entityType: 'template',
            prompt: 'Select which APPROVED Meta WhatsApp template to send:',
            candidates: tplRes.candidates!
          }
        };
      }
      if (tplRes.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: args.templateName
            ? `Template "${args.templateName}" is not APPROVED by Meta. Ask "list approved WhatsApp templates" to view verified templates.`
            : 'No APPROVED Meta WhatsApp templates exist in this workspace yet. Approve a template in Meta Templates before sending.'
        };
      }

      const tpl = tplRes.doc;
      const recipientLabel =
        clientRes.status === 'FOUND'
          ? `${clientRes.doc.name} (${clientRes.doc.phone})`
          : isStepRef(args.clientQuery)
          ? 'From earlier step'
          : args.clientQuery;

      return {
        resolvedArgs: {
          clientQuery: clientRes.status === 'FOUND' ? String(clientRes.doc._id) : args.clientQuery,
          templateName: tpl.name
        },
        previewFields: [
          { key: 'recipient', label: 'Recipient', value: recipientLabel },
          { key: 'templateName', label: 'Approved Template', value: tpl.name },
          { key: 'language', label: 'Language', value: tpl.language || 'en' }
        ],
        preFlightWarnings: ['External WhatsApp dispatch via Meta API cannot be undone once confirmed.'],
        title: `Send WhatsApp: ${tpl.name}`,
        deepLinkTab: 'leads'
      };
    },
    execute: async (args, ctx) => {
      const tpl = (await MetaTemplate.findOne({
        tenantId: ctx.tenantId,
        name: args.templateName,
        status: 'APPROVED'
      }).lean()) as any;
      if (!tpl) {
        return { success: false, summary: `Blocked: Template "${args.templateName}" is not APPROVED by Meta.` };
      }

      const clientRes = await resolveClient(ctx.tenantId, args.clientQuery);
      if (clientRes.status !== 'FOUND' || !clientRes.doc) {
        return { success: false, summary: 'Recipient client not found.' };
      }

      const phone = normalizeIndianPhone(clientRes.doc.phone);
      let customer = await Customer.findOne({ tenantId: ctx.tenantId, phone });
      if (!customer) {
        customer = await Customer.create({
          tenantId: ctx.tenantId,
          phone,
          name: clientRes.doc.name,
          chatStatus: 'open'
        });
      }

      await sendWhatsAppSmartMessage({
        tenantId: ctx.tenantId,
        customerId: String(customer._id),
        templateName: tpl.name,
        templateLanguage: tpl.language || 'en'
      });

      return {
        success: true,
        summary: `Dispatched approved WhatsApp template "${tpl.name}" to ${clientRes.doc.name} (${phone}).`,
        affectedModel: 'Customer',
        affectedId: String(customer._id),
        deepLinkTab: 'leads',
        undo: { operation: 'NONE' }
      };
    }
  }
];
