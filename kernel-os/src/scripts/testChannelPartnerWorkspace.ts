import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import RealEstateProject from '../models/real_estate/RealEstateProject';
import RealEstateUnit from '../models/real_estate/RealEstateUnit';
import RealEstateDemand from '../models/real_estate/RealEstateDemand';
import RealEstateSnag from '../models/real_estate/RealEstateSnag';
import RealEstateLead from '../models/real_estate/RealEstateLead';
import RealEstateDeal from '../models/real_estate/RealEstateDeal';
import RealEstateCommission from '../models/real_estate/RealEstateCommission';
import RealEstateMandate from '../models/real_estate/RealEstateMandate';
import RealEstateSubBroker from '../models/real_estate/RealEstateSubBroker';
import RealEstateManagedAsset from '../models/real_estate/RealEstateManagedAsset';
import RealEstateDirectory from '../models/real_estate/RealEstateDirectory';
import { ensureDirectoriesSynced } from '../core/real_estate/directoryRouter';
import { registerLeadWithDeveloper } from '../core/real_estate/developerClientsRouter';
import {
  addOrUpdateAssetMaintenanceTicket,
  bulkGenerateBrokerUnits,
  convertBrokerDealToManagedAsset,
  createBrokerMandateWithProject,
  recordBrokerDemandPayment,
  transitionBrokerUnitStatus,
  updateBrokerDealPostBooking,
  upsertAssetRentLedgerEntry
} from '../core/real_estate/channelPartnerWorkspaceRouter';

const DEV_VERTICAL_MATCH = {
  $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }]
};

async function main() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const uniqueTag = Date.now();
  const tenant = await Tenant.create({
    name: `CP Workspace QA ${uniqueTag}`,
    slug: `cp-ws-qa-${uniqueTag}`,
    vertical: 'real_estate',
    planTier: 'enterprise',
    wallet: { balance: 500, currency: 'INR', lowBalanceAlert: false }
  });
  const tenantId = tenant._id.toString();

  try {
    console.log('1. Testing hard vertical isolation between developer_os and broker_os...');
    const devProj = await RealEstateProject.create({
      tenantId,
      vertical: 'developer_os',
      name: 'Developer Internal Project',
      slug: `dev-internal-${uniqueTag}`,
      projectCode: 'DEV-001',
      developerName: 'Developer Corp',
      country: 'IN',
      city: 'Mumbai',
      location: 'BKC',
      reraNumber: 'MH-RERA-DEV-001',
      launchDate: new Date(),
      completionDate: new Date(Date.now() + 365 * 86400000),
      totalUnits: 10,
      availableUnits: 10,
      grossDevelopmentValue: 100000000,
      estimatedConstructionCost: 60000000,
      projectedProfitMargin: 30
    });
    await RealEstateUnit.create({
      tenantId,
      vertical: 'developer_os',
      projectId: devProj._id.toString(),
      projectName: devProj.name,
      unitNumber: 'D-101',
      tower: 'Dev Tower',
      floor: 1,
      unitType: '2BHK',
      carpetAreaSqFt: 900,
      superBuiltUpSqFt: 1150,
      baseRatePerSqFt: 20000,
      totalAgreementValue: 23000000,
      currency: 'INR',
      status: 'Available'
    });
    await RealEstateDemand.create({
      tenantId,
      vertical: 'developer_os',
      demandNumber: 'DEV-DM-101',
      projectId: devProj._id.toString(),
      projectName: devProj.name,
      unitNumber: 'D-101',
      buyerName: 'Developer Buyer',
      buyerPhone: '+919820010001',
      milestoneName: 'Plinth',
      dueDate: new Date(),
      baseAmount: 500000,
      gstAmount: 25000,
      totalDue: 525000,
      paidAmount: 0,
      escrowPercent: 70,
      currency: 'INR',
      status: 'Issued'
    });
    await RealEstateSnag.create({
      tenantId,
      vertical: 'developer_os',
      projectId: devProj._id.toString(),
      projectName: devProj.name,
      tower: 'Dev Tower',
      unitNumber: 'D-101',
      title: 'Developer internal plastering check',
      category: 'Civil & Masonry',
      severity: 'Minor',
      status: 'Open',
      assignedContractor: 'Dev Civil Crew'
    });

    const devLead = await RealEstateLead.create({
      tenantId,
      vertical: 'developer_os',
      recordType: 'lead',
      name: 'Direct Developer Lead',
      phone: '+919820554433',
      country: 'IN',
      source: 'Meta Ads',
      interestedProject: 'Standalone Mandate Towers'
    });
    assert.ok(devLead._id);

    console.log('2. Testing standalone Channel Partner Mandate creation, bulk units & atomic 60m hold...');
    const { mandate, project: cpProject } = await createBrokerMandateWithProject({
      tenantId,
      projectName: 'Standalone Mandate Towers',
      developerName: 'External Builder Group',
      mandateType: 'Sole Selling',
      commissionSlabPct: 3,
      targetUnits: 12
    });
    assert.equal(mandate.vertical, 'broker_os');
    assert.equal(cpProject.vertical, 'broker_os');

    const bulkRes = await bulkGenerateBrokerUnits({
      tenantId,
      mandateId: mandate._id.toString(),
      tower: 'Tower A',
      startFloor: 1,
      endFloor: 3,
      unitsPerFloor: 4,
      unitType: '3BHK',
      carpetAreaSqFt: 1250,
      baseRatePerSqFt: 19000
    });
    assert.equal(bulkRes.count, 12, 'Should bulk-generate 12 broker_os floor units');

    // Verify Developer queries do NOT see broker_os records & vice-versa
    const [devProjs, cpProjs, devUnits, cpUnits, devDemands, devSnags] = await Promise.all([
      RealEstateProject.find({ tenantId, ...DEV_VERTICAL_MATCH }).lean(),
      RealEstateProject.find({ tenantId, vertical: 'broker_os' }).lean(),
      RealEstateUnit.find({ tenantId, ...DEV_VERTICAL_MATCH }).lean(),
      RealEstateUnit.find({ tenantId, vertical: 'broker_os' }).lean(),
      RealEstateDemand.find({ tenantId, ...DEV_VERTICAL_MATCH }).lean(),
      RealEstateSnag.find({ tenantId, ...DEV_VERTICAL_MATCH }).lean()
    ]);
    assert.equal(devProjs.length, 1);
    assert.equal(cpProjs.length, 1);
    assert.equal(devUnits.length, 1);
    assert.equal(cpUnits.length, 12);
    assert.equal(devDemands.length, 1);
    assert.equal(devSnags.length, 1);

    // Verify broker_os Finder directory sync & zero cross-leakage with developer_os directories
    await Promise.all([
      ensureDirectoriesSynced(tenantId, 'developer'),
      ensureDirectoriesSynced(tenantId, 'broker')
    ]);
    const [devDirs, cpDirs, syncedCpUnits, syncedDevUnits] = await Promise.all([
      RealEstateDirectory.find({ tenantId, scope: 'developer' }).lean(),
      RealEstateDirectory.find({ tenantId, scope: 'broker' }).lean(),
      RealEstateUnit.find({ tenantId, vertical: 'broker_os' }).lean(),
      RealEstateUnit.find({ tenantId, ...DEV_VERTICAL_MATCH }).lean()
    ]);
    assert.equal(devDirs.filter((d) => d.kind === 'project_root').length, 1);
    assert.equal(cpDirs.filter((d) => d.kind === 'project_root').length, 1);
    assert.equal(
      cpDirs.filter((d) => d.kind === 'project_root')[0].projectId,
      cpProject._id.toString()
    );
    assert.ok(
      cpDirs.some((d) => d.kind === 'tower' && d.name === 'Tower A'),
      'Expected broker_os Tower A directory subfolder'
    );
    assert.ok(
      syncedCpUnits.every((u) => Boolean(u.folderId)),
      'Every broker_os mandate unit must receive a broker folderId'
    );
    assert.ok(
      syncedDevUnits.every((u) => cpDirs.every((d) => String(d._id) !== u.folderId)),
      'Developer units must never be linked to broker directories'
    );

    // Ensure broker_os lead registration ignores matching-phone developer_os lead
    const cpLeadOne = await RealEstateLead.create({
      tenantId,
      vertical: 'broker_os',
      recordType: 'lead',
      name: 'CP Buyer Same Phone',
      phone: '+919820554433',
      country: 'IN',
      source: '99acres',
      interestedProject: 'Standalone Mandate Towers'
    });
    const regOne = await registerLeadWithDeveloper({
      tenantId,
      leadId: cpLeadOne._id.toString(),
      developerName: 'External Builder Group',
      projectName: 'Standalone Mandate Towers',
      channelPartnerName: 'Master CP Desk'
    });
    assert.equal(
      regOne.conflict,
      false,
      'broker_os registration must ignore developer_os direct leads (100% separate systems)'
    );
    assert.equal(regOne.registration.status, 'Accepted');

    // Same vertical (broker_os) duplicate registration still conflicts
    const cpLeadTwo = await RealEstateLead.create({
      tenantId,
      vertical: 'broker_os',
      recordType: 'lead',
      name: 'CP Sub-Broker Duplicate',
      phone: '+919820554433',
      country: 'IN',
      source: 'Referral',
      interestedProject: 'Standalone Mandate Towers'
    });
    const regTwo = await registerLeadWithDeveloper({
      tenantId,
      leadId: cpLeadTwo._id.toString(),
      developerName: 'External Builder Group',
      projectName: 'Standalone Mandate Towers',
      channelPartnerName: 'Sub-Broker Desk'
    });
    assert.equal(regTwo.conflict, true);
    assert.equal(regTwo.registration.status, 'Rejected - Duplicate');

    // Atomic 60-min soft-hold & concurrent lock guard
    const targetUnit = bulkRes.units[0];
    const holdRes = await transitionBrokerUnitStatus({
      tenantId,
      unitId: targetUnit._id.toString(),
      status: 'Held',
      buyerName: 'Aarav Khanna',
      agentName: 'Rohan Deshmukh',
      holdDurationMinutes: 60
    });
    assert.equal(holdRes.unit?.status, 'Held');
    assert.ok(holdRes.unit?.holdExpiresAt);

    const concurrentHold = await transitionBrokerUnitStatus({
      tenantId,
      unitId: targetUnit._id.toString(),
      status: 'Held',
      buyerName: 'Second Prospect'
    });
    assert.equal(concurrentHold.conflict, true, 'Concurrent hold on held unit must return conflict');

    const releaseRes = await transitionBrokerUnitStatus({
      tenantId,
      unitId: targetUnit._id.toString(),
      status: 'Available'
    });
    assert.equal(releaseRes.unit?.status, 'Available');

    console.log('3. Testing Sub-Broker splits (194H TDS), Home Loan DSA & Demand Collections...');
    const subBroker = await RealEstateSubBroker.create({
      tenantId,
      vertical: 'broker_os',
      subBrokerCode: 'SUB-9001',
      agencyName: 'Zenith Sub-CP Partners',
      contactPerson: 'Kunal Shah',
      phone: '+919820778899',
      reraNumber: 'MH-RERA-A51800099999',
      tdsSection: '194H',
      defaultSplitPct: 50,
      kycStatus: 'Verified',
      active: true
    });

    const cpDeal = await RealEstateDeal.create({
      tenantId,
      vertical: 'broker_os',
      dealNumber: `CP-DL-${uniqueTag}`,
      mandateId: mandate._id.toString(),
      projectId: cpProject._id.toString(),
      projectName: cpProject.name,
      unitId: targetUnit._id.toString(),
      unitNumber: targetUnit.unitNumber,
      clientName: 'Aarav Khanna',
      clientPhone: '+919820998877',
      clientEmail: 'aarav.khanna@example.com',
      agentName: 'Rohan Deshmukh',
      propertyOrUnitTitle: `${cpProject.name} · Unit ${targetUnit.unitNumber}`,
      dealType: 'Off-Plan Booking',
      dealCategory: 'Primary Developer',
      dealValue: 40000000,
      totalPaid: 0,
      commissionPercentage: 3,
      grossCommission: 1200000,
      currency: 'INR',
      stage: 'Closed Won',
      country: 'IN',
      expectedCloseDate: new Date(Date.now() + 15 * 86400000)
    });

    await RealEstateCommission.create({
      tenantId,
      dealNumber: cpDeal.dealNumber,
      clientName: cpDeal.clientName,
      propertyTitle: cpDeal.propertyOrUnitTitle,
      developerName: mandate.developerName,
      dealValue: cpDeal.dealValue,
      grossCommission: cpDeal.grossCommission,
      agentName: cpDeal.agentName,
      agentSharePercentage: 50,
      agentPayout: 600000,
      brokerageRetention: 600000,
      tdsDeduction: 60000,
      currency: 'INR',
      payoutStatus: 'Approved'
    });

    const postBookingRes = await updateBrokerDealPostBooking({
      tenantId,
      dealId: cpDeal._id.toString(),
      payload: {
        subBrokerId: subBroker._id.toString(),
        subBrokerSplitPct: 50,
        homeLoan: {
          required: true,
          bankName: 'HDFC Bank',
          dsaName: 'Priya DSA',
          stage: 'Sanctioned',
          sanctionedAmount: 30000000
        },
        registrationMilestone: {
          stampDutyPaid: true,
          stampDutyAmount: 2400000,
          registrationNumber: 'REG-BBE-901'
        }
      }
    });
    assert.equal(postBookingRes.deal.homeLoan?.stage, 'Sanctioned');
    assert.equal(postBookingRes.deal.registrationMilestone?.stampDutyPaid, true);
    assert.equal(postBookingRes.commission?.subBrokerSplit?.grossShare, 600000);
    assert.equal(postBookingRes.commission?.subBrokerSplit?.tdsDeducted, 30000);
    assert.equal(postBookingRes.commission?.subBrokerSplit?.netPayable, 570000);

    const cpDemand = await RealEstateDemand.create({
      tenantId,
      vertical: 'broker_os',
      demandNumber: `CP-DM-${uniqueTag}`,
      mandateId: mandate._id.toString(),
      dealId: cpDeal._id.toString(),
      dealNumber: cpDeal.dealNumber,
      projectId: cpProject._id.toString(),
      projectName: cpProject.name,
      unitNumber: targetUnit.unitNumber,
      buyerName: cpDeal.clientName,
      buyerPhone: cpDeal.clientPhone,
      milestoneName: 'Allotment 20% Slab',
      dueDate: new Date(Date.now() + 7 * 86400000),
      baseAmount: 2000000,
      gstAmount: 100000,
      totalDue: 2100000,
      paidAmount: 0,
      escrowPercent: 70,
      currency: 'INR',
      status: 'Issued'
    });

    const partialPay = await recordBrokerDemandPayment({
      tenantId,
      demandId: cpDemand._id.toString(),
      amount: 1000000,
      paymentMode: 'RTGS',
      transactionRef: 'UTR-PART-1'
    });
    assert.equal(partialPay.demand.status, 'Partially Paid');

    const fullPay = await recordBrokerDemandPayment({
      tenantId,
      demandId: cpDemand._id.toString(),
      amount: 1100000,
      paymentMode: 'RTGS',
      transactionRef: 'UTR-FULL-2'
    });
    assert.equal(fullPay.demand.status, 'Paid');

    const dealAfterPay = await RealEstateDeal.findById(cpDeal._id).lean<any>();
    assert.equal(dealAfterPay.totalPaid, 2100000);

    console.log('4. Testing Snagging Sign-Off, Idempotent Deal-to-Asset Conversion & NRI Rent Ledger...');
    const cpSnag = await RealEstateSnag.create({
      tenantId,
      vertical: 'broker_os',
      projectId: cpProject._id.toString(),
      projectName: cpProject.name,
      tower: 'Tower A',
      unitNumber: targetUnit.unitNumber,
      title: 'Balcony glass railing sealant touch-up',
      category: 'Carpentry & Glazing',
      severity: 'Major',
      status: 'Open',
      assignedContractor: 'Crystal Glass Works',
      reportedByName: 'CP Handover Inspector'
    });
    const closedSnag = await RealEstateSnag.findOneAndUpdate(
      { _id: cpSnag._id, tenantId, vertical: 'broker_os' },
      { $set: { status: 'Verified Closed', resolvedAt: new Date(), buyerSignedOffAt: new Date() } },
      { new: true }
    ).lean<any>();
    assert.equal(closedSnag?.status, 'Verified Closed');
    assert.ok(closedSnag?.buyerSignedOffAt);

    const conv1 = await convertBrokerDealToManagedAsset({
      tenantId,
      dealId: cpDeal._id.toString(),
      ownerType: 'NRI Investor',
      managementFeePct: 8,
      keysHeldCount: 3
    });
    assert.equal(conv1.alreadyExisted, false);
    assert.equal(conv1.asset.ownerType, 'NRI Investor');
    assert.equal(conv1.deal.possessionStatus, 'Converted to Managed Asset');

    const conv2 = await convertBrokerDealToManagedAsset({
      tenantId,
      dealId: cpDeal._id.toString()
    });
    assert.equal(conv2.alreadyExisted, true, 'Repeat Deal-to-Asset conversion must be idempotent');
    assert.equal(conv2.asset._id.toString(), conv1.asset._id.toString());

    const rentRes = await upsertAssetRentLedgerEntry({
      tenantId,
      assetId: conv1.asset._id.toString(),
      monthKey: '2026-11',
      rentDue: 100000,
      maintenanceDue: 10000,
      collectedAmount: 100000,
      status: 'Collected'
    });
    assert.equal(rentRes.entry.managementFeeDeducted, 8000);
    assert.equal(rentRes.entry.netOwnerPayout, 92000);

    const ticketCreate = await addOrUpdateAssetMaintenanceTicket({
      tenantId,
      assetId: conv1.asset._id.toString(),
      title: 'AC drainage flush before tenant move-in',
      category: 'AC & Appliances',
      vendorName: 'CoolAir Services',
      estimatedCost: 3500
    });
    assert.equal(ticketCreate.ticket.status, 'Awaiting Owner Approval');

    const ticketApprove = await addOrUpdateAssetMaintenanceTicket({
      tenantId,
      assetId: conv1.asset._id.toString(),
      ticketId: ticketCreate.ticket.ticketId,
      ownerApproved: true,
      status: 'In Progress'
    });
    assert.equal(ticketApprove.ticket.ownerApproved, true);
    assert.equal(ticketApprove.ticket.status, 'In Progress');

    console.log('All standalone Channel Partner OS Mandate & Post-Development assertions passed cleanly!');
  } finally {
    await Promise.all([
      RealEstateMandate.deleteMany({ tenantId }),
      RealEstateSubBroker.deleteMany({ tenantId }),
      RealEstateManagedAsset.deleteMany({ tenantId }),
      RealEstateCommission.deleteMany({ tenantId }),
      RealEstateDemand.deleteMany({ tenantId }),
      RealEstateSnag.deleteMany({ tenantId }),
      RealEstateDeal.deleteMany({ tenantId }),
      RealEstateLead.deleteMany({ tenantId }),
      RealEstateUnit.deleteMany({ tenantId }),
      RealEstateProject.deleteMany({ tenantId }),
      RealEstateDirectory.deleteMany({ tenantId }),
      Tenant.deleteOne({ _id: tenant._id })
    ]);
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('Channel Partner Workspace QA failed:', err);
  process.exit(1);
});
