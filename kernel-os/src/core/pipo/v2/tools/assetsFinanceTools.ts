import { z } from 'zod';
import RealEstateManagedAsset from '../../../../models/real_estate/RealEstateManagedAsset';
import RealEstateSnag from '../../../../models/real_estate/RealEstateSnag';
import RealEstateLease from '../../../../models/real_estate/RealEstateLease';
import RealEstateCommission from '../../../../models/real_estate/RealEstateCommission';
import RealEstateDeal from '../../../../models/real_estate/RealEstateDeal';
import { BrokerToolDefinition } from '../types';
import {
  calculateBrokerageBreakdown,
  formatINR,
  formatIndianDate,
  normalizeIndianPhone,
  parseIndianCurrency
} from '../formatters';
import {
  isStepRef,
  resolveCommission,
  resolveDeal,
  resolveLease,
  resolveManagedAsset
} from '../entityResolver';

export const assetsFinanceTools: BrokerToolDefinition[] = [
  {
    name: 'assets.list',
    domain: 'FINANCE_POST_HANDOVER',
    title: 'List Managed Assets & NRI Portfolio',
    description: 'Lists post-handover managed properties, NRI investor units, key custody status, and snag clearance status.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'rental_mgmt',
    handbookHint: '{ nriOnly?: boolean, mandateStatus?: string, limit?: number }',
    inputSchema: z.object({
      nriOnly: z.boolean().optional(),
      mandateStatus: z.string().optional(),
      limit: z.number().int().min(1).max(20).optional()
    }),
    execute: async (args, ctx) => {
      const filter: Record<string, any> = { tenantId: ctx.tenantId };
      if (args.nriOnly) filter.$or = [{ nriFlag: true }, { ownerType: 'NRI Investor' }];
      if (args.mandateStatus) filter.mandateStatus = args.mandateStatus;
      const assets = await RealEstateManagedAsset.find(filter).sort({ updatedAt: -1 }).limit(args.limit || 10).lean();
      return {
        success: true,
        summary: assets.length > 0 ? `Found ${assets.length} managed asset(s).` : 'No managed assets matched those filters.',
        deepLinkTab: 'rental_mgmt',
        data: { assets },
        cards: (assets as any[]).map((a) => ({
          title: `${a.propertyTitle} (Unit ${a.unitNumber})`,
          subtitle: `Owner: ${a.ownerName} (${a.ownerType}) · Keys: ${a.keyCustody?.status || 'With Office'}`,
          badge: a.mandateStatus,
          deepLinkTab: 'rental_mgmt',
          entityId: String(a._id),
          metrics: [
            { label: 'Snags', value: a.snagClearanceStatus || 'Not Started' },
            { label: 'Handover', value: a.handoverStatus || 'Pending' }
          ]
        }))
      };
    }
  },
  {
    name: 'assets.create_or_convert',
    domain: 'FINANCE_POST_HANDOVER',
    title: 'Add Managed Asset / Convert Closed Deal',
    description: 'Creates a managed property / NRI portfolio asset or converts an existing deal into a managed handover asset.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'rental_mgmt',
    handbookHint: '{ dealQuery?: string, propertyTitle?: string, unitNumber?: string, ownerName?: string, ownerPhone?: string, ownerType?: "End-User"|"Domestic Investor"|"NRI Investor", managementFeePct?: number }',
    inputSchema: z.object({
      dealQuery: z.string().optional(),
      propertyTitle: z.string().optional(),
      unitNumber: z.string().optional(),
      ownerName: z.string().optional(),
      ownerPhone: z.string().optional(),
      ownerType: z.enum(['End-User', 'Domestic Investor', 'NRI Investor']).optional(),
      managementFeePct: z.number().min(0).max(25).optional()
    }),
    prepare: async (args, ctx) => {
      let dealDoc: any = null;
      if (args.dealQuery && !isStepRef(args.dealQuery)) {
        const res = await resolveDeal(ctx.tenantId, args.dealQuery);
        if (res.status === 'AMBIGUOUS') {
          return {
            resolvedArgs: args,
            previewFields: [],
            preFlightWarnings: [],
            disambiguation: {
              fieldKey: 'dealQuery',
              entityType: 'deal',
              prompt: `Multiple deals matched "${args.dealQuery}". Pick the deal to convert:`,
              candidates: res.candidates!
            }
          };
        }
        if (res.status === 'FOUND') dealDoc = res.doc;
      }

      const propertyTitle = args.propertyTitle || dealDoc?.propertyOrUnitTitle;
      const ownerName = args.ownerName || dealDoc?.clientName;
      const unitNumber = args.unitNumber || dealDoc?.unitNumber || 'TBD';
      if (!propertyTitle || !ownerName) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: 'Please specify either a Deal to convert, or the Property Title, Unit Number, and Owner Name.'
        };
      }

      return {
        resolvedArgs: {
          ...args,
          dealQuery: dealDoc ? String(dealDoc._id) : args.dealQuery,
          propertyTitle,
          ownerName,
          ownerPhone: normalizeIndianPhone(args.ownerPhone || dealDoc?.clientPhone || '') || '+91 0000000000',
          unitNumber
        },
        previewFields: [
          { key: 'propertyTitle', label: 'Property', value: propertyTitle, editable: true },
          { key: 'unitNumber', label: 'Unit No.', value: unitNumber, editable: true },
          { key: 'ownerName', label: 'Owner', value: ownerName, editable: true },
          { key: 'ownerType', label: 'Owner Profile', value: args.ownerType || 'Domestic Investor' },
          { key: 'managementFeePct', label: 'Mgmt Fee', value: `${args.managementFeePct ?? 8}%` }
        ],
        preFlightWarnings: [],
        title: `Add Managed Asset: ${propertyTitle}`,
        deepLinkTab: 'rental_mgmt'
      };
    },
    execute: async (args, ctx) => {
      const assetCode = `AST-${Date.now().toString().slice(-5)}`;
      const isNri = args.ownerType === 'NRI Investor';
      const created = await RealEstateManagedAsset.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        assetCode,
        sourceDealId: args.dealQuery && !isStepRef(args.dealQuery) ? args.dealQuery : undefined,
        unitNumber: args.unitNumber || 'TBD',
        propertyTitle: args.propertyTitle,
        ownerName: args.ownerName,
        ownerPhone: normalizeIndianPhone(args.ownerPhone) || '+91 0000000000',
        ownerType: args.ownerType || 'Domestic Investor',
        nriFlag: isNri,
        handoverStatus: 'Pending Inspection',
        mandateStatus: 'Handover In Progress',
        managementFeePct: args.managementFeePct ?? 8,
        keyCustody: {
          status: 'With Office',
          keysHeldCount: 2,
          accessCardsCount: 1,
          parkingStickersCount: 1,
          custodianName: ctx.userName || 'Operations Desk'
        },
        snagClearanceStatus: 'Inspection Pending',
        societyNocStatus: 'Pending Developer NOC'
      });

      return {
        success: true,
        summary: `Created managed asset ${assetCode} for ${created.propertyTitle} (Unit ${created.unitNumber}, Owner: ${created.ownerName}).`,
        affectedModel: 'RealEstateManagedAsset',
        affectedId: String(created._id),
        deepLinkTab: 'rental_mgmt',
        outputs: { assetId: String(created._id), assetCode },
        undo: { operation: 'DELETE', modelName: 'RealEstateManagedAsset', documentId: String(created._id) }
      };
    }
  },
  {
    name: 'assets.update_keys_or_snag',
    domain: 'FINANCE_POST_HANDOVER',
    title: 'Log Snag or Update Key Custody',
    description: 'Logs a handover snag defect (mode="add_snag") or updates office key custody / locker / handover status (mode="update_keys") on a managed asset.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'rental_mgmt',
    handbookHint: '{ assetQuery: string, mode: "add_snag"|"update_keys", snagTitle?: string, snagCategory?: "MEP"|"Civil & Masonry"|"Painting & Finish"|"Carpentry & Glazing"|"Waterproofing"|"RERA Compliance", snagSeverity?: "Critical"|"Major"|"Minor", contractorName?: string, keyStatus?: "With Office"|"With Owner"|"With Tenant", keysHeldCount?: number, lockerSlot?: string }',
    inputSchema: z.object({
      assetQuery: z.string().min(1),
      mode: z.enum(['add_snag', 'update_keys']),
      snagTitle: z.string().optional(),
      snagCategory: z
        .enum(['MEP', 'Civil & Masonry', 'Painting & Finish', 'Carpentry & Glazing', 'Waterproofing', 'RERA Compliance'])
        .optional(),
      snagSeverity: z.enum(['Critical', 'Major', 'Minor']).optional(),
      contractorName: z.string().optional(),
      keyStatus: z.enum(['With Office', 'With Owner', 'With Tenant']).optional(),
      keysHeldCount: z.number().int().min(0).max(20).optional(),
      lockerSlot: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveManagedAsset(ctx.tenantId, args.assetQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'assetQuery',
            entityType: 'asset',
            prompt: `Multiple managed assets matched "${args.assetQuery}". Pick the asset:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Managed asset "${args.assetQuery}" not found.` };
      }
      const a = res.doc;
      if (args.mode === 'add_snag' && !args.snagTitle) {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: 'Please describe the snag defect to log.' };
      }
      return {
        resolvedArgs: { ...args, assetQuery: res.status === 'FOUND' ? String(a._id) : args.assetQuery },
        previewFields:
          args.mode === 'add_snag'
            ? [
                { key: 'asset', label: 'Managed Asset', value: a ? `${a.propertyTitle} (${a.unitNumber})` : 'From earlier step' },
                { key: 'snagTitle', label: 'Snag Issue', value: args.snagTitle!, editable: true },
                { key: 'snagSeverity', label: 'Severity', value: args.snagSeverity || 'Major' },
                { key: 'snagCategory', label: 'Category', value: args.snagCategory || 'Civil & Masonry' }
              ]
            : [
                { key: 'asset', label: 'Managed Asset', value: a ? `${a.propertyTitle} (${a.unitNumber})` : 'From earlier step' },
                { key: 'keyStatus', label: 'Key Custody', previousValue: a?.keyCustody?.status, value: args.keyStatus || 'With Office' },
                ...(args.keysHeldCount !== undefined ? [{ key: 'keysHeldCount', label: 'Keys Count', value: String(args.keysHeldCount) }] : []),
                ...(args.lockerSlot ? [{ key: 'lockerSlot', label: 'Locker Slot', value: args.lockerSlot, editable: true }] : [])
              ],
        preFlightWarnings: [],
        title: args.mode === 'add_snag' ? `Log Snag: ${args.snagTitle}` : `Update Key Custody`,
        deepLinkTab: 'rental_mgmt'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveManagedAsset(ctx.tenantId, args.assetQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Managed asset not found.' };
      const asset = res.doc;

      if (args.mode === 'add_snag') {
        const created = await RealEstateSnag.create({
          tenantId: ctx.tenantId,
          vertical: 'broker_os',
          managedAssetId: String(asset._id),
          reportedByName: ctx.userName || 'CP Inspector',
          projectId: asset.projectId || asset.assetCode,
          projectName: asset.projectName || asset.propertyTitle,
          tower: asset.tower || 'Tower A',
          unitNumber: asset.unitNumber,
          title: args.snagTitle!.trim(),
          category: args.snagCategory || 'Civil & Masonry',
          severity: args.snagSeverity || 'Major',
          status: 'Open',
          assignedContractor: args.contractorName || 'Builder Handover Team'
        });
        await RealEstateManagedAsset.updateOne(
          { _id: asset._id, tenantId: ctx.tenantId },
          { $set: { snagClearanceStatus: 'Open Snags', handoverStatus: 'Snagging Active' } }
        );
        return {
          success: true,
          summary: `Logged ${created.severity} snag "${created.title}" on ${asset.propertyTitle} (Unit ${asset.unitNumber}).`,
          affectedModel: 'RealEstateSnag',
          affectedId: String(created._id),
          deepLinkTab: 'rental_mgmt',
          undo: { operation: 'DELETE', modelName: 'RealEstateSnag', documentId: String(created._id) }
        };
      }

      const nextCustody = {
        ...(asset.keyCustody || {}),
        ...(args.keyStatus ? { status: args.keyStatus } : {}),
        ...(args.keysHeldCount !== undefined ? { keysHeldCount: args.keysHeldCount } : {}),
        ...(args.lockerSlot ? { lockerSlot: args.lockerSlot } : {}),
        ...(args.keyStatus === 'With Owner' ? { handedOverToOwnerAt: new Date() } : {})
      };
      await RealEstateManagedAsset.updateOne(
        { _id: asset._id, tenantId: ctx.tenantId },
        { $set: { keyCustody: nextCustody } }
      );
      return {
        success: true,
        summary: `Updated key custody for ${asset.propertyTitle} (Unit ${asset.unitNumber}) → ${nextCustody.status}.`,
        affectedModel: 'RealEstateManagedAsset',
        affectedId: String(asset._id),
        deepLinkTab: 'rental_mgmt',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateManagedAsset',
          documentId: String(asset._id),
          beforeSnapshot: { keyCustody: asset.keyCustody }
        }
      };
    }
  },
  {
    name: 'leases.list_or_create',
    domain: 'FINANCE_POST_HANDOVER',
    title: 'Indian Leave & License Leases',
    description: 'Lists active/expiring 11-month Leave & License leases (mode="list") or creates a new Indian rental lease (mode="create").',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'rental_mgmt',
    handbookHint: '{ mode: "list"|"create", expiringWithinDays?: number, propertyTitle?: string, tenantName?: string, tenantPhone?: string, ownerName?: string, monthlyRent?: number, securityDeposit?: number, durationMonths?: number, annualEscalationPercentage?: number }',
    inputSchema: z.object({
      mode: z.enum(['list', 'create']).default('list'),
      expiringWithinDays: z.number().int().min(1).max(180).optional(),
      propertyTitle: z.string().optional(),
      tenantName: z.string().optional(),
      tenantPhone: z.string().optional(),
      ownerName: z.string().optional(),
      monthlyRent: z.union([z.number(), z.string()]).optional(),
      securityDeposit: z.union([z.number(), z.string()]).optional(),
      durationMonths: z.number().int().min(1).max(60).optional(),
      annualEscalationPercentage: z.number().min(0).max(25).optional()
    }),
    prepare: async (args) => {
      if (args.mode === 'list') {
        return { resolvedArgs: args, previewFields: [{ key: 'mode', label: 'Action', value: 'List leases' }], preFlightWarnings: [] };
      }
      const rent = parseIndianCurrency(args.monthlyRent);
      if (!args.propertyTitle || !args.tenantName || !args.ownerName || !rent) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: 'To create a lease, please provide Property Title, Tenant Name, Owner Name, and Monthly Rent (INR).'
        };
      }
      const deposit = parseIndianCurrency(args.securityDeposit) ?? rent * 3;
      const months = args.durationMonths || 11;
      return {
        resolvedArgs: { ...args, monthlyRent: rent, securityDeposit: deposit, durationMonths: months },
        previewFields: [
          { key: 'propertyTitle', label: 'Property', value: args.propertyTitle, editable: true },
          { key: 'tenantName', label: 'Tenant', value: args.tenantName, editable: true },
          { key: 'ownerName', label: 'Owner', value: args.ownerName, editable: true },
          { key: 'monthlyRent', label: 'Monthly Rent', value: `${formatINR(rent)}/mo` },
          { key: 'securityDeposit', label: 'Security Deposit', value: formatINR(deposit) },
          { key: 'duration', label: 'Term', value: `${months} months (Escalation ${args.annualEscalationPercentage ?? 5}%)` }
        ],
        preFlightWarnings: [],
        title: `Create Lease: ${args.propertyTitle}`,
        deepLinkTab: 'rental_mgmt'
      };
    },
    execute: async (args, ctx) => {
      if (args.mode === 'list') {
        const filter: Record<string, any> = { tenantId: ctx.tenantId };
        if (args.expiringWithinDays) {
          const now = new Date();
          filter.leaseEndDate = { $gte: now, $lte: new Date(now.getTime() + args.expiringWithinDays * 86400000) };
        }
        const leases = await RealEstateLease.find(filter).sort({ leaseEndDate: 1 }).limit(10).lean();
        return {
          success: true,
          summary: `Found ${leases.length} lease(s).`,
          deepLinkTab: 'rental_mgmt',
          data: { leases },
          cards: (leases as any[]).map((l) => ({
            title: l.propertyTitle,
            subtitle: `Tenant: ${l.tenantName} · Owner: ${l.ownerName}`,
            badge: l.status,
            deepLinkTab: 'rental_mgmt',
            metrics: [
              { label: 'Rent', value: `${formatINR(l.monthlyRent)}/mo` },
              { label: 'Ends', value: formatIndianDate(l.leaseEndDate) }
            ]
          }))
        };
      }

      const start = new Date();
      const end = new Date(start);
      end.setMonth(end.getMonth() + (args.durationMonths || 11));
      const nextDue = new Date(start);
      nextDue.setMonth(nextDue.getMonth() + 1);
      const leaseNumber = `LNL-${Date.now().toString().slice(-5)}`;
      const rent = parseIndianCurrency(args.monthlyRent) || 0;
      const deposit = parseIndianCurrency(args.securityDeposit) ?? rent * 3;

      const created = await RealEstateLease.create({
        tenantId: ctx.tenantId,
        leaseNumber,
        propertyTitle: args.propertyTitle!,
        tenantName: args.tenantName!,
        tenantPhone: normalizeIndianPhone(args.tenantPhone) || '+91 0000000000',
        ownerName: args.ownerName!,
        monthlyRent: rent,
        securityDeposit: deposit,
        leaseStartDate: start,
        leaseEndDate: end,
        nextRentDueDate: nextDue,
        currency: 'INR',
        status: 'Active',
        agreementType: (args.durationMonths || 11) === 11 ? 'Leave & License (11 Months)' : 'Residential Long Term',
        annualEscalationPercentage: args.annualEscalationPercentage ?? 5,
        escalatedNewRent: Math.round(rent * (1 + (args.annualEscalationPercentage ?? 5) / 100))
      });

      return {
        success: true,
        summary: `Created Leave & License ${leaseNumber} for ${created.propertyTitle} (${formatINR(rent)}/mo, ends ${formatIndianDate(end)}).`,
        affectedModel: 'RealEstateLease',
        affectedId: String(created._id),
        deepLinkTab: 'rental_mgmt',
        outputs: { leaseId: String(created._id), leaseNumber },
        undo: { operation: 'DELETE', modelName: 'RealEstateLease', documentId: String(created._id) }
      };
    }
  },
  {
    name: 'leases.record_rent_or_renewal',
    domain: 'FINANCE_POST_HANDOVER',
    title: 'Record Rent Paid / Renewal Update',
    description: 'Marks monthly rent Paid/Overdue or updates police verification / renewal status on an existing lease.',
    riskTier: 'T1',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'rental_mgmt',
    handbookHint: '{ leaseQuery: string, rentStatus?: "Paid"|"Pending"|"Overdue", renewalStatus?: "Not Due"|"Renewal Reminder Sent"|"Renewed"|"Vacating", policeVerificationStatus?: "Pending"|"Completed"|"Exempt" }',
    inputSchema: z.object({
      leaseQuery: z.string().min(1),
      rentStatus: z.enum(['Paid', 'Pending', 'Overdue']).optional(),
      renewalStatus: z.enum(['Not Due', 'Renewal Reminder Sent', 'Renewed', 'Vacating']).optional(),
      policeVerificationStatus: z.enum(['Pending', 'Completed', 'Exempt']).optional()
    }),
    prepare: async (args, ctx) => {
      const res = await resolveLease(ctx.tenantId, args.leaseQuery);
      if (res.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'leaseQuery',
            entityType: 'lease',
            prompt: `Multiple leases matched "${args.leaseQuery}". Pick the lease:`,
            candidates: res.candidates!
          }
        };
      }
      if (res.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: `Lease "${args.leaseQuery}" not found.` };
      }
      const l = res.doc;
      return {
        resolvedArgs: { ...args, leaseQuery: String(l._id) },
        previewFields: [
          { key: 'lease', label: 'Lease', value: `${l.propertyTitle} (${l.tenantName})` },
          ...(args.rentStatus ? [{ key: 'rentStatus', label: 'Rent Status', previousValue: l.monthlyRentPaymentStatus, value: args.rentStatus }] : []),
          ...(args.renewalStatus ? [{ key: 'renewalStatus', label: 'Renewal', previousValue: l.renewalStatus, value: args.renewalStatus }] : []),
          ...(args.policeVerificationStatus ? [{ key: 'police', label: 'Police Verification', previousValue: l.policeVerificationStatus, value: args.policeVerificationStatus }] : [])
        ],
        preFlightWarnings: [],
        title: `Update Lease: ${l.tenantName}`,
        deepLinkTab: 'rental_mgmt'
      };
    },
    execute: async (args, ctx) => {
      const res = await resolveLease(ctx.tenantId, args.leaseQuery);
      if (res.status !== 'FOUND' || !res.doc) return { success: false, summary: 'Lease not found.' };
      const before = res.doc;
      const updates: Record<string, any> = {};
      if (args.rentStatus) {
        updates.monthlyRentPaymentStatus = args.rentStatus;
        if (args.rentStatus === 'Paid') {
          updates.lastRentPaidAt = new Date();
          updates.arrearsAmount = 0;
        }
      }
      if (args.renewalStatus) updates.renewalStatus = args.renewalStatus;
      if (args.policeVerificationStatus) updates.policeVerificationStatus = args.policeVerificationStatus;

      await RealEstateLease.updateOne({ _id: before._id, tenantId: ctx.tenantId }, { $set: updates });
      return {
        success: true,
        summary: `Updated lease for ${before.propertyTitle} (${before.tenantName}).`,
        affectedModel: 'RealEstateLease',
        affectedId: String(before._id),
        deepLinkTab: 'rental_mgmt',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateLease',
          documentId: String(before._id),
          beforeSnapshot: {
            monthlyRentPaymentStatus: before.monthlyRentPaymentStatus,
            lastRentPaidAt: before.lastRentPaidAt,
            arrearsAmount: before.arrearsAmount,
            renewalStatus: before.renewalStatus,
            policeVerificationStatus: before.policeVerificationStatus
          }
        }
      };
    }
  },
  {
    name: 'finance.calculate_split',
    domain: 'FINANCE_POST_HANDOVER',
    title: 'Indian Brokerage, GST & TDS Calculator',
    description: 'Pure-TypeScript deterministic calculator for gross brokerage, 18% GST, 5% TDS (Sec 194H), net developer receivable, and sub-broker split.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'commissions',
    handbookHint: '{ dealValueInr: number, brokeragePct: number, subBrokerSharePct?: number, gstPct?: number, tdsPct?: number }',
    inputSchema: z.object({
      dealValueInr: z.union([z.number(), z.string()]),
      brokeragePct: z.number().min(0).max(25),
      subBrokerSharePct: z.number().min(0).max(100).optional(),
      gstPct: z.number().min(0).max(28).optional(),
      tdsPct: z.number().min(0).max(20).optional()
    }),
    execute: async (args) => {
      const val = parseIndianCurrency(args.dealValueInr) || 0;
      const calc = calculateBrokerageBreakdown({
        dealValueInr: val,
        brokeragePct: args.brokeragePct,
        subBrokerSharePct: args.subBrokerSharePct,
        gstPct: args.gstPct,
        tdsPct: args.tdsPct
      });

      return {
        success: true,
        summary: `On ${formatINR(calc.dealValueInr)} at ${calc.brokeragePct}%: Gross Brokerage ${formatINR(calc.grossBrokerage)}, +GST (${calc.gstPct}%) ${formatINR(calc.gstAmount)} = ${formatINR(calc.invoiceTotalWithGst)}, less TDS (${calc.tdsPct}%) ${formatINR(calc.tdsAmount)} → Net Receivable ${formatINR(calc.netReceivableFromDeveloper)}.${calc.subBrokerSharePct > 0 ? ` Sub-broker (${calc.subBrokerSharePct}%): ${formatINR(calc.subBrokerPayout)}, Agency Retained: ${formatINR(calc.agencyRetainedBeforeTax)}.` : ''}`,
        deepLinkTab: 'commissions',
        data: calc,
        cards: [
          {
            title: `Brokerage Breakdown (${calc.brokeragePct}% on ${formatINR(calc.dealValueInr)})`,
            subtitle: 'Deterministic India GST (18%) & Sec 194H TDS calculation',
            badge: 'INR',
            deepLinkTab: 'commissions',
            metrics: [
              { label: 'Gross Brokerage', value: formatINR(calc.grossBrokerage) },
              { label: `GST (${calc.gstPct}%)`, value: formatINR(calc.gstAmount) },
              { label: 'Invoice Total', value: formatINR(calc.invoiceTotalWithGst) },
              { label: `TDS (${calc.tdsPct}%)`, value: `-${formatINR(calc.tdsAmount)}` },
              { label: 'Net Receivable', value: formatINR(calc.netReceivableFromDeveloper) },
              ...(calc.subBrokerSharePct > 0
                ? [
                    { label: `Sub-Broker (${calc.subBrokerSharePct}%)`, value: formatINR(calc.subBrokerPayout) },
                    { label: 'Agency Retained', value: formatINR(calc.agencyRetainedBeforeTax) }
                  ]
                : [])
            ]
          }
        ]
      };
    }
  },
  {
    name: 'finance.manage_commission',
    domain: 'FINANCE_POST_HANDOVER',
    title: 'Brokerage Ledger, Invoice & Payout',
    description: 'Lists commission ledger (mode="list"), creates a brokerage ledger entry/invoice (mode="create", Finance/Manager/Principal), or marks payment received / payout released (mode="mark_received"|"release_payout", manual approval required).',
    riskTier: 'T3',
    minRole: 'finance',
    undoSupported: true,
    deepLinkTab: 'commissions',
    handbookHint: '{ mode: "list"|"create"|"mark_received"|"release_payout", commissionQuery?: string, dealQuery?: string, clientName?: string, propertyTitle?: string, developerName?: string, dealValue?: number, commissionPercentage?: number, receivedAmount?: number, invoiceRef?: string, payoutRefNote?: string }',
    inputSchema: z.object({
      mode: z.enum(['list', 'create', 'mark_received', 'release_payout']).default('list'),
      commissionQuery: z.string().optional(),
      dealQuery: z.string().optional(),
      clientName: z.string().optional(),
      propertyTitle: z.string().optional(),
      developerName: z.string().optional(),
      dealValue: z.union([z.number(), z.string()]).optional(),
      commissionPercentage: z.number().min(0).max(25).optional(),
      receivedAmount: z.union([z.number(), z.string()]).optional(),
      invoiceRef: z.string().optional(),
      payoutRefNote: z.string().optional()
    }),
    prepare: async (args, ctx) => {
      if (args.mode === 'list') {
        return { resolvedArgs: args, previewFields: [{ key: 'mode', label: 'Action', value: 'View brokerage ledger' }], preFlightWarnings: [] };
      }

      if (args.mode === 'create') {
        let dealDoc: any = null;
        if (args.dealQuery && !isStepRef(args.dealQuery)) {
          const d = await resolveDeal(ctx.tenantId, args.dealQuery);
          if (d.status === 'FOUND') dealDoc = d.doc;
        }
        const val = parseIndianCurrency(args.dealValue) ?? dealDoc?.dealValue ?? 0;
        const pct = args.commissionPercentage ?? dealDoc?.commissionPercentage ?? 2;
        if (!val) {
          return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: 'Please provide the Deal or Deal Value (INR) to create the brokerage ledger invoice.' };
        }
        const calc = calculateBrokerageBreakdown({ dealValueInr: val, brokeragePct: pct });
        return {
          resolvedArgs: {
            ...args,
            dealQuery: dealDoc ? String(dealDoc._id) : args.dealQuery,
            clientName: args.clientName || dealDoc?.clientName || 'Client',
            propertyTitle: args.propertyTitle || dealDoc?.propertyOrUnitTitle || 'Property',
            dealValue: val,
            commissionPercentage: pct
          },
          previewFields: [
            { key: 'client', label: 'Client / Property', value: `${args.clientName || dealDoc?.clientName || 'Client'} · ${args.propertyTitle || dealDoc?.propertyOrUnitTitle || 'Property'}` },
            { key: 'gross', label: 'Gross Brokerage', value: `${formatINR(calc.grossBrokerage)} (${pct}%)` },
            { key: 'gst', label: 'GST (18%)', value: formatINR(calc.gstAmount) },
            { key: 'tds', label: 'TDS (5% Sec 194H)', value: `-${formatINR(calc.tdsAmount)}` },
            { key: 'net', label: 'Net Receivable', value: formatINR(calc.netReceivableFromDeveloper) }
          ],
          preFlightWarnings: ['Financial ledger entry requires explicit Finance/Principal confirmation.'],
          title: 'Create Brokerage Invoice Ledger',
          deepLinkTab: 'commissions'
        };
      }

      const commRes = await resolveCommission(ctx.tenantId, args.commissionQuery || args.dealQuery || args.clientName);
      if (commRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'commissionQuery',
            entityType: 'commission',
            prompt: 'Multiple commission entries matched. Pick the exact ledger entry:',
            candidates: commRes.candidates!
          }
        };
      }
      if (commRes.status === 'NOT_FOUND') {
        return { resolvedArgs: args, previewFields: [], preFlightWarnings: [], missingInfoPrompt: 'Commission ledger entry not found.' };
      }
      const c = commRes.doc;
      const rcv = parseIndianCurrency(args.receivedAmount) ?? c.expectedAmount ?? c.grossCommission;
      return {
        resolvedArgs: { ...args, commissionQuery: String(c._id), receivedAmount: rcv },
        previewFields: [
          { key: 'entry', label: 'Ledger Entry', value: `${c.dealNumber} · ${c.clientName}` },
          {
            key: 'action',
            label: 'Update',
            value: args.mode === 'mark_received' ? `Mark Received (${formatINR(rcv)})` : 'Mark Payout Disbursed'
          },
          ...(args.payoutRefNote ? [{ key: 'payoutRefNote', label: 'UTR / Ref Note', value: args.payoutRefNote, editable: true }] : [])
        ],
        preFlightWarnings: ['Financial status mutation requires explicit confirmation and is logged in audit trail.'],
        title: args.mode === 'mark_received' ? `Record Receipt: ${formatINR(rcv)}` : `Release Payout: ${c.dealNumber}`,
        deepLinkTab: 'commissions'
      };
    },
    execute: async (args, ctx) => {
      if (args.mode === 'list') {
        const list = await RealEstateCommission.find({ tenantId: ctx.tenantId }).sort({ updatedAt: -1 }).limit(10).lean();
        return {
          success: true,
          summary: `Loaded ${list.length} brokerage ledger record(s).`,
          deepLinkTab: 'commissions',
          data: { commissions: list },
          cards: (list as any[]).map((c) => ({
            title: `${c.dealNumber} — ${c.clientName}`,
            subtitle: `${c.propertyTitle}${c.invoiceRef ? ` · Inv ${c.invoiceRef}` : ''}`,
            badge: c.ledgerStatus || c.payoutStatus,
            deepLinkTab: 'commissions',
            metrics: [
              { label: 'Gross', value: formatINR(c.grossCommission) },
              { label: 'Received', value: formatINR(c.receivedAmount || 0) }
            ]
          }))
        };
      }

      if (args.mode === 'create') {
        const val = parseIndianCurrency(args.dealValue) || 0;
        const pct = args.commissionPercentage ?? 2;
        const calc = calculateBrokerageBreakdown({ dealValueInr: val, brokeragePct: pct });
        const invRef = args.invoiceRef || `INV-${Date.now().toString().slice(-6)}`;
        const created = await RealEstateCommission.create({
          tenantId: ctx.tenantId,
          vertical: 'broker_os',
          dealId: args.dealQuery && !isStepRef(args.dealQuery) ? args.dealQuery : undefined,
          dealNumber: `DL-${Date.now().toString().slice(-5)}`,
          clientName: args.clientName || 'Client',
          propertyTitle: args.propertyTitle || 'Property',
          developerName: args.developerName,
          dealValue: val,
          commissionPercentage: pct,
          expectedAmount: calc.netReceivableFromDeveloper,
          receivedAmount: 0,
          ledgerStatus: 'Invoiced',
          invoiceRef: invRef,
          grossCommission: calc.grossBrokerage,
          agentName: ctx.userName || 'Advisor',
          agentSharePercentage: 30,
          agentPayout: Math.round(calc.grossBrokerage * 0.3),
          teamLeadOverride: 0,
          brokerageRetention: Math.round(calc.grossBrokerage * 0.7),
          tdsDeduction: calc.tdsAmount,
          currency: 'INR',
          payoutStatus: 'Pending Approval',
          gstDetails: { gstType: 'CGST+SGST', gstRate: 18, gstAmount: calc.gstAmount, invoiceNumber: invRef },
          tdsDetails: { section: '194H', rate: 5, amount: calc.tdsAmount, form26asStatus: 'Pending' },
          netProfit: Math.round(calc.grossBrokerage * 0.7)
        });
        return {
          success: true,
          summary: `Created brokerage ledger ${invRef}: Gross ${formatINR(calc.grossBrokerage)}, GST ${formatINR(calc.gstAmount)}, Net Receivable ${formatINR(calc.netReceivableFromDeveloper)}.`,
          affectedModel: 'RealEstateCommission',
          affectedId: String(created._id),
          deepLinkTab: 'commissions',
          outputs: { commissionId: String(created._id), invoiceRef: invRef },
          undo: { operation: 'DELETE', modelName: 'RealEstateCommission', documentId: String(created._id) }
        };
      }

      const commRes = await resolveCommission(ctx.tenantId, args.commissionQuery);
      if (commRes.status !== 'FOUND' || !commRes.doc) return { success: false, summary: 'Commission entry not found.' };
      const before = commRes.doc;
      const updates: Record<string, any> =
        args.mode === 'mark_received'
          ? {
              ledgerStatus: 'Received',
              receivedAmount: parseIndianCurrency(args.receivedAmount) ?? before.expectedAmount ?? before.grossCommission,
              ...(args.payoutRefNote ? { payoutRefNote: args.payoutRefNote } : {})
            }
          : {
              payoutStatus: 'Disbursed',
              disbursedAt: new Date(),
              ...(args.payoutRefNote ? { payoutRefNote: args.payoutRefNote } : {})
            };

      await RealEstateCommission.updateOne({ _id: before._id, tenantId: ctx.tenantId }, { $set: updates });
      return {
        success: true,
        summary:
          args.mode === 'mark_received'
            ? `Marked brokerage receipt of ${formatINR(updates.receivedAmount)} on ${before.dealNumber}.`
            : `Released payout on ${before.dealNumber} (${before.clientName}).`,
        affectedModel: 'RealEstateCommission',
        affectedId: String(before._id),
        deepLinkTab: 'commissions',
        undo: {
          operation: 'RESTORE',
          modelName: 'RealEstateCommission',
          documentId: String(before._id),
          beforeSnapshot: {
            ledgerStatus: before.ledgerStatus,
            receivedAmount: before.receivedAmount,
            payoutStatus: before.payoutStatus,
            disbursedAt: before.disbursedAt,
            payoutRefNote: before.payoutRefNote
          }
        }
      };
    }
  },

  {
    name: 'leases.convert_to_resale',
    domain: 'FINANCE_POST_HANDOVER',
    title: 'Convert Lease / Asset to Resale Deal',
    description: 'Converts an expiring lease or managed portfolio asset into an active Secondary Resale Deal.',
    riskTier: 'T2',
    minRole: 'advisor',
    undoSupported: true,
    deepLinkTab: 'deals',
    handbookHint:
      '{ leaseOrAssetQuery: string (lease code, tenant/owner name, or property title), targetPrice?: number|string ("3.2 Cr"), notes?: string }',
    inputSchema: z.object({
      leaseOrAssetQuery: z.string().min(1),
      targetPrice: z.union([z.number(), z.string()]).optional(),
      notes: z.string().max(400).optional()
    }),
    prepare: async (args, ctx) => {
      const leaseRes = await resolveLease(ctx.tenantId, args.leaseOrAssetQuery);
      const assetRes = leaseRes.status === 'FOUND' ? null : await resolveManagedAsset(ctx.tenantId, args.leaseOrAssetQuery);

      if (leaseRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'leaseOrAssetQuery',
            entityType: 'lease',
            prompt: `Multiple leases match "${args.leaseOrAssetQuery}". Which one should be converted to resale?`,
            candidates: leaseRes.candidates || []
          }
        };
      }
      if (assetRes?.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'leaseOrAssetQuery',
            entityType: 'asset',
            prompt: `Multiple managed assets match "${args.leaseOrAssetQuery}". Which one should be converted to resale?`,
            candidates: assetRes.candidates || []
          }
        };
      }

      const sourceDoc = leaseRes.status === 'FOUND' ? leaseRes.doc : assetRes?.status === 'FOUND' ? assetRes.doc : null;
      const sourceType = leaseRes.status === 'FOUND' ? 'lease' : assetRes?.status === 'FOUND' ? 'asset' : null;
      if (!sourceDoc || !sourceType) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `No lease or managed asset matched "${args.leaseOrAssetQuery}". Which property should I convert to resale?`,
          quickReplies: ['List managed assets', 'List active leases', 'No, cancel']
        };
      }

      const propertyTitle = sourceDoc.propertyTitle || sourceDoc.unitTitle || 'Managed Portfolio Unit';
      const ownerName = sourceDoc.landlordName || sourceDoc.ownerName || sourceDoc.tenantName || 'Property Owner';
      const ownerPhone = sourceDoc.landlordPhone || sourceDoc.ownerPhone || sourceDoc.tenantPhone || '+91 98200 00000';
      const targetPrice =
        parseIndianCurrency(args.targetPrice) ||
        Number(sourceDoc.resaleWatch?.targetExitPrice || 0) ||
        28000000;

      return {
        resolvedArgs: {
          ...args,
          sourceType,
          sourceId: String(sourceDoc._id),
          propertyTitle,
          ownerName,
          ownerPhone,
          targetPriceNum: targetPrice
        },
        title: `Convert to Resale: ${propertyTitle}`,
        subtitle: `Owner: ${ownerName}`,
        previewFields: [
          { key: 'propertyTitle', label: 'Property', value: propertyTitle },
          { key: 'ownerName', label: 'Owner', value: ownerName },
          { key: 'targetPrice', label: 'Target Resale Price', value: formatINR(targetPrice), editable: true, inputType: 'text' },
          { key: 'dealCategory', label: 'Category', value: 'Resale (2% Brokerage)' }
        ],
        preFlightWarnings: [],
        deepLinkTab: 'deals'
      };
    },
    execute: async (args, ctx) => {
      const targetPrice = parseIndianCurrency(args.targetPrice) || Number(args.targetPriceNum) || 28000000;
      const dealNumber = `CP-RSL-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`;
      const created = await RealEstateDeal.create({
        tenantId: ctx.tenantId,
        vertical: 'broker_os',
        dealNumber,
        clientName: args.ownerName || 'Property Owner',
        clientPhone: normalizeIndianPhone(args.ownerPhone) || '+91 98200 00000',
        agentName: ctx.userName || 'Advisor',
        propertyOrUnitTitle: args.propertyTitle || 'Managed Portfolio Unit',
        dealType: 'Sale',
        dealCategory: 'Resale',
        dealValue: targetPrice,
        commissionPercentage: 2,
        grossCommission: Math.round(targetPrice * 0.02),
        currency: 'INR',
        stage: 'Offer',
        country: 'IN',
        expectedCloseDate: new Date(Date.now() + 45 * 86400000),
        notes: args.notes || 'Secondary resale mandate initiated from Post-Handover radar via Pipo AI.'
      });

      if (args.sourceType === 'asset' && args.sourceId) {
        await RealEstateManagedAsset.updateOne(
          { _id: args.sourceId, tenantId: ctx.tenantId },
          {
            $set: {
              mandateStatus: 'Resale Watch',
              resaleOpportunityFlag: true,
              'resaleWatch.targetExitPrice': targetPrice,
              'resaleWatch.resaleMandateSigned': true
            }
          }
        );
      }

      return {
        success: true,
        summary: `Created Resale Deal ${dealNumber} for "${created.propertyOrUnitTitle}" at ${formatINR(targetPrice)}.`,
        affectedModel: 'RealEstateDeal',
        affectedId: String(created._id),
        deepLinkTab: 'deals',
        outputs: { dealId: String(created._id), dealNumber },
        undo: { operation: 'DELETE', modelName: 'RealEstateDeal', documentId: String(created._id) }
      };
    }
  }
];
