import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import RealEstateMandate, {
  MandateStatus,
  MandateType
} from '../../models/real_estate/RealEstateMandate';
import RealEstateSubBroker from '../../models/real_estate/RealEstateSubBroker';
import RealEstateManagedAsset, {
  IManagedAssetRentEntry,
  IManagedAssetTicket
} from '../../models/real_estate/RealEstateManagedAsset';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import RealEstateUnit from '../../models/real_estate/RealEstateUnit';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import RealEstateCommission from '../../models/real_estate/RealEstateCommission';
import RealEstateDemand from '../../models/real_estate/RealEstateDemand';
import RealEstateSnag from '../../models/real_estate/RealEstateSnag';
import RealEstateDirectory from '../../models/real_estate/RealEstateDirectory';
import { ensureDirectoriesSynced } from './directoryRouter';
import { emitTenantEvent } from '../events/realtimeEventHub';
import systemLogService from '../logging/systemLogService';
import {
  clampNumber,
  escapeRegex,
  pickFields,
  requireValidObjectId,
  resolveTenantId,
  sanitizeInput
} from './realEstateSecurity';

const router = Router();
const CP_VERTICAL = 'broker_os' as const;

function slugifyCpText(raw: string): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return cleaned || `cp-project-${Date.now().toString(36)}`;
}

async function recalculateProjectAndMandateCounts(tenantId: string, projectId: string) {
  const [totalUnits, availableUnits, bookedUnits] = await Promise.all([
    RealEstateUnit.countDocuments({ tenantId, vertical: CP_VERTICAL, projectId }),
    RealEstateUnit.countDocuments({ tenantId, vertical: CP_VERTICAL, projectId, status: 'Available' }),
    RealEstateUnit.countDocuments({
      tenantId,
      vertical: CP_VERTICAL,
      projectId,
      status: { $in: ['Booked', 'Sold'] }
    })
  ]);

  await Promise.all([
    RealEstateProject.updateOne(
      { _id: projectId, tenantId, vertical: CP_VERTICAL },
      { $set: { totalUnits, availableUnits } }
    ),
    RealEstateMandate.updateMany(
      { tenantId, vertical: CP_VERTICAL, projectId },
      { $set: { unitsSoldCount: bookedUnits } }
    )
  ]);

  return { totalUnits, availableUnits, bookedUnits };
}

// ── Exported Pure Domain Helpers (Reused by Routes & Integration Tests) ────────

export async function createBrokerMandateWithProject(params: {
  tenantId: string;
  projectName: string;
  developerName: string;
  developerContactName?: string;
  developerContactPhone?: string;
  reraNumber?: string;
  city?: string;
  location?: string;
  projectType?: 'Residential' | 'Corporate' | 'Agricultural' | 'Commercial' | 'Mixed-Use' | 'Plotted';
  status?: 'Pre-Launch' | 'Under Construction' | 'Ready to Move';
  mandateType?: MandateType;
  mandateStatus?: MandateStatus;
  commissionSlabPct?: number;
  volumeAcceleratorPct?: number;
  subBrokerDefaultSplitPct?: number;
  leadProtectionDays?: number;
  targetUnits?: number;
  validFrom?: Date | string;
  validTo?: Date | string;
  notes?: string;
}) {
  const projectName = String(params.projectName || '').trim();
  const developerName = String(params.developerName || '').trim();
  if (!projectName || !developerName) {
    throw new Error('Project name and developer name are required.');
  }

  const now = new Date();
  const suffix = Math.floor(100 + Math.random() * 900);
  const projectCode = `CP-PRJ-${Date.now().toString().slice(-4)}${suffix}`;
  const slug = `${slugifyCpText(projectName)}-${Date.now().toString(36).slice(-4)}`;
  const targetUnits = clampNumber(params.targetUnits, 1, 50000, 24);

  const project = await RealEstateProject.create({
    tenantId: params.tenantId,
    vertical: CP_VERTICAL,
    name: projectName,
    slug,
    projectCode,
    developerName,
    country: 'IN',
    city: String(params.city || 'Mumbai').trim(),
    location: String(params.location || 'Prime Urban Corridor').trim(),
    reraNumber: String(params.reraNumber || `MH-RERA-P51800${Math.floor(10000 + Math.random() * 89999)}`).trim(),
    projectType: params.projectType || 'Residential',
    launchDate: now,
    completionDate: new Date(now.getTime() + 540 * 86400000),
    status: params.status || 'Under Construction',
    totalUnits: targetUnits,
    availableUnits: targetUnits,
    grossDevelopmentValue: targetUnits * 15000000,
    estimatedConstructionCost: targetUnits * 9500000,
    projectedProfitMargin: 28,
    phases: [
      {
        phaseName: 'Mandate Tower A',
        towerName: 'Tower A',
        totalFloors: 20,
        unitsCount: targetUnits,
        completionTarget: 'Dec 2027'
      }
    ]
  });

  const validFrom = params.validFrom ? new Date(params.validFrom) : now;
  const validTo = params.validTo
    ? new Date(params.validTo)
    : new Date(validFrom.getTime() + 180 * 86400000);

  const mandate = await RealEstateMandate.create({
    tenantId: params.tenantId,
    vertical: CP_VERTICAL,
    mandateCode: `MND-${now.getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
    projectId: project._id.toString(),
    projectName: project.name,
    developerName: project.developerName,
    developerContactName: params.developerContactName,
    developerContactPhone: params.developerContactPhone,
    reraNumber: project.reraNumber,
    mandateType: params.mandateType || 'Sole Selling',
    status: params.mandateStatus || 'Active',
    commissionSlabPct: clampNumber(params.commissionSlabPct, 0, 25, 2.5),
    volumeAcceleratorPct: clampNumber(params.volumeAcceleratorPct, 0, 15, 0.5),
    subBrokerDefaultSplitPct: clampNumber(params.subBrokerDefaultSplitPct, 0, 100, 50),
    leadProtectionDays: clampNumber(params.leadProtectionDays, 1, 365, 45),
    targetUnits,
    unitsSoldCount: 0,
    validFrom,
    validTo,
    notes: params.notes
  });

  return { mandate, project };
}

export async function bulkGenerateBrokerUnits(params: {
  tenantId: string;
  mandateId: string;
  tower?: string;
  startFloor?: number;
  endFloor?: number;
  unitsPerFloor?: number;
  unitType?: string;
  carpetAreaSqFt?: number;
  superBuiltUpSqFt?: number;
  baseRatePerSqFt?: number;
  floorRisePerSqFt?: number;
  plcCharge?: number;
  carParkingCost?: number;
  isOcReceived?: boolean;
}) {
  const mandate = await RealEstateMandate.findOne({
    _id: params.mandateId,
    tenantId: params.tenantId,
    vertical: CP_VERTICAL
  });
  if (!mandate) {
    throw new Error('Mandate not found in Channel Partner OS.');
  }

  const tower = String(params.tower || 'Tower A').trim();
  const startFloor = clampNumber(params.startFloor, 1, 150, 1);
  const endFloor = clampNumber(params.endFloor, startFloor, 150, Math.min(startFloor + 2, 150));
  const unitsPerFloor = clampNumber(params.unitsPerFloor, 1, 12, 4);
  const carpetAreaSqFt = clampNumber(params.carpetAreaSqFt, 150, 50000, 950);
  const superBuiltUpSqFt = clampNumber(
    params.superBuiltUpSqFt,
    carpetAreaSqFt,
    80000,
    Math.round(carpetAreaSqFt * 1.32)
  );
  const baseRatePerSqFt = clampNumber(params.baseRatePerSqFt, 500, 500000, 18500);
  const floorRisePerSqFt = clampNumber(params.floorRisePerSqFt, 0, 50000, 120);
  const plcCharge = clampNumber(params.plcCharge, 0, 50000000, 250000);
  const carParkingCost = clampNumber(params.carParkingCost, 0, 10000000, 500000);
  const unitType = (params.unitType || '2BHK') as any;
  const isOcReceived = Boolean(params.isOcReceived);
  const facings = ['East', 'North', 'West', 'Park Facing'] as const;

  const existingUnits = await RealEstateUnit.find({
    tenantId: params.tenantId,
    vertical: CP_VERTICAL,
    projectId: mandate.projectId,
    tower
  })
    .select('unitNumber')
    .lean();
  const existingSet = new Set(existingUnits.map((u: any) => String(u.unitNumber)));

  const docs: any[] = [];
  for (let floor = startFloor; floor <= endFloor; floor++) {
    for (let series = 1; series <= unitsPerFloor; series++) {
      const unitNumber = `${tower.replace(/[^A-Z0-9]/gi, '').slice(0, 2).toUpperCase() || 'T'}-${floor}${String(series).padStart(2, '0')}`;
      if (existingSet.has(unitNumber)) continue;

      const baseAmount = Math.round(superBuiltUpSqFt * (baseRatePerSqFt + floor * floorRisePerSqFt));
      const totalAgreementValue = baseAmount + plcCharge + carParkingCost;

      docs.push({
        tenantId: params.tenantId,
        vertical: CP_VERTICAL,
        projectId: mandate.projectId,
        projectName: mandate.projectName,
        projectSlug: slugifyCpText(mandate.projectName),
        unitNumber,
        slug: `${slugifyCpText(mandate.projectName)}-${slugifyCpText(unitNumber)}`,
        tower,
        floor,
        unitType,
        carpetAreaSqFt,
        superBuiltUpSqFt,
        balconyAreaSqFt: Math.round(carpetAreaSqFt * 0.08),
        orientation: series % 2 === 0 ? 'North-East' : 'East',
        facing: facings[(series - 1) % facings.length],
        baseRatePerSqFt,
        floorRisePerSqFt,
        plcCharge,
        carParkingCost,
        parkingType: 'Stilt',
        parkingSlotsCount: 1,
        isOcReceived,
        totalAgreementValue,
        currency: 'INR',
        status: 'Available'
      });
    }
  }

  const created = docs.length > 0 ? await RealEstateUnit.insertMany(docs, { ordered: false }) : [];
  await recalculateProjectAndMandateCounts(params.tenantId, mandate.projectId);
  return { count: created.length, units: created };
}

export async function transitionBrokerUnitStatus(params: {
  tenantId: string;
  unitId: string;
  status: 'Available' | 'Held' | 'Reserved' | 'Booked' | 'Sold';
  buyerName?: string;
  agentName?: string;
  holdDurationMinutes?: number;
}) {
  const now = new Date();
  const nextStatus = params.status;

  if (nextStatus === 'Held') {
    const holdDurationMinutes = clampNumber(params.holdDurationMinutes, 5, 10080, 60);
    const locked = await RealEstateUnit.findOneAndUpdate(
      {
        _id: params.unitId,
        tenantId: params.tenantId,
        vertical: CP_VERTICAL,
        $or: [
          { status: 'Available' },
          { status: 'Held', holdExpiresAt: { $lte: now } },
          { status: 'Held', holdExpiresAt: { $exists: false } }
        ]
      },
      {
        $set: {
          status: 'Held',
          heldByBuyerName: String(params.buyerName || 'Walk-In Prospect').trim().slice(0, 120),
          heldByAgentName: String(params.agentName || 'Channel Partner Desk').trim().slice(0, 120),
          holdExpiresAt: new Date(now.getTime() + holdDurationMinutes * 60000)
        }
      },
      { new: true }
    );

    if (!locked) {
      const current = await RealEstateUnit.findOne({
        _id: params.unitId,
        tenantId: params.tenantId,
        vertical: CP_VERTICAL
      });
      if (!current) {
        return { notFound: true, error: 'Mandate inventory unit not found.' };
      }
      return {
        conflict: true,
        error: `Unit ${current.unitNumber} is currently ${current.status}${current.heldByBuyerName ? ` for ${current.heldByBuyerName}` : ''}. Release it before placing another hold.`
      };
    }

    await recalculateProjectAndMandateCounts(params.tenantId, locked.projectId);
    return { unit: locked };
  }

  const unit = await RealEstateUnit.findOne({
    _id: params.unitId,
    tenantId: params.tenantId,
    vertical: CP_VERTICAL
  });
  if (!unit) {
    return { notFound: true, error: 'Mandate inventory unit not found.' };
  }

  unit.status = nextStatus;
  if (nextStatus === 'Available') {
    unit.heldByBuyerName = undefined;
    unit.heldByAgentName = undefined;
    unit.holdExpiresAt = undefined;
  } else if (params.buyerName) {
    unit.heldByBuyerName = String(params.buyerName).trim().slice(0, 120);
    if (params.agentName) unit.heldByAgentName = String(params.agentName).trim().slice(0, 120);
    unit.holdExpiresAt = undefined;
  }

  await unit.save();
  await recalculateProjectAndMandateCounts(params.tenantId, unit.projectId);
  return { unit };
}

export async function recordBrokerDemandPayment(params: {
  tenantId: string;
  demandId: string;
  amount?: number;
  paymentMode?: string;
  transactionRef?: string;
}) {
  const demand = await RealEstateDemand.findOne({
    _id: params.demandId,
    tenantId: params.tenantId,
    vertical: CP_VERTICAL
  });
  if (!demand) {
    throw new Error('Demand notice not found.');
  }

  const remaining = Math.max(0, (demand.totalDue || 0) - (demand.paidAmount || 0));
  if (remaining <= 0) {
    throw new Error('This demand is already paid in full.');
  }

  const paymentAmount = clampNumber(params.amount, 1, remaining, remaining);
  demand.paidAmount = Math.min(demand.totalDue, (demand.paidAmount || 0) + paymentAmount);
  demand.status = demand.paidAmount >= demand.totalDue ? 'Paid' : 'Partially Paid';
  demand.paymentMode = String(params.paymentMode || 'RTGS').slice(0, 30);
  demand.transactionRef = String(
    params.transactionRef || `UTR-${Date.now().toString().slice(-8)}`
  ).slice(0, 60);
  demand.paidAt = new Date();
  await demand.save();

  if (demand.dealId && mongoose.Types.ObjectId.isValid(demand.dealId)) {
    await RealEstateDeal.findOneAndUpdate(
      { _id: demand.dealId, tenantId: params.tenantId, vertical: CP_VERTICAL },
      { $inc: { totalPaid: paymentAmount } }
    );
  }

  return { demand, paymentAmount };
}

export async function updateBrokerDealPostBooking(params: {
  tenantId: string;
  dealId: string;
  payload: Record<string, any>;
}) {
  const deal = await RealEstateDeal.findOne({
    _id: params.dealId,
    tenantId: params.tenantId,
    vertical: CP_VERTICAL
  });
  if (!deal) {
    throw new Error('Deal not found in Channel Partner OS.');
  }

  const safe = sanitizeInput(params.payload || {});

  if (safe.mandateId !== undefined) deal.mandateId = String(safe.mandateId || '').trim() || undefined;
  if (safe.possessionStatus !== undefined) deal.possessionStatus = safe.possessionStatus;
  if (safe.bbaStatus !== undefined) deal.bbaStatus = safe.bbaStatus;
  if (safe.allotmentNumber !== undefined) deal.allotmentNumber = String(safe.allotmentNumber || '').trim();

  if (safe.homeLoan && typeof safe.homeLoan === 'object') {
    const curLoan = (deal.homeLoan as any) || {};
    deal.homeLoan = {
      required: safe.homeLoan.required !== undefined ? Boolean(safe.homeLoan.required) : Boolean(curLoan.required),
      bankName: safe.homeLoan.bankName !== undefined ? String(safe.homeLoan.bankName).trim() : curLoan.bankName,
      dsaName: safe.homeLoan.dsaName !== undefined ? String(safe.homeLoan.dsaName).trim() : curLoan.dsaName,
      dsaPhone: safe.homeLoan.dsaPhone !== undefined ? String(safe.homeLoan.dsaPhone).trim() : curLoan.dsaPhone,
      stage: safe.homeLoan.stage || curLoan.stage || 'Not Started',
      sanctionedAmount:
        safe.homeLoan.sanctionedAmount !== undefined
          ? clampNumber(safe.homeLoan.sanctionedAmount, 0, 100000000000, 0)
          : curLoan.sanctionedAmount,
      applicationRef:
        safe.homeLoan.applicationRef !== undefined
          ? String(safe.homeLoan.applicationRef).trim()
          : curLoan.applicationRef,
      updatedAt: new Date()
    };
  }

  if (safe.registrationMilestone && typeof safe.registrationMilestone === 'object') {
    const curReg = (deal.registrationMilestone as any) || {};
    const toDateOrKeep = (val: unknown, fallback?: Date) => {
      if (val === null || val === '') return undefined;
      if (val === undefined) return fallback;
      const d = new Date(val as string);
      return Number.isNaN(d.getTime()) ? fallback : d;
    };
    deal.registrationMilestone = {
      allotmentIssuedAt: toDateOrKeep(safe.registrationMilestone.allotmentIssuedAt, curReg.allotmentIssuedAt),
      bbaExecutedAt: toDateOrKeep(safe.registrationMilestone.bbaExecutedAt, curReg.bbaExecutedAt),
      stampDutyPaid:
        safe.registrationMilestone.stampDutyPaid !== undefined
          ? Boolean(safe.registrationMilestone.stampDutyPaid)
          : Boolean(curReg.stampDutyPaid),
      stampDutyAmount:
        safe.registrationMilestone.stampDutyAmount !== undefined
          ? clampNumber(safe.registrationMilestone.stampDutyAmount, 0, 1000000000, 0)
          : curReg.stampDutyAmount,
      subRegistrarSlotAt: toDateOrKeep(safe.registrationMilestone.subRegistrarSlotAt, curReg.subRegistrarSlotAt),
      registeredAt: toDateOrKeep(safe.registrationMilestone.registeredAt, curReg.registeredAt),
      registrationNumber:
        safe.registrationMilestone.registrationNumber !== undefined
          ? String(safe.registrationMilestone.registrationNumber).trim()
          : curReg.registrationNumber
    };
  }

  let resolvedSubBrokerName = safe.subBrokerName !== undefined ? String(safe.subBrokerName).trim() : deal.subBrokerName;
  if (safe.subBrokerId !== undefined) {
    const subId = String(safe.subBrokerId || '').trim();
    deal.subBrokerId = subId || undefined;
    if (subId && mongoose.Types.ObjectId.isValid(subId)) {
      const sb = await RealEstateSubBroker.findOne({
        _id: subId,
        tenantId: params.tenantId,
        vertical: CP_VERTICAL
      }).lean<any>();
      if (sb) {
        resolvedSubBrokerName = sb.agencyName || sb.contactPerson;
        if (safe.subBrokerSplitPct === undefined && deal.subBrokerSplitPct === undefined) {
          deal.subBrokerSplitPct = sb.defaultSplitPct;
        }
      }
    } else if (!subId) {
      resolvedSubBrokerName = undefined;
    }
  }
  if (resolvedSubBrokerName !== undefined) {
    deal.subBrokerName = resolvedSubBrokerName || undefined;
  }
  if (safe.subBrokerSplitPct !== undefined) {
    deal.subBrokerSplitPct = clampNumber(safe.subBrokerSplitPct, 0, 100, 50);
  }

  await deal.save();

  // Propagate sub-broker split onto matching commission record if present
  let commissionUpdated = null;
  if (deal.subBrokerId || deal.subBrokerName) {
    const comm = await RealEstateCommission.findOne({
      tenantId: params.tenantId,
      dealNumber: deal.dealNumber
    });
    if (comm) {
      const splitPct = clampNumber(deal.subBrokerSplitPct, 0, 100, 50);
      const grossShare = Math.round((comm.grossCommission || 0) * (splitPct / 100));
      const tdsDeducted = Math.round(grossShare * 0.05);
      const netPayable = Math.max(0, grossShare - tdsDeducted);
      comm.subBrokerSplit = {
        subBrokerId: deal.subBrokerId,
        subBrokerName: deal.subBrokerName || 'Sub-Broker Partner',
        splitPercentage: splitPct,
        grossShare,
        tdsDeducted,
        netPayable,
        status: comm.subBrokerSplit?.status || 'Pending'
      };
      await comm.save();
      commissionUpdated = comm;
    }
  }

  return { deal, commission: commissionUpdated };
}

export async function convertBrokerDealToManagedAsset(params: {
  tenantId: string;
  dealId: string;
  ownerType?: 'End-User' | 'Domestic Investor' | 'NRI Investor';
  managementFeePct?: number;
  keysHeldCount?: number;
  targetExitPrice?: number;
}) {
  const deal = await RealEstateDeal.findOne({
    _id: params.dealId,
    tenantId: params.tenantId,
    vertical: CP_VERTICAL
  });
  if (!deal) {
    throw new Error('Deal not found in Channel Partner OS.');
  }

  const existing = await RealEstateManagedAsset.findOne({
    tenantId: params.tenantId,
    vertical: CP_VERTICAL,
    $or: [
      ...(deal.managedAssetId && mongoose.Types.ObjectId.isValid(deal.managedAssetId)
        ? [{ _id: deal.managedAssetId }]
        : []),
      { sourceDealId: deal._id.toString() }
    ]
  });

  if (existing) {
    if (deal.managedAssetId !== existing._id.toString() || deal.possessionStatus !== 'Converted to Managed Asset') {
      deal.managedAssetId = existing._id.toString();
      deal.possessionStatus = 'Converted to Managed Asset';
      await deal.save();
    }
    return { asset: existing, deal, alreadyExisted: true };
  }

  const assetCode = `AST-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`;
  const unitLabel = deal.unitNumber || deal.propertyOrUnitTitle.split('·').pop()?.trim() || 'Unit-01';
  const projectLabel = deal.projectName || deal.propertyOrUnitTitle.split('·')[0]?.trim() || 'Managed Residence';

  const asset = await RealEstateManagedAsset.create({
    tenantId: params.tenantId,
    vertical: CP_VERTICAL,
    assetCode,
    sourceDealId: deal._id.toString(),
    projectId: deal.projectId,
    projectName: projectLabel,
    unitNumber: unitLabel,
    propertyTitle: deal.propertyOrUnitTitle,
    ownerName: deal.clientName,
    ownerPhone: deal.clientPhone,
    ownerEmail: deal.clientEmail,
    ownerType: params.ownerType || 'Domestic Investor',
    mandateStatus: 'Handover In Progress',
    managementFeePct: clampNumber(params.managementFeePct, 0, 50, 8),
    keyCustody: {
      keysHeldCount: clampNumber(params.keysHeldCount, 0, 20, 2),
      accessCardsCount: 2,
      parkingStickersCount: 1,
      custodianName: deal.agentName || 'Channel Partner Asset Desk'
    },
    snagClearanceStatus: 'Inspection Pending',
    societyNocStatus: 'Pending Developer NOC',
    resaleWatch: {
      purchasePrice: deal.dealValue || 0,
      targetExitPrice: params.targetExitPrice || Math.round((deal.dealValue || 0) * 1.35),
      holdSinceDate: new Date(),
      targetExitDate: new Date(Date.now() + 730 * 86400000),
      resaleMandateSigned: false
    }
  });

  deal.managedAssetId = asset._id.toString();
  deal.possessionStatus = 'Converted to Managed Asset';
  await deal.save();

  return { asset, deal, alreadyExisted: false };
}

export async function upsertAssetRentLedgerEntry(params: {
  tenantId: string;
  assetId: string;
  monthKey: string;
  rentDue?: number;
  maintenanceDue?: number;
  collectedAmount?: number;
  status?: 'Due' | 'Collected' | 'Disbursed to Owner' | 'Overdue';
  payoutRef?: string;
}) {
  const asset = await RealEstateManagedAsset.findOne({
    _id: params.assetId,
    tenantId: params.tenantId,
    vertical: CP_VERTICAL
  });
  if (!asset) {
    throw new Error('Managed asset not found.');
  }

  const monthKey = String(params.monthKey || '').trim() || new Date().toISOString().slice(0, 7);
  const rentDue = clampNumber(params.rentDue, 0, 50000000, 0);
  const maintenanceDue = clampNumber(params.maintenanceDue, 0, 5000000, 0);
  const collectedAmount = clampNumber(params.collectedAmount, 0, 50000000, 0);
  const feePct = clampNumber(asset.managementFeePct, 0, 50, 8);
  const managementFeeDeducted = Math.round(collectedAmount * (feePct / 100));
  const netOwnerPayout = Math.max(0, collectedAmount - managementFeeDeducted);
  const entryStatus =
    params.status || (collectedAmount > 0 ? 'Collected' : 'Due');

  const nextEntry: IManagedAssetRentEntry = {
    monthKey,
    rentDue,
    maintenanceDue,
    collectedAmount,
    managementFeeDeducted,
    netOwnerPayout,
    status: entryStatus,
    ...(collectedAmount > 0 ? { collectedAt: new Date() } : {}),
    ...(params.payoutRef ? { payoutRef: String(params.payoutRef).trim().slice(0, 60) } : {})
  };

  const idx = (asset.rentLedger || []).findIndex((e: IManagedAssetRentEntry) => e.monthKey === monthKey);
  if (idx >= 0) {
    asset.rentLedger[idx] = nextEntry;
  } else {
    asset.rentLedger.push(nextEntry);
  }
  asset.rentLedger.sort((a: IManagedAssetRentEntry, b: IManagedAssetRentEntry) =>
    b.monthKey.localeCompare(a.monthKey)
  );
  await asset.save();
  return { asset, entry: nextEntry };
}

export async function addOrUpdateAssetMaintenanceTicket(params: {
  tenantId: string;
  assetId: string;
  ticketId?: string;
  title?: string;
  category?: IManagedAssetTicket['category'];
  reportedBy?: IManagedAssetTicket['reportedBy'];
  vendorName?: string;
  estimatedCost?: number;
  ownerApproved?: boolean;
  status?: IManagedAssetTicket['status'];
}) {
  const asset = await RealEstateManagedAsset.findOne({
    _id: params.assetId,
    tenantId: params.tenantId,
    vertical: CP_VERTICAL
  });
  if (!asset) {
    throw new Error('Managed asset not found.');
  }

  if (params.ticketId) {
    const existingIdx = (asset.maintenanceTickets || []).findIndex(
      (t: IManagedAssetTicket) => t.ticketId === params.ticketId
    );
    if (existingIdx < 0) {
      throw new Error('Maintenance ticket not found.');
    }
    const cur = asset.maintenanceTickets[existingIdx];
    if (params.title !== undefined) cur.title = String(params.title).trim();
    if (params.category !== undefined) cur.category = params.category;
    if (params.vendorName !== undefined) cur.vendorName = String(params.vendorName).trim();
    if (params.estimatedCost !== undefined) {
      cur.estimatedCost = clampNumber(params.estimatedCost, 0, 10000000, cur.estimatedCost);
    }
    if (params.ownerApproved !== undefined) cur.ownerApproved = Boolean(params.ownerApproved);
    if (params.status !== undefined) {
      cur.status = params.status;
      if (params.status === 'Completed') cur.resolvedAt = new Date();
    }
    await asset.save();
    return { asset, ticket: cur };
  }

  const title = String(params.title || '').trim();
  if (!title) {
    throw new Error('Ticket title is required.');
  }
  const ticket: IManagedAssetTicket = {
    ticketId: `TCK-${Math.floor(1000 + Math.random() * 9000)}`,
    title,
    category: params.category || 'Plumbing',
    reportedBy: params.reportedBy || 'Tenant',
    vendorName: params.vendorName ? String(params.vendorName).trim() : undefined,
    estimatedCost: clampNumber(params.estimatedCost, 0, 10000000, 0),
    ownerApproved: Boolean(params.ownerApproved),
    status: params.status || (params.ownerApproved ? 'In Progress' : 'Awaiting Owner Approval'),
    createdAt: new Date()
  };
  asset.maintenanceTickets.unshift(ticket);
  await asset.save();
  return { asset, ticket };
}

// ── 1. MANDATED PROJECTS, LIVE STACKING & ATOMIC HOLDS ───────────────────────

router.get('/cp/mandates', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const mandates = await RealEstateMandate.find({ tenantId, vertical: CP_VERTICAL })
      .sort({ createdAt: -1 })
      .lean();
    const projectIds = mandates.map((m: any) => m.projectId).filter(Boolean);
    const [projects, units] = await Promise.all([
      RealEstateProject.find({ tenantId, vertical: CP_VERTICAL, _id: { $in: projectIds } }).lean(),
      RealEstateUnit.find({ tenantId, vertical: CP_VERTICAL, projectId: { $in: projectIds } })
        .select('projectId status isOcReceived')
        .lean()
    ]);

    const projectById = new Map(projects.map((p: any) => [String(p._id), p]));
    const enriched = mandates.map((m: any) => {
      const mUnits = units.filter((u: any) => u.projectId === m.projectId);
      return {
        ...m,
        project: projectById.get(String(m.projectId)) || null,
        unitStats: {
          total: mUnits.length,
          available: mUnits.filter((u: any) => u.status === 'Available').length,
          held: mUnits.filter((u: any) => u.status === 'Held').length,
          booked: mUnits.filter((u: any) => u.status === 'Booked' || u.status === 'Sold').length,
          ocReady: mUnits.filter((u: any) => Boolean(u.isOcReceived)).length
        }
      };
    });

    res.json({ success: true, mandates: enriched });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/cp/mandates', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    const safe = sanitizeInput(req.body || {});
    const { mandate, project } = await createBrokerMandateWithProject({
      tenantId,
      projectName: safe.projectName,
      developerName: safe.developerName,
      developerContactName: safe.developerContactName,
      developerContactPhone: safe.developerContactPhone,
      reraNumber: safe.reraNumber,
      city: safe.city,
      location: safe.location,
      projectType: safe.projectType,
      status: safe.projectStatus,
      mandateType: safe.mandateType,
      mandateStatus: safe.status,
      commissionSlabPct: safe.commissionSlabPct,
      volumeAcceleratorPct: safe.volumeAcceleratorPct,
      subBrokerDefaultSplitPct: safe.subBrokerDefaultSplitPct,
      leadProtectionDays: safe.leadProtectionDays,
      targetUnits: safe.targetUnits,
      validFrom: safe.validFrom,
      validTo: safe.validTo,
      notes: safe.notes
    });

    await ensureDirectoriesSynced(tenantId, 'broker');

    systemLogService.logInfo(
      'REAL_ESTATE',
      'CP_MANDATE_CREATED',
      `Created Channel Partner mandate "${mandate.projectName}" (${mandate.mandateType}, ${mandate.commissionSlabPct}%).`,
      {
        tenantId,
        vertical: CP_VERTICAL,
        req,
        target: { type: 'mandate', id: mandate._id.toString(), name: mandate.projectName }
      }
    );

    res.status(201).json({ success: true, mandate, project });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/cp/mandates/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'mandate ID')) return;

    const clean = pickFields<any>(req.body, [
      'status',
      'mandateType',
      'commissionSlabPct',
      'volumeAcceleratorPct',
      'subBrokerDefaultSplitPct',
      'leadProtectionDays',
      'targetUnits',
      'developerContactName',
      'developerContactPhone',
      'notes'
    ]);
    const mandate = await RealEstateMandate.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!mandate) return res.status(404).json({ success: false, error: 'Mandate not found.' });
    res.json({ success: true, mandate });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/cp/mandates/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'mandate ID')) return;

    const mandate = await RealEstateMandate.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!mandate) return res.status(404).json({ success: false, error: 'Mandate not found.' });
    await Promise.all([
      RealEstateProject.deleteOne({ _id: mandate.projectId, tenantId, vertical: CP_VERTICAL }),
      RealEstateUnit.deleteMany({ projectId: mandate.projectId, tenantId, vertical: CP_VERTICAL }),
      RealEstateDirectory.deleteMany({ tenantId, scope: 'broker', projectId: mandate.projectId })
    ]);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/cp/mandates/:id/units', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'mandate ID')) return;

    const mandate = await RealEstateMandate.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    }).lean<any>();
    if (!mandate) return res.status(404).json({ success: false, error: 'Mandate not found.' });

    // Lazily release expired 60-min timed holds inside Channel Partner OS only
    await RealEstateUnit.updateMany(
      {
        tenantId,
        vertical: CP_VERTICAL,
        projectId: mandate.projectId,
        status: 'Held',
        holdExpiresAt: { $lte: new Date() }
      },
      { $set: { status: 'Available' }, $unset: { heldByBuyerName: '', heldByAgentName: '', holdExpiresAt: '' } }
    );

    const query: Record<string, any> = {
      tenantId,
      vertical: CP_VERTICAL,
      projectId: mandate.projectId
    };
    if (req.query.tower && req.query.tower !== 'all') query.tower = String(req.query.tower).slice(0, 80);
    if (req.query.status && req.query.status !== 'all') query.status = String(req.query.status).slice(0, 30);
    if (req.query.ocOnly === 'true') query.isOcReceived = true;
    if (req.query.search) {
      const safe = escapeRegex(req.query.search);
      query.$or = [
        { unitNumber: { $regex: safe, $options: 'i' } },
        { unitType: { $regex: safe, $options: 'i' } },
        { tower: { $regex: safe, $options: 'i' } }
      ];
    }

    const units = await RealEstateUnit.find(query).sort({ floor: -1, unitNumber: 1 }).lean();
    res.json({ success: true, mandate, units });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/cp/mandates/:id/units', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'mandate ID')) return;

    const mandate = await RealEstateMandate.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!mandate) return res.status(404).json({ success: false, error: 'Mandate not found.' });

    const safe = sanitizeInput(req.body || {});
    const floor = clampNumber(safe.floor, 0, 150, 1);
    const carpetAreaSqFt = clampNumber(safe.carpetAreaSqFt, 100, 100000, 950);
    const superBuiltUpSqFt = clampNumber(
      safe.superBuiltUpSqFt,
      carpetAreaSqFt,
      200000,
      Math.round(carpetAreaSqFt * 1.32)
    );
    const baseRatePerSqFt = clampNumber(safe.baseRatePerSqFt, 100, 1000000, 18500);
    const floorRisePerSqFt = clampNumber(safe.floorRisePerSqFt, 0, 100000, 120);
    const plcCharge = clampNumber(safe.plcCharge, 0, 100000000, 0);
    const carParkingCost = clampNumber(safe.carParkingCost, 0, 20000000, 500000);
    const totalAgreementValue =
      safe.totalAgreementValue !== undefined
        ? clampNumber(safe.totalAgreementValue, 10000, 100000000000, 10000000)
        : Math.round(superBuiltUpSqFt * (baseRatePerSqFt + floor * floorRisePerSqFt) + plcCharge + carParkingCost);

    const unitNumber = String(safe.unitNumber || '').trim();
    if (!unitNumber) return res.status(400).json({ success: false, error: 'Unit number is required.' });

    const unit = await RealEstateUnit.create({
      tenantId,
      vertical: CP_VERTICAL,
      projectId: mandate.projectId,
      projectName: mandate.projectName,
      projectSlug: slugifyCpText(mandate.projectName),
      unitNumber,
      slug: `${slugifyCpText(mandate.projectName)}-${slugifyCpText(unitNumber)}`,
      tower: String(safe.tower || 'Tower A').trim(),
      floor,
      unitType: safe.unitType || '2BHK',
      carpetAreaSqFt,
      superBuiltUpSqFt,
      facing: safe.facing || 'East',
      baseRatePerSqFt,
      floorRisePerSqFt,
      plcCharge,
      carParkingCost,
      isOcReceived: Boolean(safe.isOcReceived),
      totalAgreementValue,
      currency: 'INR',
      status: safe.status || 'Available'
    });

    await recalculateProjectAndMandateCounts(tenantId, mandate.projectId);
    await ensureDirectoriesSynced(tenantId, 'broker');
    res.status(201).json({ success: true, unit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/cp/mandates/:id/units/bulk-generate', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'mandate ID')) return;

    const safe = sanitizeInput(req.body || {});
    const result = await bulkGenerateBrokerUnits({
      tenantId,
      mandateId: req.params.id,
      tower: safe.tower,
      startFloor: safe.startFloor,
      endFloor: safe.endFloor,
      unitsPerFloor: safe.unitsPerFloor,
      unitType: safe.unitType,
      carpetAreaSqFt: safe.carpetAreaSqFt,
      superBuiltUpSqFt: safe.superBuiltUpSqFt,
      baseRatePerSqFt: safe.baseRatePerSqFt,
      floorRisePerSqFt: safe.floorRisePerSqFt,
      plcCharge: safe.plcCharge,
      carParkingCost: safe.carParkingCost,
      isOcReceived: safe.isOcReceived
    });
    await ensureDirectoriesSynced(tenantId, 'broker');
    res.status(201).json({ success: true, ...result });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/cp/units/:unitId/status', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.unitId, res, 'unit ID')) return;

    const safe = sanitizeInput(req.body || {});
    const result = await transitionBrokerUnitStatus({
      tenantId,
      unitId: req.params.unitId,
      status: safe.status,
      buyerName: safe.buyerName,
      agentName: safe.agentName,
      holdDurationMinutes: safe.holdDurationMinutes
    });

    if (result.notFound) return res.status(404).json({ success: false, error: result.error });
    if (result.conflict) return res.status(409).json({ success: false, error: result.error });
    res.json({ success: true, unit: result.unit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 2. POST-BOOKING DEMANDS, HOME LOAN DSA & REGISTRATION MILESTONES ──────────

router.get('/cp/demands', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const query: Record<string, any> = { tenantId, vertical: CP_VERTICAL };
    if (req.query.status && req.query.status !== 'all') query.status = String(req.query.status).slice(0, 40);
    if (req.query.dealId) query.dealId = String(req.query.dealId).slice(0, 60);
    if (req.query.mandateId) query.mandateId = String(req.query.mandateId).slice(0, 60);
    if (req.query.search) {
      const safe = escapeRegex(req.query.search);
      query.$or = [
        { buyerName: { $regex: safe, $options: 'i' } },
        { projectName: { $regex: safe, $options: 'i' } },
        { unitNumber: { $regex: safe, $options: 'i' } },
        { demandNumber: { $regex: safe, $options: 'i' } }
      ];
    }

    const demands = await RealEstateDemand.find(query).sort({ dueDate: 1, createdAt: -1 }).lean();
    const allDemands =
      Object.keys(query).length <= 2
        ? demands
        : await RealEstateDemand.find({ tenantId, vertical: CP_VERTICAL }).lean();

    let totalBilled = 0;
    let totalCollected = 0;
    let totalOutstanding = 0;
    let totalOverdue = 0;
    for (const d of allDemands as any[]) {
      const rem = Math.max(0, (d.totalDue || 0) - (d.paidAmount || 0));
      totalBilled += d.totalDue || 0;
      totalCollected += d.paidAmount || 0;
      totalOutstanding += rem;
      if (d.status === 'Overdue' || (rem > 0 && d.dueDate && new Date(d.dueDate).getTime() < Date.now())) {
        totalOverdue += rem;
      }
    }

    res.json({
      success: true,
      demands,
      summary: {
        totalBilled,
        totalCollected,
        totalOutstanding,
        totalOverdue,
        collectionRatePct: totalBilled > 0 ? Number(((totalCollected / totalBilled) * 100).toFixed(1)) : 0
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/cp/demands', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, [
      'mandateId',
      'dealId',
      'dealNumber',
      'projectId',
      'projectName',
      'unitNumber',
      'buyerName',
      'buyerPhone',
      'milestoneName',
      'dueDate',
      'baseAmount',
      'gstRatePct',
      'notes'
    ]);

    const baseAmount = clampNumber(clean.baseAmount, 1, 10000000000, 0);
    if (baseAmount <= 0) {
      return res.status(400).json({ success: false, error: 'Demand baseAmount must be greater than zero.' });
    }
    const gstPct = clampNumber(clean.gstRatePct, 0, 28, 5);
    const gstAmount = Math.round(baseAmount * (gstPct / 100));
    const totalDue = baseAmount + gstAmount;

    const demand = await RealEstateDemand.create({
      tenantId,
      vertical: CP_VERTICAL,
      mandateId: clean.mandateId ? String(clean.mandateId).trim() : undefined,
      dealId: clean.dealId ? String(clean.dealId).trim() : undefined,
      dealNumber: clean.dealNumber ? String(clean.dealNumber).trim() : undefined,
      demandNumber: `CP-DM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
      projectId: String(clean.projectId || 'CP-PRJ').trim(),
      projectName: String(clean.projectName || 'Mandated Project').trim(),
      unitNumber: String(clean.unitNumber || 'Unit-01').trim(),
      buyerName: String(clean.buyerName || 'Buyer').trim(),
      buyerPhone: String(clean.buyerPhone || '').trim() || '+919820000000',
      milestoneName: String(clean.milestoneName || 'Construction Slab').trim(),
      dueDate: clean.dueDate ? new Date(clean.dueDate) : new Date(Date.now() + 14 * 86400000),
      baseAmount,
      gstAmount,
      totalDue,
      paidAmount: 0,
      escrowPercent: 70,
      currency: 'INR',
      status: 'Issued',
      notes: clean.notes
    });

    res.status(201).json({ success: true, demand });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/cp/demands/:id/record-payment', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'demand ID')) return;

    const safe = sanitizeInput(req.body || {});
    const result = await recordBrokerDemandPayment({
      tenantId,
      demandId: req.params.id,
      amount: safe.amount,
      paymentMode: safe.paymentMode,
      transactionRef: safe.transactionRef
    });
    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/cp/demands/:id/remind', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'demand ID')) return;

    const demand = await RealEstateDemand.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: { lastReminderSentAt: new Date() } },
      { new: true }
    );
    if (!demand) return res.status(404).json({ success: false, error: 'Demand not found.' });
    res.json({ success: true, demand });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/cp/demands/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'demand ID')) return;

    const deleted = await RealEstateDemand.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deleted) return res.status(404).json({ success: false, error: 'Demand not found.' });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.patch('/cp/deals/:id/post-booking', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const result = await updateBrokerDealPostBooking({
      tenantId,
      dealId: req.params.id,
      payload: req.body || {}
    });
    emitTenantEvent(tenantId, 'clients:updated', { dealId: req.params.id });
    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 3. SUB-BROKER NETWORK & SPLIT WATERFALLS ──────────────────────────────────

router.get('/cp/sub-brokers', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const [subBrokers, deals, commissions] = await Promise.all([
      RealEstateSubBroker.find({ tenantId, vertical: CP_VERTICAL }).sort({ createdAt: -1 }).lean(),
      RealEstateDeal.find({ tenantId, vertical: CP_VERTICAL, subBrokerId: { $exists: true, $ne: '' } })
        .select('subBrokerId dealNumber dealValue grossCommission subBrokerSplitPct')
        .lean(),
      RealEstateCommission.find({ tenantId, 'subBrokerSplit.subBrokerId': { $exists: true } })
        .select('dealNumber grossCommission subBrokerSplit')
        .lean()
    ]);

    const enriched = subBrokers.map((sb: any) => {
      const sbId = String(sb._id);
      const sbDeals = deals.filter((d: any) => d.subBrokerId === sbId);
      const sbComms = commissions.filter((c: any) => c.subBrokerSplit?.subBrokerId === sbId);

      const attributedVolume = sbDeals.reduce((sum: number, d: any) => sum + (d.dealValue || 0), 0);
      let grossShare = sbComms.reduce((sum: number, c: any) => sum + (c.subBrokerSplit?.grossShare || 0), 0);
      if (grossShare === 0 && sbDeals.length > 0) {
        grossShare = sbDeals.reduce((sum: number, d: any) => {
          const pct = d.subBrokerSplitPct ?? sb.defaultSplitPct ?? 50;
          return sum + Math.round((d.grossCommission || 0) * (pct / 100));
        }, 0);
      }
      const tdsDeducted = Math.round(grossShare * 0.05);
      const netPayable = Math.max(0, grossShare - tdsDeducted);

      return {
        ...sb,
        stats: {
          attributedDealsCount: sbDeals.length,
          attributedVolume,
          grossShare,
          tdsDeducted,
          netPayable
        }
      };
    });

    res.json({ success: true, subBrokers: enriched });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/cp/sub-brokers', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, [
      'agencyName',
      'contactPerson',
      'phone',
      'email',
      'reraNumber',
      'panNumber',
      'gstin',
      'tdsSection',
      'defaultSplitPct',
      'kycStatus',
      'active',
      'notes'
    ]);
    if (!clean.agencyName || !clean.contactPerson || !clean.phone) {
      return res.status(400).json({
        success: false,
        error: 'Agency name, contact person, and phone are required.'
      });
    }

    const subBroker = await RealEstateSubBroker.create({
      ...clean,
      tenantId,
      vertical: CP_VERTICAL,
      subBrokerCode: `SUB-${Math.floor(1000 + Math.random() * 9000)}`,
      defaultSplitPct: clampNumber(clean.defaultSplitPct, 0, 100, 50)
    });
    res.status(201).json({ success: true, subBroker });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/cp/sub-brokers/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'sub-broker ID')) return;

    const clean = pickFields<any>(req.body, [
      'agencyName',
      'contactPerson',
      'phone',
      'email',
      'reraNumber',
      'panNumber',
      'gstin',
      'tdsSection',
      'defaultSplitPct',
      'kycStatus',
      'active',
      'notes'
    ]);
    if (clean.defaultSplitPct !== undefined) {
      clean.defaultSplitPct = clampNumber(clean.defaultSplitPct, 0, 100, 50);
    }
    const subBroker = await RealEstateSubBroker.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!subBroker) return res.status(404).json({ success: false, error: 'Sub-broker not found.' });
    res.json({ success: true, subBroker });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/cp/sub-brokers/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'sub-broker ID')) return;

    const deleted = await RealEstateSubBroker.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deleted) return res.status(404).json({ success: false, error: 'Sub-broker not found.' });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 4. HANDOVER SNAGGING & POST-DEVELOPMENT MANAGED ASSETS ────────────────────

router.get('/cp/snags', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const query: Record<string, any> = { tenantId, vertical: CP_VERTICAL };
    if (req.query.status && req.query.status !== 'all') query.status = String(req.query.status).slice(0, 40);
    if (req.query.severity && req.query.severity !== 'all') query.severity = String(req.query.severity).slice(0, 40);
    if (req.query.managedAssetId) query.managedAssetId = String(req.query.managedAssetId).slice(0, 60);

    const snags = await RealEstateSnag.find(query).sort({ createdAt: -1 }).lean();
    res.json({ success: true, snags });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/cp/snags', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, [
      'projectId',
      'projectName',
      'tower',
      'unitNumber',
      'title',
      'category',
      'severity',
      'assignedContractor',
      'managedAssetId',
      'reportedByName',
      'dueDate',
      'notes'
    ]);
    if (!clean.title || !clean.unitNumber) {
      return res.status(400).json({ success: false, error: 'Snag title and unit number are required.' });
    }

    const snag = await RealEstateSnag.create({
      tenantId,
      vertical: CP_VERTICAL,
      projectId: String(clean.projectId || 'CP-HANDOVER').trim(),
      projectName: String(clean.projectName || 'Mandated Project').trim(),
      tower: String(clean.tower || 'Tower A').trim(),
      unitNumber: String(clean.unitNumber).trim(),
      title: String(clean.title).trim(),
      category: clean.category || 'Civil & Masonry',
      severity: clean.severity || 'Major',
      status: 'Open',
      assignedContractor: String(clean.assignedContractor || 'Site Handover Contractor').trim(),
      managedAssetId: clean.managedAssetId ? String(clean.managedAssetId).trim() : undefined,
      reportedByName: clean.reportedByName ? String(clean.reportedByName).trim() : 'CP Inspector',
      dueDate: clean.dueDate ? new Date(clean.dueDate) : new Date(Date.now() + 7 * 86400000),
      notes: clean.notes
    });

    if (snag.managedAssetId && mongoose.Types.ObjectId.isValid(snag.managedAssetId)) {
      await RealEstateManagedAsset.updateOne(
        { _id: snag.managedAssetId, tenantId, vertical: CP_VERTICAL },
        { $set: { snagClearanceStatus: 'Open Snags' } }
      );
    }

    res.status(201).json({ success: true, snag });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/cp/snags/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'snag ID')) return;

    const clean = pickFields<any>(req.body, [
      'status',
      'severity',
      'assignedContractor',
      'notes',
      'buyerSignOff'
    ]);
    const update: Record<string, any> = {};
    if (clean.status) {
      update.status = clean.status;
      if (clean.status === 'Verified Closed') update.resolvedAt = new Date();
    }
    if (clean.severity) update.severity = clean.severity;
    if (clean.assignedContractor) update.assignedContractor = String(clean.assignedContractor).trim();
    if (clean.notes !== undefined) update.notes = String(clean.notes).trim();
    if (clean.buyerSignOff === true) {
      update.status = 'Verified Closed';
      update.resolvedAt = new Date();
      update.buyerSignedOffAt = new Date();
    }

    const snag = await RealEstateSnag.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: update },
      { new: true, runValidators: true }
    );
    if (!snag) return res.status(404).json({ success: false, error: 'Snag ticket not found.' });

    if (snag.managedAssetId && mongoose.Types.ObjectId.isValid(snag.managedAssetId)) {
      const remainingOpen = await RealEstateSnag.countDocuments({
        tenantId,
        vertical: CP_VERTICAL,
        managedAssetId: snag.managedAssetId,
        status: { $ne: 'Verified Closed' }
      });
      await RealEstateManagedAsset.updateOne(
        { _id: snag.managedAssetId, tenantId, vertical: CP_VERTICAL },
        { $set: { snagClearanceStatus: remainingOpen > 0 ? 'Open Snags' : 'Cleared' } }
      );
    }

    res.json({ success: true, snag });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/cp/snags/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'snag ID')) return;

    const deleted = await RealEstateSnag.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deleted) return res.status(404).json({ success: false, error: 'Snag ticket not found.' });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/cp/managed-assets', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const query: Record<string, any> = { tenantId, vertical: CP_VERTICAL };
    if (req.query.mandateStatus && req.query.mandateStatus !== 'all') {
      query.mandateStatus = String(req.query.mandateStatus).slice(0, 50);
    }
    if (req.query.ownerType && req.query.ownerType !== 'all') {
      query.ownerType = String(req.query.ownerType).slice(0, 40);
    }
    if (req.query.search) {
      const safe = escapeRegex(req.query.search);
      query.$or = [
        { propertyTitle: { $regex: safe, $options: 'i' } },
        { ownerName: { $regex: safe, $options: 'i' } },
        { unitNumber: { $regex: safe, $options: 'i' } },
        { assetCode: { $regex: safe, $options: 'i' } }
      ];
    }

    const assets = await RealEstateManagedAsset.find(query).sort({ updatedAt: -1 }).lean();
    res.json({ success: true, assets });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/cp/managed-assets', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const safe = sanitizeInput(req.body || {});
    if (!safe.propertyTitle || !safe.unitNumber || !safe.ownerName || !safe.ownerPhone) {
      return res.status(400).json({
        success: false,
        error: 'Property title, unit number, owner name, and owner phone are required.'
      });
    }

    const asset = await RealEstateManagedAsset.create({
      tenantId,
      vertical: CP_VERTICAL,
      assetCode: `AST-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      projectId: safe.projectId,
      projectName: safe.projectName,
      tower: safe.tower,
      unitNumber: String(safe.unitNumber).trim(),
      propertyTitle: String(safe.propertyTitle).trim(),
      ownerName: String(safe.ownerName).trim(),
      ownerPhone: String(safe.ownerPhone).trim(),
      ownerEmail: safe.ownerEmail ? String(safe.ownerEmail).trim() : undefined,
      ownerType: safe.ownerType || 'Domestic Investor',
      mandateStatus: safe.mandateStatus || 'Ready to Occupy',
      managementFeePct: clampNumber(safe.managementFeePct, 0, 50, 8),
      keyCustody: {
        keysHeldCount: clampNumber(safe.keysHeldCount, 0, 20, 2),
        accessCardsCount: clampNumber(safe.accessCardsCount, 0, 20, 2),
        parkingStickersCount: clampNumber(safe.parkingStickersCount, 0, 10, 1),
        lockerSlot: safe.lockerSlot,
        custodianName: safe.custodianName || 'Asset Management Desk'
      },
      snagClearanceStatus: safe.snagClearanceStatus || 'Inspection Pending',
      societyNocStatus: safe.societyNocStatus || 'Pending Developer NOC',
      resaleWatch: safe.resaleWatch
        ? {
            purchasePrice: clampNumber(safe.resaleWatch.purchasePrice, 0, 100000000000, 0),
            targetExitPrice: clampNumber(safe.resaleWatch.targetExitPrice, 0, 100000000000, 0),
            holdSinceDate: safe.resaleWatch.holdSinceDate ? new Date(safe.resaleWatch.holdSinceDate) : new Date(),
            targetExitDate: safe.resaleWatch.targetExitDate ? new Date(safe.resaleWatch.targetExitDate) : undefined,
            resaleMandateSigned: Boolean(safe.resaleWatch.resaleMandateSigned)
          }
        : undefined,
      notes: safe.notes
    });

    res.status(201).json({ success: true, asset });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/cp/managed-assets/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'managed asset ID')) return;

    const clean = pickFields<any>(req.body, [
      'ownerType',
      'mandateStatus',
      'managementFeePct',
      'keyCustody',
      'snagClearanceStatus',
      'societyNocStatus',
      'resaleWatch',
      'notes'
    ]);
    if (clean.managementFeePct !== undefined) {
      clean.managementFeePct = clampNumber(clean.managementFeePct, 0, 50, 8);
    }
    const asset = await RealEstateManagedAsset.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!asset) return res.status(404).json({ success: false, error: 'Managed asset not found.' });
    res.json({ success: true, asset });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/cp/managed-assets/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'managed asset ID')) return;

    const deleted = await RealEstateManagedAsset.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deleted) return res.status(404).json({ success: false, error: 'Managed asset not found.' });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/cp/managed-assets/from-deal/:dealId', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.dealId, res, 'deal ID')) return;

    const safe = sanitizeInput(req.body || {});
    const result = await convertBrokerDealToManagedAsset({
      tenantId,
      dealId: req.params.dealId,
      ownerType: safe.ownerType,
      managementFeePct: safe.managementFeePct,
      keysHeldCount: safe.keysHeldCount,
      targetExitPrice: safe.targetExitPrice
    });
    res.status(result.alreadyExisted ? 200 : 201).json({ success: true, ...result });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/cp/managed-assets/:id/rent-ledger', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'managed asset ID')) return;

    const safe = sanitizeInput(req.body || {});
    const result = await upsertAssetRentLedgerEntry({
      tenantId,
      assetId: req.params.id,
      monthKey: safe.monthKey,
      rentDue: safe.rentDue,
      maintenanceDue: safe.maintenanceDue,
      collectedAmount: safe.collectedAmount,
      status: safe.status,
      payoutRef: safe.payoutRef
    });
    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/cp/managed-assets/:id/tickets', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'managed asset ID')) return;

    const safe = sanitizeInput(req.body || {});
    const result = await addOrUpdateAssetMaintenanceTicket({
      tenantId,
      assetId: req.params.id,
      title: safe.title,
      category: safe.category,
      reportedBy: safe.reportedBy,
      vendorName: safe.vendorName,
      estimatedCost: safe.estimatedCost,
      ownerApproved: safe.ownerApproved,
      status: safe.status
    });
    res.status(201).json({ success: true, ...result });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/cp/managed-assets/:id/tickets/:ticketId', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'managed asset ID')) return;

    const safe = sanitizeInput(req.body || {});
    const result = await addOrUpdateAssetMaintenanceTicket({
      tenantId,
      assetId: req.params.id,
      ticketId: String(req.params.ticketId).trim(),
      title: safe.title,
      category: safe.category,
      vendorName: safe.vendorName,
      estimatedCost: safe.estimatedCost,
      ownerApproved: safe.ownerApproved,
      status: safe.status
    });
    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

export default router;
