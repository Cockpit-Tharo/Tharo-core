import crypto from 'node:crypto';
import { z } from 'zod';
import RealEstateDeal from '../../../../models/real_estate/RealEstateDeal';
import { BrokerToolDefinition } from '../types';
import { formatINR, formatIndianDate, parseIndianCurrency } from '../formatters';
import { isStepRef, resolveClient, resolveDeal, resolveProperty } from '../entityResolver';

export const dealsLegalTools: BrokerToolDefinition[] = [
  {
    name: 'deals.list',
    domain: 'DEALS_LEGAL',
    title: 'List Active Deals',
    description: 'Lists brokerage deals filtered by stage, client, or property with deal value and expected brokerage.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'deals',
    handbookHint: '{ stage?: string, clientQuery?: string, limit?: number }',
    inputSchema: z.object({
      stage: z.string().optional(),
      clientQuery: z.string().optional(),
      limit: z.number().int().min(1).max(20).optional()
    }),
    execute: async (args, ctx) => {
      const filter: Record<string, any> = { tenantId: ctx.tenantId };
      if (args.stage) filter.stage = new RegExp(`^${args.stage.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
      if (args.clientQuery) {
        const rx = new RegExp(args.clientQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ clientName: rx }, { propertyOrUnitTitle: rx }, { dealNumber: rx }];
      }
      const deals = await RealEstateDeal.find(filter).sort({ updatedAt: -1 }).limit(args.limit || 8).lean();
      return {
        success: true,
        summary: deals.length > 0 ? `Found ${deals.length} deal(s) in pipeline.` : 'No deals matched those criteria.',
        deepLinkTab: 'deals',
        data: { deals },
        outputs: deals[0] ? { dealId: String((deals[0] as any)._id), dealNumber: (deals[0] as any).dealNumber } : {},
        cards: (deals as any[]).map((d) => ({
          title: `${d.clientName} — ${d.propertyOrUnitTitle}`,
          subtitle: `${d.dealNumber} · ${d.dealCategory || d.dealType} · Close ${formatIndianDate(d.expectedCloseDate)}`,
          badge: d.stage,
          deepLinkTab: 'deals',
          entityId: String(d._id),
          metrics: [
            { label: 'Deal Value', value: formatINR(d.dealValue) },
            { label: 'Gross Brokerage', value: `${formatINR(d.grossCommission)} (${d.commissionPercentage}%)` }
          ]
        }))
      };
    }
  },
  {
    name: 'deals.create',
    domain: 'DEALS_LEGAL',
    title: 'Create New Deal',
    description: 'Creates a new Indian brokerage deal linked to client & property with automatic gross brokerage calculation.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'deals',
    handbookHint: '{ clientQuery: string, propertyQuery: string, dealValue: number, commissionPercentage?: number, dealType?: "Sale"|"Lease"|"Off-Plan Booking", dealCategory?: "Primary Developer"|"Resale"|"Commercial"|"Rental"|"Plot / Land", stage?: string, notes?: string }',
    inputSchema: z.object({
      clientQuery: z.string().min(1),
      propertyQuery: z.string().min(1),
      dealValue: z.union([z.number(), z.string()]),
      commissionPercentage: z.number().min(0).max(25).optional(),
      dealType: z.enum(['Sale', 'Lease', 'Off-Plan Booking']).optional(),
      dealCategory: z.enum(['Primary Developer', 'Resale', 'Commercial', 'Rental', 'Plot / Land']).optional(),
      stage: z.string().optional(),
      notes: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const valueNum = parseIndianCurrency(args.dealValue);
      if (valueNum === null || valueNum <= 0) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: 'Please specify the deal value in INR (for example: 3.5 Cr or 95 Lakhs).'
        };
      }
      const clientRes = await resolveClient(ctx.tenantId, args.clientQuery);
      if (clientRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'clientQuery',
            entityType: 'client',
            prompt: `Multiple clients matched "${args.clientQuery}". Pick the buyer:`,
            candidates: clientRes.candidates!
          }
        };
      }
      const propRes = await resolveProperty(ctx.tenantId, args.propertyQuery);
      if (propRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'propertyQuery',
            entityType: 'property',
            prompt: `Multiple properties matched "${args.propertyQuery}". Pick the property:`,
            candidates: propRes.candidates!
          }
        };
      }
      const pct = args.commissionPercentage ?? 2;
      const grossComm = Math.round((valueNum * pct) / 100);
      const clientLabel =
        clientRes.status === 'FOUND' ? clientRes.doc.name : isStepRef(args.clientQuery) ? 'From earlier step' : args.clientQuery;
      const propLabel =
        propRes.status === 'FOUND' ? propRes.doc.title || propRes.doc.name : isStepRef(args.propertyQuery) ? 'From earlier step' : args.propertyQuery;

      return {
        resolvedArgs: {
          ...args,
          clientQuery: clientRes.status === 'FOUND' ? String(clientRes.doc._id) : args.clientQuery,
          propertyQuery: propRes.status === 'FOUND' ? String(propRes.doc._id) : args.propertyQuery,
          dealValue: valueNum,
          commissionPercentage: pct,
          resolvedPropTitle: propLabel
        },
        previewFields: [
          { key: 'client', label: 'Client', value: clientLabel },
          { key: 'property', label: 'Property', value: propLabel },
          { key: 'dealValue', label: 'Deal Value', value: formatINR(valueNum) },
          { key: 'brokerage', label: 'Gross Brokerage', value: `${formatINR(grossComm)} (${pct}%)` },
          { key: 'stage', label: 'Initial Stage', value: args.stage || 'Offer' }
        ],
        preFlightWarnings: [],
        title: `Create Deal: ${clientLabel}`,
        deepLinkTab: 'deals'
      };
    },
    execute: async (args, ctx) => {
      const clientRes = await resolveClient(ctx.tenantId, args.clientQuery);
      const propRes = await resolveProperty(ctx.tenantId, args.propertyQuery);
      const valueNum = parseIndianCurrency(args.dealValue) || 0;
      const pct = args.commissionPercentage ?? 2;
      const grossCommission = Math.round((valueNum * pct) / 100);
      const dealNumber = `DL-${Date.now().toString().slice(-6)}`;
      const expectedCloseDate = new Date(Date.now() + 30 * 86400000);

      const created = await RealEstateDeal.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        dealNumber,
        leadId: clientRes.status === 'FOUND' ? String(clientRes.doc._id) : undefined,
        propertyId: propRes.status === 'FOUND' ? String(propRes.doc._id) : undefined,
        clientName: clientRes.status === 'FOUND' ? clientRes.doc.name : args.clientQuery,
        clientPhone: clientRes.status === 'FOUND' ? clientRes.doc.phone : '+91 0000000000',
        agentName: ctx.userName || 'Advisor',
        propertyOrUnitTitle:
          propRes.status === 'FOUND' ? propRes.doc.title || propRes.doc.name : args.resolvedPropTitle || args.propertyQuery,
        dealType: args.dealType || 'Sale',
        dealCategory: args.dealCategory || 'Primary Developer',
        dealValue: valueNum,
        commissionPercentage: pct,
        grossCommission,
        currency: 'INR',
        country: 'IN',
        stage: args.stage || 'Offer',
        expectedCloseDate,
        notes: args.notes
      });

      return {
        success: true,
        summary: `Created deal ${dealNumber} for ${created.clientName} (${formatINR(valueNum)}, brokerage ${formatINR(grossCommission)}).`,
        affectedModel: 'RealEstateDeal',
        affectedId: String(created._id),
        deepLinkTab: 'deals',
        outputs: { dealId: String(created._id), dealNumber, clientName: created.clientName, dealValue: valueNum },
        undo: { operation: 'DELETE', modelName: 'RealEstateDeal', documentId: String(created._id) }
      };
    }
  },
  {
    name: 'deals.update_stage',
    domain: 'DEALS_LEGAL',
    title: 'Move Deal Stage',
    description: 'Progresses or closes a deal stage (Offer, Negotiation, Token, Booking, Loan & Legal, Registration, Closed, Dropped).',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'deals',
    handbookHint: '{ dealQuery: string, stage: "Offer"|"Negotiation"|"Token"|"Booking"|"Loan & Legal"|"Registration"|"Closed"|"Dropped", note?: string }',
    inputSchema: z.object({
      dealQuery: z.string().min(1),
      stage: z.enum(['Offer', 'Negotiation', 'Token', 'Booking', 'Loan & Legal', 'Registration', 'Closed', 'Dropped']),
      note: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveDeal(ctx.tenantId, args.dealQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'dealQuery',
            entityType: 'deal',
            prompt: `Multiple deals matched "${args.dealQuery}". Pick the deal to move:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Deal "${args.dealQuery}" not found.` };
      }
      const d = res.doc;
      return {
        resolvedArgs: { ...args, dealQuery: res.status === 'FOUND' ? String(d._id) : args.dealQuery },
        previewFields: [
          { key: 'deal', label: 'Deal', value: d ? `${d.dealNumber} (${d.clientName})` : 'From earlier step' },
          { key: 'stage', label: 'Stage', previousValue: d?.stage, value: args.stage },
          ...(args.note ? [{ key: 'note', label: 'Note', value: args.note, editable: true }] : [])
        ],
        preFlightWarnings: args.stage === 'Dropped' ? ['Marking a deal Dropped closes it out of active pipeline.'] : [],
        title: `Move Deal → ${args.stage}`,
        deepLinkTab: 'deals'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveDeal(ctx.tenantId, args.dealQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Deal not found.' };
      const before = res.doc;
      await RealEstateDeal.updateOne(
        { _id: before._id, tenantId: ctx.tenantId },
        { $set: { stage: args.stage, ...(args.note ? { notes: args.note } : {}) } }
      );
      return {
        success: true,
        summary: `Moved deal ${before.dealNumber} (${before.clientName}) from ${before.stage} → ${args.stage}.`,
        affectedModel: 'RealEstateDeal',
        affectedId: String(before._id),
        deepLinkTab: 'deals',
        outputs: { dealId: String(before._id), stage: args.stage },
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateDeal',
          documentId: String(before._id),
          beforeSnapshot: { stage: before.stage, notes: before.notes }
        }
      };
    }
  },
  {
    name: 'deals.add_offer',
    domain: 'DEALS_LEGAL',
    title: 'Log Offer / Counter-Offer',
    description: 'Logs a buyer offer or seller/developer counter-offer into a deal’s negotiation history.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'deals',
    handbookHint: '{ dealQuery: string, buyerOfferAmount: number, counterAmount?: number, offeredBy?: "Buyer"|"Developer"|"Seller", status?: "Pending"|"Accepted"|"Countered"|"Rejected", note?: string }',
    inputSchema: z.object({
      dealQuery: z.string().min(1),
      buyerOfferAmount: z.union([z.number(), z.string()]),
      counterAmount: z.union([z.number(), z.string()]).optional(),
      offeredBy: z.enum(['Buyer', 'Developer', 'Seller']).optional(),
      status: z.enum(['Pending', 'Accepted', 'Countered', 'Rejected']).optional(),
      note: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveDeal(ctx.tenantId, args.dealQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'dealQuery',
            entityType: 'deal',
            prompt: `Multiple deals matched "${args.dealQuery}". Pick the deal:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Deal "${args.dealQuery}" not found.` };
      }
      const amt = parseIndianCurrency(args.buyerOfferAmount) || 0;
      const counter = parseIndianCurrency(args.counterAmount);
      const d = res.doc;
      return {
        resolvedArgs: { ...args, dealQuery: res.status === 'FOUND' ? String(d._id) : args.dealQuery, buyerOfferAmount: amt, counterAmount: counter ?? undefined },
        previewFields: [
          { key: 'deal', label: 'Deal', value: d ? `${d.dealNumber} (${d.clientName})` : 'From earlier step' },
          { key: 'buyerOfferAmount', label: 'Offer Amount', value: formatINR(amt) },
          ...(counter !== null ? [{ key: 'counterAmount', label: 'Counter Amount', value: formatINR(counter) }] : []),
          { key: 'offeredBy', label: 'Offered By', value: args.offeredBy || 'Buyer' }
        ],
        preFlightWarnings: [],
        title: `Log Offer: ${formatINR(amt)}`,
        deepLinkTab: 'deals'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveDeal(ctx.tenantId, args.dealQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Deal not found.' };
      const before = res.doc;
      const amt = parseIndianCurrency(args.buyerOfferAmount) || 0;
      const counter = parseIndianCurrency(args.counterAmount) ?? undefined;
      const offerEntry = {
        offerId: `OFR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        buyerOfferAmount: amt,
        counterAmount: counter,
        offeredBy: args.offeredBy || 'Buyer',
        note: args.note,
        status: args.status || (counter ? 'Countered' : 'Pending'),
        createdAt: new Date()
      };

      await RealEstateDeal.updateOne(
        { _id: before._id, tenantId: ctx.tenantId },
        { $push: { negotiationOffers: offerEntry }, $set: { stage: 'Negotiation' } }
      );

      return {
        success: true,
        summary: `Logged ${offerEntry.offeredBy} offer of ${formatINR(amt)}${counter ? ` (counter ${formatINR(counter)})` : ''} on deal ${before.dealNumber}.`,
        affectedModel: 'RealEstateDeal',
        affectedId: String(before._id),
        deepLinkTab: 'deals',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateDeal',
          documentId: String(before._id),
          beforeSnapshot: { negotiationOffers: before.negotiationOffers || [], stage: before.stage }
        }
      };
    }
  },
  {
    name: 'deals.record_token',
    domain: 'DEALS_LEGAL',
    title: 'Record Token / Booking Receipt',
    description: 'Records an Indian token / EOI amount with payment mode (UPI/NEFT/Cheque) and receipt reference on a deal.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'deals',
    handbookHint: '{ dealQuery: string, tokenAmount: number, paymentMode?: "UPI"|"NEFT/RTGS"|"Cheque"|"Demand Draft", receiptRef?: string, bookingFormRef?: string }',
    inputSchema: z.object({
      dealQuery: z.string().min(1),
      tokenAmount: z.union([z.number(), z.string()]),
      paymentMode: z.enum(['UPI', 'NEFT/RTGS', 'Cheque', 'Demand Draft']).optional(),
      receiptRef: z.string().optional(),
      bookingFormRef: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveDeal(ctx.tenantId, args.dealQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'dealQuery',
            entityType: 'deal',
            prompt: `Multiple deals matched "${args.dealQuery}". Pick the deal for token receipt:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Deal "${args.dealQuery}" not found.` };
      }
      const amt = parseIndianCurrency(args.tokenAmount);
      if (amt === null || amt <= 0) {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: 'Please provide the token amount in INR (e.g., 5 Lakhs).' };
      }
      const d = res.doc;
      return {
        resolvedArgs: { ...args, dealQuery: res.status === 'FOUND' ? String(d._id) : args.dealQuery, tokenAmount: amt },
        previewFields: [
          { key: 'deal', label: 'Deal', value: d ? `${d.dealNumber} (${d.clientName})` : 'From earlier step' },
          { key: 'tokenAmount', label: 'Token Amount', value: formatINR(amt) },
          { key: 'paymentMode', label: 'Payment Mode', value: args.paymentMode || 'NEFT/RTGS' },
          ...(args.receiptRef ? [{ key: 'receiptRef', label: 'Receipt / UTR', value: args.receiptRef, editable: true }] : [])
        ],
        preFlightWarnings: [],
        title: `Record Token: ${formatINR(amt)}`,
        deepLinkTab: 'deals'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveDeal(ctx.tenantId, args.dealQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Deal not found.' };
      const before = res.doc;
      const amt = parseIndianCurrency(args.tokenAmount) || 0;
      const now = new Date();
      await RealEstateDeal.updateOne(
        { _id: before._id, tenantId: ctx.tenantId },
        {
          $set: {
            tokenAmount: amt,
            tokenReceivedAt: now,
            stage: 'Token',
            tokenAndBooking: {
              ...(before.tokenAndBooking || {}),
              tokenAmount: amt,
              paymentMode: args.paymentMode || 'NEFT/RTGS',
              receiptRef: args.receiptRef,
              bookingFormRef: args.bookingFormRef,
              unitBlocked: true
            }
          }
        }
      );
      return {
        success: true,
        summary: `Recorded token of ${formatINR(amt)} (${args.paymentMode || 'NEFT/RTGS'}) on deal ${before.dealNumber}.`,
        affectedModel: 'RealEstateDeal',
        affectedId: String(before._id),
        deepLinkTab: 'deals',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateDeal',
          documentId: String(before._id),
          beforeSnapshot: {
            tokenAmount: before.tokenAmount,
            tokenReceivedAt: before.tokenReceivedAt,
            stage: before.stage,
            tokenAndBooking: before.tokenAndBooking
          }
        }
      };
    }
  },
  {
    name: 'deals.update_loan_or_legal',
    domain: 'DEALS_LEGAL',
    title: 'Update Home Loan / BBA / Registration',
    description: 'Updates home loan bank/sanction stage, BBA execution status, or stamp duty / sub-registrar registration details on a deal.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'deals',
    handbookHint: '{ dealQuery: string, bankName?: string, loanStage?: "Not Started"|"Applied"|"Docs Collected"|"Bank Logged In"|"Sanctioned"|"Legal & Tech Done"|"Disbursed", sanctionedAmount?: number, bbaStatus?: "Draft"|"Sent for Signature"|"Executed", stampDutyPaid?: boolean, stampDutyAmount?: number, registryNumber?: string }',
    inputSchema: z.object({
      dealQuery: z.string().min(1),
      bankName: z.string().optional(),
      loanStage: z
        .enum(['Not Started', 'Applied', 'Docs Collected', 'Bank Logged In', 'Sanctioned', 'Legal & Tech Done', 'Disbursed'])
        .optional(),
      sanctionedAmount: z.union([z.number(), z.string()]).optional(),
      bbaStatus: z.enum(['Draft', 'Sent for Signature', 'Executed']).optional(),
      stampDutyPaid: z.boolean().optional(),
      stampDutyAmount: z.union([z.number(), z.string()]).optional(),
      registryNumber: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveDeal(ctx.tenantId, args.dealQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'dealQuery',
            entityType: 'deal',
            prompt: `Multiple deals matched "${args.dealQuery}". Pick the deal:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Deal "${args.dealQuery}" not found.` };
      }
      const d = res.doc;
      const sanctioned = parseIndianCurrency(args.sanctionedAmount);
      const stampDuty = parseIndianCurrency(args.stampDutyAmount);
      const previewFields: any[] = [{ key: 'deal', label: 'Deal', value: d ? `${d.dealNumber} (${d.clientName})` : 'From earlier step' }];
      if (args.bankName) previewFields.push({ key: 'bankName', label: 'Bank', value: args.bankName });
      if (args.loanStage) previewFields.push({ key: 'loanStage', label: 'Loan Stage', previousValue: d?.homeLoan?.stage, value: args.loanStage });
      if (sanctioned !== null) previewFields.push({ key: 'sanctionedAmount', label: 'Sanctioned', value: formatINR(sanctioned) });
      if (args.bbaStatus) previewFields.push({ key: 'bbaStatus', label: 'BBA Status', previousValue: d?.bbaStatus, value: args.bbaStatus });
      if (args.stampDutyPaid !== undefined) previewFields.push({ key: 'stampDutyPaid', label: 'Stamp Duty', value: args.stampDutyPaid ? 'Paid' : 'Pending' });
      if (stampDuty !== null) previewFields.push({ key: 'stampDutyAmount', label: 'Stamp Duty Amt', value: formatINR(stampDuty) });
      if (args.registryNumber) previewFields.push({ key: 'registryNumber', label: 'Registry No.', value: args.registryNumber, editable: true });

      return {
        resolvedArgs: {
          ...args,
          dealQuery: res.status === 'FOUND' ? String(d._id) : args.dealQuery,
          sanctionedAmount: sanctioned ?? undefined,
          stampDutyAmount: stampDuty ?? undefined
        },
        previewFields,
        preFlightWarnings: [],
        title: `Update Loan/Legal: ${d?.dealNumber || 'Deal'}`,
        deepLinkTab: 'deals'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveDeal(ctx.tenantId, args.dealQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Deal not found.' };
      const before = res.doc;
      const updates: Record<string, any> = {};
      if (args.bbaStatus) updates.bbaStatus = args.bbaStatus;
      if (args.bankName || args.loanStage || args.sanctionedAmount !== undefined) {
        updates.homeLoan = {
          ...(before.homeLoan || {}),
          required: true,
          ...(args.bankName ? { bankName: args.bankName } : {}),
          ...(args.loanStage ? { stage: args.loanStage } : {}),
          ...(args.sanctionedAmount !== undefined ? { sanctionedAmount: parseIndianCurrency(args.sanctionedAmount) || 0 } : {}),
          updatedAt: new Date()
        };
      }
      if (args.stampDutyPaid !== undefined || args.stampDutyAmount !== undefined || args.registryNumber) {
        updates.registration = {
          ...(before.registration || {}),
          ...(args.stampDutyPaid !== undefined ? { stampDutyPaid: args.stampDutyPaid } : {}),
          ...(args.stampDutyAmount !== undefined ? { stampDutyAmount: parseIndianCurrency(args.stampDutyAmount) || 0 } : {}),
          ...(args.registryNumber ? { registryNumber: args.registryNumber, registrationDate: new Date() } : {})
        };
      }

      await RealEstateDeal.updateOne({ _id: before._id, tenantId: ctx.tenantId }, { $set: updates });
      return {
        success: true,
        summary: `Updated loan & legal milestones for deal ${before.dealNumber} (${before.clientName}).`,
        affectedModel: 'RealEstateDeal',
        affectedId: String(before._id),
        deepLinkTab: 'deals',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateDeal',
          documentId: String(before._id),
          beforeSnapshot: { homeLoan: before.homeLoan, bbaStatus: before.bbaStatus, registration: before.registration }
        }
      };
    }
  }
];
