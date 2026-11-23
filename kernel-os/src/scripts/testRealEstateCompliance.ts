import express from 'express';
import http from 'http';
import axios from 'axios';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import realEstateRouter from '../core/real_estate/realEstateRouter';
import Tenant from '../core/tenant/Tenant';
import { signAccessToken } from '../core/auth/authService';

async function runComplianceTests() {
  console.log('=== STARTING INDIA REAL ESTATE COMPLIANCE & TAX ENGINE TESTS ===\n');
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, msg: string) => {
    if (condition) {
      console.log(`  [PASS]: ${msg}`);
      passed++;
    } else {
      console.error(`  [FAIL]: ${msg}`);
      failed++;
    }
  };

  let mongod: MongoMemoryServer | null = null;
  let server: http.Server | null = null;

  try {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());

    const tenantA = await Tenant.create({
      name: 'Skyline Realty Mumbai',
      slug: 'skyline-india-a',
      vertical: 'real_estate',
      planTier: 'enterprise',
      billingStatus: 'active'
    });

    const tenantB = await Tenant.create({
      name: 'Southcrest Bengaluru',
      slug: 'southcrest-india-b',
      vertical: 'real_estate',
      planTier: 'enterprise',
      billingStatus: 'active'
    });

    const app = express();
    app.use(express.json());
    app.use('/api/real-estate', realEstateRouter);

    const tokenA = signAccessToken({
      userId: 'user_a_1',
      role: 'TENANT_ADMIN',
      tenantId: tenantA._id.toString(),
      email: 'admin@skylineindia.in'
    });

    const tokenB = signAccessToken({
      userId: 'user_b_1',
      role: 'TENANT_ADMIN',
      tenantId: tenantB._id.toString(),
      email: 'admin@southcrest.in'
    });

    const port = 5934;
    server = app.listen(port);

    const clientA = axios.create({
      baseURL: `http://localhost:${port}/api/real-estate`,
      headers: { Authorization: `Bearer ${tokenA}`, 'x-tenant-id': tenantA._id.toString() },
      validateStatus: () => true
    });

    const clientB = axios.create({
      baseURL: `http://localhost:${port}/api/real-estate`,
      headers: { Authorization: `Bearer ${tokenB}`, 'x-tenant-id': tenantB._id.toString() },
      validateStatus: () => true
    });

    // 1. Auto-seeded India RealEstateSettings & tenant isolation
    const getSetA = await clientA.get('/settings');
    assert(getSetA.status === 200, 'GET /settings returns 200 OK');
    assert(getSetA.data.settings.taxProfile.activeStatePreset === 'MH', 'Default India state preset is MH');
    assert(getSetA.data.settings.complianceRules.tokenValidityDays === 30, 'Default token validity is 30 days');
    assert(getSetA.data.settings.complianceRules.preBbaBookingCapPct === 10, 'Default Pre-BBA cap is 10%');
    assert(Boolean(getSetA.data.statePresets?.KA && !getSetA.data.statePresets?.AE), 'Only Indian state presets exposed');

    // Switch Tenant A to Karnataka (5% Stamp Duty, uncapped 1% Registration)
    const putSetA = await clientA.put('/settings', {
      taxProfile: { activeStatePreset: 'KA' },
      applyPresetDefaults: true,
      complianceRules: { enforcementMode: 'warn', tokenValidityDays: 30, preBbaBookingCapPct: 10 }
    });
    assert(putSetA.status === 200, 'PUT /settings updates Tenant A preset to KA');
    assert(putSetA.data.settings.taxProfile.stampDutyPct === 5, 'KA stamp duty updated to 5%');
    assert(putSetA.data.settings.taxProfile.registrationCap === 0, 'KA registration cap updated to uncapped (0)');

    // Confirm Tenant B remained isolated on MH
    const getSetB = await clientB.get('/settings');
    assert(getSetB.data.settings.taxProfile.activeStatePreset === 'MH', 'Tenant B settings stay isolated on MH');

    // 2. Cost Sheet Engine: India INR, Registration Cap vs Uncapped, Circle Rate floor & OC 0% GST
    // Case A (MH via Tenant B on Agreement Value ₹1,00,00,000, Circle Rate higher at ₹1,20,00,000)
    const csMh = await clientB.post('/calculate-cost-sheet', {
      carpetAreaSqFt: 1000,
      baseRatePerSqFt: 10000,
      floor: 1,
      floorRisePerSqFt: 0,
      plcCharge: 0,
      carParkingCost: 0,
      parkingType: 'Podium',
      parkingSlotsCount: 2,
      circleRatePerSqFt: 12000,
      isOcReceived: false
    });
    assert(csMh.status === 200, 'POST /calculate-cost-sheet (MH) returns 200 OK');
    assert(csMh.data.costSheet.currency === 'INR', 'Cost sheet strictly uses INR currency');
    assert(csMh.data.costSheet.circleRateFloor === 12000000, 'Circle Rate floor computed as ₹1.20 Cr');
    assert(csMh.data.costSheet.circleRateDelta === 2000000, 'Circle Rate delta computed as ₹20L');
    const mhStampDuty = csMh.data.costSheet.statutoryCharges.find((c: any) => c.label.includes('Stamp Duty'));
    const mhReg = csMh.data.costSheet.statutoryCharges.find((c: any) => c.label.includes('Registration'));
    const mhGst = csMh.data.costSheet.statutoryCharges.find((c: any) => c.label.includes('GST'));
    assert(mhStampDuty?.amount === 720000, 'Stamp Duty computed on Circle Rate floor (6% of 1.2 Cr = ₹7.2L)');
    assert(mhReg?.amount === 30000, 'MH Registration capped at ₹30,000');
    assert(mhGst?.amount === 500000, 'Under-construction GST computed on Agreement Value (5% of 1 Cr = ₹5L)');

    // Case B (KA via Tenant A + OC Received -> 0% GST & uncapped 1% registration)
    const csKaOc = await clientA.post('/calculate-cost-sheet', {
      carpetAreaSqFt: 1000,
      baseRatePerSqFt: 10000,
      floor: 1,
      isOcReceived: true,
      circleRatePerSqFt: 0
    });
    assert(csKaOc.data.costSheet.isOcGstExempt === true, 'OC Received marks cost sheet GST exempt');
    const kaGst = csKaOc.data.costSheet.statutoryCharges.find((c: any) => c.label.includes('GST'));
    const kaReg = csKaOc.data.costSheet.statutoryCharges.find((c: any) => c.label.includes('Registration'));
    assert(kaGst?.amount === 0, 'OC Received GST is ₹0 (0%)');
    assert(kaReg?.amount === 100000, 'KA uncapped 1% Registration on ₹1 Cr is ₹1,00,000');

    // 3. Project Statutory Approvals (FSI, 30/70 Land Parcel Split, CC/OC -> auto Ready to Move)
    const projRes = await clientA.post('/projects', {
      name: 'Indiranagar Crest',
      projectCode: 'IND-BLR-99',
      developerName: 'South Builders',
      country: 'IN',
      city: 'Bengaluru',
      location: 'Indiranagar',
      reraNumber: 'PRM/KA/RERA/1251/446/PR/2026',
      projectType: 'Residential',
      launchDate: new Date().toISOString(),
      completionDate: new Date(Date.now() + 365 * 86400000).toISOString(),
      status: 'Under Construction',
      totalUnits: 80,
      availableUnits: 45,
      grossDevelopmentValue: 2000000000,
      estimatedConstructionCost: 1100000000,
      projectedProfitMargin: 32
    });
    assert(projRes.status === 201, 'Created India project cleanly');
    const projectId = projRes.data.project._id;

    const statRes = await clientA.patch(`/projects/${projectId}/statutory-approvals`, {
      permissibleFsi: 3.25,
      buildableLandPct: 30,
      openSpacePct: 70,
      statutoryApprovals: {
        reraVerified: true,
        layoutApprovalNo: 'BBMP/SAN/2026/112',
        commencementCertNo: 'BBMP/CC/2026/88',
        ccVerified: true,
        occupancyCertNo: 'BBMP/OC/2026/401',
        ocVerified: true
      }
    });
    assert(statRes.status === 200, 'PATCH /projects/:id/statutory-approvals succeeds');
    assert(statRes.data.project.permissibleFsi === 3.25, 'Permissible FSI persisted');
    assert(statRes.data.project.openSpacePct === 70, '70% open space split persisted');
    assert(statRes.data.project.status === 'Ready to Move', 'OC verification flips project status to Ready to Move');

    // 4. Property Legal Verification Vault (Resale / Plot docs)
    const propRes = await clientB.post('/properties', {
      title: '3BHK Worli Resale',
      propertyCode: 'WRL-RES-09',
      country: 'IN',
      city: 'Mumbai',
      community: 'Worli',
      address: 'Sea View CHS',
      propertyType: 'Duplex',
      listingType: 'Sale',
      builtUpAreaSqFt: 1650,
      carpetAreaSqFt: 1320,
      price: 52500000,
      currency: 'INR',
      parkingType: 'Tower Parking',
      parkingSlotsCount: 2,
      circleRatePerSqFt: 35000
    });
    assert(propRes.status === 201, 'Created Duplex resale property with Tower Parking & Circle Rate');
    const propId = propRes.data.property._id;
    assert(propRes.data.property.parkingType === 'Tower Parking', 'Parking type Tower Parking saved via allowlist');

    const docsRes = await clientB.patch(`/properties/${propId}/legal-docs`, {
      legalDocuments: [
        { docKey: 'chain_of_title', label: '30-Year Chain of Title', status: 'Verified', required: true },
        { docKey: 'sale_deed', label: 'Registered Sale Deed', status: 'Verified', referenceNo: 'MUM-SR-4412', required: true },
        { docKey: 'ec_loan_noc', label: 'Encumbrance Certificate (EC)', status: 'Verified', required: true },
        { docKey: 'revenue_extract', label: 'Khatauni / 7/12 Extract', status: 'Verified', required: false }
      ],
      isOcReceived: true
    });
    assert(docsRes.status === 200, 'PATCH /properties/:id/legal-docs succeeds');
    assert(docsRes.data.property.legalDocuments.length === 4, '4 Indian legal due-diligence records saved');

    // 5. Token Expiry (+30d) & Pre-BBA 10% RERA Cap (Warn vs Strict Block)
    const dealWarn = await clientB.post('/deals', {
      dealNumber: 'DL-2026-9901',
      clientName: 'Ananya Verma',
      clientPhone: '+919820112233',
      agentName: 'Rohan Deshmukh',
      propertyOrUnitTitle: '3BHK Worli Resale',
      dealCategory: 'Resale',
      dealValue: 10000000,
      totalPaid: 1500000, // 15% without executed BBA!
      tokenAmount: 200000,
      stage: 'Token Received',
      bbaStatus: 'Draft',
      expectedCloseDate: new Date(Date.now() + 45 * 86400000).toISOString(),
      legalChecklist: [
        { docKey: 'sale_deed', label: 'Registered Sale Deed', status: 'Pending', required: true }
      ]
    });
    assert(dealWarn.status === 201, 'Warn mode allows saving Deal with warning');
    assert(Boolean(dealWarn.data.deal.tokenExpiresAt), 'Auto-assigned 30-day tokenExpiresAt');
    assert(dealWarn.data.complianceWarnings.length >= 1, 'Warn mode returned Pre-BBA 10% RERA warning');
    const dealId = dealWarn.data.deal._id;

    // Enable Strict Block for Tenant B
    await clientB.put('/settings', {
      complianceRules: { enforcementMode: 'strict', tokenValidityDays: 30, preBbaBookingCapPct: 10 }
    });

    const strictFail = await clientB.put(`/deals/${dealId}`, {
      stage: 'Agreement Executed',
      totalPaid: 2000000,
      bbaStatus: 'Draft'
    });
    assert(strictFail.status === 422, 'Strict mode returns 422 COMPLIANCE_BLOCKED when >10% Pre-BBA / unverified docs');
    assert(strictFail.data.code === 'COMPLIANCE_BLOCKED', 'Returns COMPLIANCE_BLOCKED error code');

    const demandBlocked = await clientB.post('/demands', {
      dealId,
      dealNumber: 'DL-2026-9901',
      projectName: 'Skyline Elysium Towers',
      unitNumber: 'W-1204',
      buyerName: 'Ananya Verma',
      buyerPhone: '+919820112233',
      milestoneName: 'Plinth Call',
      baseAmount: 1500000
    });
    assert(demandBlocked.status === 422, 'POST /demands blocks >10% Pre-BBA demand under strict mode');

    // Verify docs & execute BBA -> unblocks cleanly
    await clientB.patch(`/deals/${dealId}/compliance`, {
      legalChecklist: [{ docKey: 'sale_deed', label: 'Registered Sale Deed', status: 'Verified', required: true }]
    });
    const strictPass = await clientB.put(`/deals/${dealId}`, {
      stage: 'Agreement Executed',
      bbaStatus: 'Executed',
      totalPaid: 2000000
    });
    assert(strictPass.status === 200, 'Strict mode allows advancing deal once docs verified and BBA executed');

    console.log(`\n=== COMPLIANCE TEST SUITE COMPLETED: ${passed} PASSED, ${failed} FAILED ===`);
    if (failed > 0) process.exitCode = 1;
  } catch (err: any) {
    console.error('Fatal Test Error:', err);
    process.exitCode = 1;
  } finally {
    if (server) server.close();
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  }
}

runComplianceTests();
