import mongoose from 'mongoose';
import { z } from 'zod';
import MetaTemplate from '../../../../templates/MetaTemplate';
import Customer from '../../../../messaging/Customer';
import { sendWhatsAppSmartMessage } from '../../../../messaging/smartInterceptor';
import { buildSalonFilter } from '../../../../salon/salonHelpers';
import { BrokerToolDefinition } from '../../types';
import { isValidIndianPhoneInput, normalizeIndianPhone } from '../../formatters';
import { resolveApprovedMetaTemplate } from '../../entityResolver';
import { resolveSalonClient } from '../../salonEntityResolver';
import SalonClient from '../../../../../models/salon/SalonClient';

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
      if (!ctx.tenantId || !mongoose.Types.ObjectId.isValid(ctx.tenantId)) {
        return {
          success: true,
          summary: 'No APPROVED Meta WhatsApp templates found for this salon workspace.',
          deepLinkTab: 'clients',
          data: { templates: [] },
          cards: []
        };
      }
      const list = await MetaTemplate.find({
        tenantId: new mongoose.Types.ObjectId(ctx.tenantId),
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
    handbookHint: '{ clientQuery: string, templateName?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      templateName: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      let clientName = args.clientQuery;
      let phone = isValidIndianPhoneInput(args.clientQuery) ? normalizeIndianPhone(args.clientQuery) : '';
      let clientId: string | undefined;

      if (!phone) {
        const cRes = await resolveSalonClient(ctx.tenantId, ctx.branchId, args.clientQuery);
        if (cRes.status === 'AMBIGUOUS') {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            disambiguation: {
              fieldKey: 'clientQuery',
              entityType: 'salon_client',
              prompt: `Multiple salon clients matched "${args.clientQuery}". Which client should receive WhatsApp?`,
              candidates: cRes.candidates!
            }
          };
        }
        if (cRes.status === 'NOT_FOUND') {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            missingInfoPrompt: `Could not find a salon client matching "${args.clientQuery}" to message.`
          };
        }
        clientId = String(cRes.doc._id);
        clientName = cRes.doc.name;
        phone = normalizeIndianPhone(cRes.doc.phone);
      }

      const tplRes = await resolveApprovedMetaTemplate(ctx.tenantId, args.templateName);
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
      return {
        resolvedArgs: {
          ...args,
          resolvedClientId: clientId,
          resolvedClientName: clientName,
          resolvedPhone: phone,
          templateName: tpl.name,
          templateLanguage: tpl.language || 'en'
        },
        previewFields: [
          { key: 'clientName', label: 'Recipient', value: `${clientName} (${phone})` },
          { key: 'templateName', label: 'Approved Template', value: tpl.name },
          { key: 'language', label: 'Language', value: tpl.language || 'en' }
        ],
        preFlightWarnings: [
          'Outbound WhatsApp sends cannot be undone once dispatched via Meta Cloud API.'
        ],
        title: `Send WhatsApp: ${tpl.name} -> ${clientName}`,
        deepLinkTab: 'clients'
      };
    },
    execute: async (args, ctx) => {
      if (!mongoose.Types.ObjectId.isValid(ctx.tenantId)) {
        return { success: false, summary: 'Invalid workspace tenant ID for Meta Cloud API dispatch.' };
      }
      let phone = args.resolvedPhone;
      let name = args.resolvedClientName || args.clientQuery;
      if (!phone && args.resolvedClientId) {
        const sc = (await SalonClient.findOne(
          await buildSalonFilter(ctx.tenantId, { extra: { _id: args.resolvedClientId } })
        ).lean()) as any;
        if (sc) {
          phone = normalizeIndianPhone(sc.phone);
          name = sc.name;
        }
      }
      if (!phone) return { success: false, summary: 'Verified +91 phone number is required.' };

      let customer = await Customer.findOne({ tenantId: ctx.tenantId, phone });
      if (!customer) {
        customer = await Customer.create({
          tenantId: new mongoose.Types.ObjectId(ctx.tenantId),
          phone,
          name,
          chatStatus: 'open',
          tags: ['#salon-client']
        });
      }

      await sendWhatsAppSmartMessage({
        tenantId: ctx.tenantId,
        customerId: String(customer._id),
        templateName: args.templateName,
        templateLanguage: args.templateLanguage || 'en'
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
