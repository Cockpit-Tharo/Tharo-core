import mongoose from 'mongoose';
import { z } from 'zod';
import MetaTemplate from '../../../../templates/MetaTemplate';
import Customer from '../../../../messaging/Customer';
import { sendWhatsAppSmartMessage } from '../../../../messaging/smartInterceptor';
import { buildSalonFilter, resolveMongoTenantId } from '../../../../salon/salonHelpers';
import { BrokerToolDefinition } from '../../types';
import { isValidIndianPhoneInput, normalizeIndianPhone } from '../../formatters';
import { isStepRef, resolveApprovedMetaTemplate } from '../../entityResolver';
import { resolveSalonClient } from '../../salonEntityResolver';
import SalonClient from '../../../../../models/salon/SalonClient';
import { syncCustomerToSalonClient } from '../../../../salon/salonCustomerSyncService';

export const salonWhatsappTools: BrokerToolDefinition[] = [
  {
    name: 'salon.whatsapp.list_approved_templates',
    vertical: 'salon',
    domain: 'SALON_WHATSAPP_GROWTH',
    title: 'List Approved Meta WhatsApp Templates',
    description: 'Lists Meta templates with status === APPROVED available for outbound salon WhatsApp reminders.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'clients',
    handbookHint: '{}',
    inputSchema: z.object({}),
    execute: async (_args, ctx) => {
      const { mongoTenantId } = await resolveMongoTenantId(ctx.tenantId);
      if (!mongoTenantId || !mongoose.Types.ObjectId.isValid(mongoTenantId)) {
        return {
          success: true,
          summary: 'No APPROVED Meta WhatsApp templates found for this salon workspace.',
          deepLinkTab: 'clients',
          data: { templates: [] },
          cards: []
        };
      }
      const list = await MetaTemplate.find({
        tenantId: new mongoose.Types.ObjectId(mongoTenantId),
        status: 'APPROVED'
      })
        .select('name category language')
        .limit(20)
        .lean();

      return {
        success: true,
        summary:
          list.length > 0
            ? `Found ${list.length} Meta-approved WhatsApp template(s).`
            : 'No APPROVED Meta WhatsApp templates found for this salon workspace.',
        deepLinkTab: 'clients',
        data: { templates: list },
        cards: (list as any[]).map((t) => ({
          title: t.name,
          subtitle: `Category: ${t.category || 'UTILITY'} · Language: ${t.language || 'en'}`,
          badge: 'APPROVED',
          deepLinkTab: 'clients'
        }))
      };
    }
  },
  {
    name: 'salon.whatsapp.send_approved_template',
    vertical: 'salon',
    domain: 'SALON_WHATSAPP_GROWTH',
    title: 'Send Approved Salon WhatsApp Template',
    description:
      'Sends a verified Meta APPROVED WhatsApp template to a salon client (strict manual confirmation only — cannot be undone once sent).',
    riskTier: 'T3',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'clients',
    handbookHint: '{ clientQuery: string, templateName?: string, templateParams?: string[] }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      templateName: z.string().optional(),
      templateParams: z.array(z.string()).optional()
    }),
    prepare: async (args, ctx) => {
      const { mongoTenantId } = await resolveMongoTenantId(ctx.tenantId);
      const effectiveTenantId = mongoTenantId || ctx.tenantId;
      let clientName = args.clientQuery;
      let phone = isValidIndianPhoneInput(args.clientQuery) ? normalizeIndianPhone(args.clientQuery) : '';
      let clientId: string | undefined;
      let deferredClientRef = isStepRef(args.clientQuery);

      if (!phone && !deferredClientRef) {
        const cRes = await resolveSalonClient(ctx.tenantId, ctx.branchId, args.clientQuery);
        if (cRes.status === 'DEFERRED_REF') {
          deferredClientRef = true;
        } else if (cRes.status === 'AMBIGUOUS') {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            disambiguation: {
              fieldKey: 'clientQuery',
              entityType: 'salon_client',
              prompt: `Multiple clients matched "${args.clientQuery}". Which client should receive WhatsApp?`,
              candidates: cRes.candidates!
            }
          };
        } else if (cRes.status === 'NOT_FOUND') {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            missingInfoPrompt: `Could not find a salon client matching "${args.clientQuery}" to message.`
          };
        } else if (cRes.doc) {
          clientId = String(cRes.doc._id);
          clientName = cRes.doc.name;
          phone = normalizeIndianPhone(cRes.doc.phone);
        }
      }

      const tplRes = await resolveApprovedMetaTemplate(effectiveTenantId, args.templateName);
      if (tplRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'templateName',
            entityType: 'meta_template',
            prompt: 'Which APPROVED Meta template should Pipo dispatch?',
            candidates: tplRes.candidates!
          }
        };
      }
      if (tplRes.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt:
            'No Meta APPROVED WhatsApp template matched. Create and approve a template under Templates first before sending.'
        };
      }

      const tpl: any = tplRes.doc;
      const recipientPreview = deferredClientRef
        ? `Linked from previous step (${args.clientQuery})`
        : `${clientName} (${phone})`;
      return {
        resolvedArgs: {
          ...args,
          resolvedClientId: clientId,
          resolvedClientName: deferredClientRef ? undefined : clientName,
          resolvedPhone: phone || undefined,
          templateName: tpl.name,
          templateLanguage: tpl.language || 'en'
        },
        previewFields: [
          { key: 'clientName', label: 'Recipient', value: recipientPreview },
          { key: 'templateName', label: 'Approved Template', value: tpl.name },
          { key: 'language', label: 'Language', value: tpl.language || 'en' },
          ...(Array.isArray(args.templateParams) && args.templateParams.length > 0
            ? [{ key: 'templateParams', label: 'Variables', value: args.templateParams.join(', ') }]
            : [])
        ],
        preFlightWarnings: [
          'Outbound WhatsApp sends cannot be undone once dispatched via Meta Cloud API.'
        ],
        title: `Send WhatsApp: ${tpl.name} -> ${deferredClientRef ? 'New Client' : clientName}`,
        deepLinkTab: 'clients'
      };
    },
    execute: async (args, ctx) => {
      const { mongoTenantId } = await resolveMongoTenantId(ctx.tenantId);
      const effectiveTenantId = mongoTenantId || ctx.tenantId;
      if (!effectiveTenantId || !mongoose.Types.ObjectId.isValid(effectiveTenantId)) {
        return { success: false, summary: 'Invalid workspace tenant ID for Meta Cloud API dispatch.' };
      }
      let phone = args.resolvedPhone;
      let name = args.resolvedClientName || args.clientQuery;
      const lookupClientId =
        args.resolvedClientId ||
        (mongoose.Types.ObjectId.isValid(String(args.clientQuery || '')) ? String(args.clientQuery) : undefined);

      if (!phone && lookupClientId) {
        const sc = (await SalonClient.findOne(
          await buildSalonFilter(ctx.tenantId, { branchId: ctx.branchId, extra: { _id: lookupClientId } })
        ).lean()) as any;
        if (sc) {
          phone = normalizeIndianPhone(sc.phone);
          name = sc.name;
        }
      }
      if (!phone) return { success: false, summary: 'Verified +91 phone number is required.' };

      let customer = await Customer.findOne({ tenantId: effectiveTenantId, phone });
      if (!customer) {
        customer = await Customer.create({
          tenantId: new mongoose.Types.ObjectId(effectiveTenantId),
          phone,
          name,
          chatStatus: 'open',
          tags: ['Salon Client'],
          customFields: { vertical: 'salon' }
        });
      } else {
        const existingTags = Array.isArray(customer.tags) ? customer.tags : [];
        let dirty = false;
        if (!existingTags.includes('Salon Client')) {
          customer.tags = Array.from(new Set([...existingTags, 'Salon Client']));
          dirty = true;
        }
        const currVert = customer.customFields?.get?.('vertical') ?? (customer.customFields as any)?.vertical;
        if (!currVert) {
          if (customer.customFields && typeof customer.customFields.set === 'function') {
            customer.customFields.set('vertical', 'salon');
          } else {
            (customer as any).customFields = { ...(customer.customFields || {}), vertical: 'salon' };
          }
          dirty = true;
        }
        if (dirty) await customer.save().catch(() => {});
      }
      await syncCustomerToSalonClient(customer, { branchId: ctx.branchId }).catch(() => null);

      await sendWhatsAppSmartMessage({
        tenantId: effectiveTenantId,
        customerId: String(customer._id),
        templateName: args.templateName,
        templateLanguage: args.templateLanguage || 'en',
        templateParams: Array.isArray(args.templateParams) ? args.templateParams : undefined
      });

      return {
        success: true,
        summary: `Dispatched approved WhatsApp template "${args.templateName}" to ${name} (${phone}).`,
        affectedModel: 'Message',
        deepLinkTab: 'clients',
        undo: { operation: 'NONE' }
      };
    }
  }
];
