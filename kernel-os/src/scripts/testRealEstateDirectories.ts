import express from 'express';
import http from 'http';
import axios from 'axios';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import realEstateRouter from '../core/real_estate/realEstateRouter';
import Tenant from '../core/tenant/Tenant';
import { signAccessToken } from '../core/auth/authService';

async function runDirectoryTests() {
  console.log('=== STARTING REAL ESTATE DESKTOP DIRECTORIES & PUBLIC SHARING TESTS ===\n');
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
      name: 'Horizon Developers Pune',
      slug: 'horizon-dev-pune',
      vertical: 'real_estate',
      planTier: 'enterprise',
      billingStatus: 'active'
    });

    const tenantB = await Tenant.create({
      name: 'Greenfield Agro Mumbai',
      slug: 'greenfield-agro-mum',
      vertical: 'real_estate',
      planTier: 'enterprise',
      billingStatus: 'active'
    });

    const app = express();
    app.use(express.json());
    app.use('/api/real-estate', realEstateRouter);

    const tokenA = signAccessToken({
      userId: 'user_dir_a',
      role: 'TENANT_ADMIN',
      tenantId: tenantA._id.toString(),
      email: 'ops@horizondev.in'
    });

    const tokenB = signAccessToken({
      userId: 'user_dir_b',
      role: 'TENANT_ADMIN',
      tenantId: tenantB._id.toString(),
      email: 'ops@greenfield.in'
    });

    const port = 5935;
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

    const publicClient = axios.create({
      baseURL: `http://localhost:${port}/api/real-estate`,
      validateStatus: () => true
    });

    // 1. Default auto-sync creates project roots & tower folders without losing user moves
    const initDirsRes = await clientA.get('/directories?scope=developer');
    assert(initDirsRes.status === 200, 'GET /directories?scope=developer returns 200 OK');
    assert(
      Array.isArray(initDirsRes.data.directories) && initDirsRes.data.directories.length > 0,
      'Auto-synced developer project_root & tower folders from seeded portfolio'
    );
    assert(
      initDirsRes.data.units.every((u: any) => Boolean(u.folderId)),
      'Seeded developer units automatically linked to tower/project folders'
    );

    // 2. Three Project Types: Residential, Corporate, Agricultural
    const corpRes = await clientA.post('/projects', {
      name: 'Horizon Business Square',
      projectCode: 'HBS-CORP-01',
      developerName: 'Horizon Developers',
      country: 'IN',
      city: 'Pune',
      location: 'Kharadi IT Corridor',
      reraNumber: 'P52100081102',
      projectType: 'Corporate',
      status: 'Under Construction',
      totalUnits: 40,
      availableUnits: 32,
      grossDevelopmentValue: 4500000000,
      estimatedConstructionCost: 2600000000,
      projectedProfitMargin: 42,
      corporateMeta: {
        grade: 'Grade A',
        avgCamPerSqFt: 18,
        leaseYieldPct: 8.2,
        lockInMonths: 36
      },
      phases: [
        { phaseName: 'Phase 1', towerName: 'North Wing Corporate', totalFloors: 14, unitsCount: 40, completionTarget: 'Dec 2027' }
      ]
    });
    assert(corpRes.status === 201 && corpRes.data.project?.projectType === 'Corporate', 'Created Corporate project with corporateMeta');

    const agroRes = await clientA.post('/projects', {
      name: 'Sahyadri Organic Valley',
      projectCode: 'SOV-AGRO-01',
      developerName: 'Horizon Land Holdings',
      country: 'IN',
      city: 'Karjat',
      location: 'Neral Foothills',
      reraNumber: 'NA-AGRO-2026',
      projectType: 'Agricultural',
      status: 'Ready to Move',
      totalUnits: 12,
      availableUnits: 10,
      totalLandAreaAcres: 48,
      grossDevelopmentValue: 240000000,
      estimatedConstructionCost: 45000000,
      projectedProfitMargin: 81,
      agriculturalMeta: {
        totalAcres: 48,
        surveyOrGatNo: 'Gat 42 / A',
        naStatus: 'Agricultural',
        waterSource: 'Perennial Borewell + Canal',
        roadAccess: '12m Tar Road'
      },
      phases: [
        { phaseName: 'Zone A', towerName: 'Riverfront Parcels', totalFloors: 1, unitsCount: 12, completionTarget: 'Ready' }
      ]
    });
    assert(agroRes.status === 201 && agroRes.data.project?.projectType === 'Agricultural', 'Created Agricultural project with agriculturalMeta');

    const postProjDirs = await clientA.get('/directories?scope=developer');
    const corpRoot = postProjDirs.data.directories.find(
      (d: any) => d.projectCode === 'HBS-CORP-01' && d.kind === 'project_root'
    );
    const agroRoot = postProjDirs.data.directories.find(
      (d: any) => d.projectCode === 'SOV-AGRO-01' && d.kind === 'project_root'
    );
    assert(Boolean(corpRoot && corpRoot.category === 'Corporate'), 'Corporate project auto-synced Corporate root folder');
    assert(Boolean(agroRoot && agroRoot.category === 'Agricultural'), 'Agricultural project auto-synced Agricultural root folder');

    // 3. Nested Custom Folder & Cycle Prevention
    const subFolderRes = await clientA.post('/directories', {
      scope: 'developer',
      name: 'Executive Bare-Shell Suites',
      category: 'Corporate',
      kind: 'folder',
      parentId: corpRoot._id
    });
    assert(subFolderRes.status === 201, 'Created nested subfolder inside Corporate project');
    const nestedSub = subFolderRes.data.directory;

    const deeperSubRes = await clientA.post('/directories', {
      scope: 'developer',
      name: 'Floor 10 Corner Wing',
      category: 'Corporate',
      kind: 'folder',
      parentId: nestedSub._id
    });
    assert(deeperSubRes.status === 201, 'Created 3rd-level subfolder inside subfolder');
    const deeperSub = deeperSubRes.data.directory;

    const cycleRes = await clientA.patch('/directories/move', {
      folderIds: [nestedSub._id],
      targetFolderId: deeperSub._id
    });
    assert(cycleRes.status === 400, 'Moving a parent folder into its own descendant is rejected with 400');

    // Create Corporate & Sold/Available units inside deeperSub
    const u1Res = await clientA.post('/inventory', {
      projectId: 'HBS-CORP-01',
      projectName: 'Horizon Business Square',
      projectSlug: corpRes.data.project.slug,
      folderId: deeperSub._id,
      unitNumber: 'C-1001',
      tower: 'North Wing Corporate',
      floor: 10,
      unitType: 'Bare-Shell Office',
      carpetAreaSqFt: 2500,
      superBuiltUpSqFt: 3250,
      baseRatePerSqFt: 16000,
      floorRisePerSqFt: 0,
      plcCharge: 0,
      carParkingCost: 800000,
      camPerSqFt: 18,
      monthlyLeaseRent: 280000,
      totalAgreementValue: 40800000,
      currency: 'INR',
      status: 'Available'
    });
    const uSoldRes = await clientA.post('/inventory', {
      projectId: 'HBS-CORP-01',
      projectName: 'Horizon Business Square',
      projectSlug: corpRes.data.project.slug,
      folderId: deeperSub._id,
      unitNumber: 'C-1002',
      tower: 'North Wing Corporate',
      floor: 10,
      unitType: 'Showroom',
      carpetAreaSqFt: 1800,
      superBuiltUpSqFt: 2200,
      baseRatePerSqFt: 22000,
      floorRisePerSqFt: 0,
      plcCharge: 0,
      carParkingCost: 0,
      totalAgreementValue: 39600000,
      currency: 'INR',
      status: 'Sold'
    });
    const uHiddenRes = await clientA.post('/inventory', {
      projectId: 'HBS-CORP-01',
      projectName: 'Horizon Business Square',
      projectSlug: corpRes.data.project.slug,
      folderId: deeperSub._id,
      unitNumber: 'C-1003',
      tower: 'North Wing Corporate',
      floor: 10,
      unitType: 'Warm-Shell Office',
      carpetAreaSqFt: 2100,
      superBuiltUpSqFt: 2700,
      baseRatePerSqFt: 18000,
      floorRisePerSqFt: 0,
      plcCharge: 0,
      carParkingCost: 0,
      totalAgreementValue: 37800000,
      currency: 'INR',
      status: 'Available',
      isPublicHidden: true
    });
    assert(u1Res.status === 201 && uSoldRes.status === 201 && uHiddenRes.status === 201, 'Created Available, Sold, and Hidden corporate units inside nested folder');

    // Verify re-sync preserves manually assigned deeperSub._id on u1
    await clientA.get('/directories?scope=developer');
    const refetchInv = await clientA.get('/inventory');
    const persistedU1 = refetchInv.data.units.find((x: any) => x._id === u1Res.data.unit._id);
    assert(persistedU1?.folderId === deeperSub._id, 'Re-syncing directories preserves unit folder assignment');

    // 4. Bulk Hide & Public Directory Filtering
    const publicCorpInitial = await publicClient.get(`/public/folders/${corpRoot.sharePolicy.shareSlug}`);
    assert(publicCorpInitial.status === 200, 'Public GET /public/folders/:slug returns 200 OK without auth');
    assert(
      publicCorpInitial.data.items.some((it: any) => it.data.unitNumber === 'C-1001'),
      'Public directory includes descendant folder units automatically'
    );
    assert(
      !publicCorpInitial.data.items.some((it: any) => it.data.unitNumber === 'C-1002'),
      'Default share policy hideSoldUnits=true excludes Sold unit C-1002'
    );
    assert(
      !publicCorpInitial.data.items.some((it: any) => it.data.unitNumber === 'C-1003'),
      'Individually hidden unit C-1003 (isPublicHidden=true) is excluded from public share'
    );

    // Toggle hide via bulk visibility API on nestedSub & confirm public sub-browse blocks it
    const hideNestedRes = await clientA.patch('/directories/visibility', {
      folderIds: [nestedSub._id],
      isPublicHidden: true
    });
    assert(hideNestedRes.status === 200, 'PATCH /directories/visibility hides nested subfolder');
    const subBlocked = await publicClient.get(`/public/folders/${corpRoot.sharePolicy.shareSlug}?sub=${nestedSub._id}`);
    assert(subBlocked.status === 404, 'Browsing a hidden subfolder returns 404');

    const unitDirectHidden = await publicClient.get(`/public/units/${uHiddenRes.data.unit._id}`);
    assert(unitDirectHidden.status === 404, 'Direct public GET on hidden unit returns 404');

    // Restore nestedSub visibility & check price/costSheet masking on sharePolicy
    await clientA.patch('/directories/visibility', { folderIds: [nestedSub._id], isPublicHidden: false });
    const policyPatchRes = await clientA.patch(`/directories/${corpRoot._id}`, {
      sharePolicy: {
        hideExactPrice: true,
        hideCostSheet: true,
        hideLegalDocs: true,
        hideContactOwner: true
      }
    });
    assert(policyPatchRes.status === 200, 'PATCH /directories/:id updates sharePolicy redaction flags');

    const maskedPublicDir = await publicClient.get(`/public/folders/${corpRoot.sharePolicy.shareSlug}`);
    const maskedU1 = maskedPublicDir.data.items.find((it: any) => it.data.unitNumber === 'C-1001')?.data;
    assert(
      maskedU1 && maskedU1.totalAgreementValue === 0 && maskedU1.priceMasked === true,
      'hideExactPrice zeroes public agreement price & flags priceMasked=true'
    );
    assert(
      maskedU1 && maskedU1.carParkingCost === undefined && maskedU1.camPerSqFt === undefined,
      'hideCostSheet strips parking, circle rate & CAM breakdown'
    );
    assert(
      maskedPublicDir.data.project?.reraNumber === 'Verified Upon Inquiry' &&
        !maskedPublicDir.data.project?.statutoryApprovals,
      'hideLegalDocs masks project RERA & statutoryApprovals'
    );

    // Direct unit lookup via ?dir= applies same directory redaction policy and provides backDirectory
    const maskedSingleUnit = await publicClient.get(
      `/public/units/${u1Res.data.unit._id}?dir=${encodeURIComponent(corpRoot.sharePolicy.shareSlug)}`
    );
    assert(
      maskedSingleUnit.status === 200 &&
        maskedSingleUnit.data.unit.priceMasked === true &&
        maskedSingleUnit.data.backDirectory?.shareSlug === corpRoot.sharePolicy.shareSlug,
      'Public unit detail with ?dir= redacts pricing & returns backDirectory breadcrumb'
    );

    // 5. Public Folder Lead Inquiry
    const folderInqRes = await publicClient.post(`/public/folders/${corpRoot.sharePolicy.shareSlug}/inquire`, {
      name: 'Rohan Kulkarni',
      phone: '+91 98111 22334',
      preferredDate: '2026-12-01',
      message: 'Interested in North Wing bare-shell offices'
    });
    assert(folderInqRes.status === 200 && Boolean(folderInqRes.data.leadId), 'POST /public/folders/:slug/inquire creates Lead');

    // 5b. Moving Unit onto Collection Shortlist links without overwriting home folderId
    const devColRes = await clientA.post('/directories', {
      scope: 'developer',
      name: 'Shortlisted Executive Suites',
      kind: 'collection',
      category: 'Corporate'
    });
    assert(devColRes.status === 201, 'Created empty Developer collection shortlist');
    const colId = devColRes.data.directory._id;

    const moveFolderIntoCol = await clientA.patch('/directories/move', {
      folderIds: [nestedSub._id],
      targetFolderId: colId
    });
    assert(moveFolderIntoCol.status === 400, 'Moving a folder into a collection returns 400');

    const moveUnitToCol = await clientA.patch('/directories/move', {
      unitIds: [u1Res.data.unit._id],
      targetFolderId: colId
    });
    assert(
      moveUnitToCol.status === 200 && moveUnitToCol.data.linkedToCollection === true,
      'PATCH /directories/move links unit into collection shortlist'
    );
    const invAfterColMove = await clientA.get('/inventory');
    const u1AfterColMove = invAfterColMove.data.units.find((x: any) => x._id === u1Res.data.unit._id);
    const dirsAfterColMove = await clientA.get('/directories?scope=developer');
    const colUpdated = dirsAfterColMove.data.directories.find((d: any) => d._id === colId);
    assert(
      u1AfterColMove?.folderId === deeperSub._id &&
        Array.isArray(colUpdated?.linkedUnitIds) &&
        colUpdated.linkedUnitIds.includes(u1Res.data.unit._id),
      'Moving unit onto collection adds linkedUnitIds while preserving home folderId'
    );

    // 6. Broker OS Folder + Multi-Select Shortlist Collection Share
    const agroPropRes = await clientB.post('/properties', {
      title: 'Karjat Riverfront Mango Estate',
      propertyCode: 'PROP-AGRO-101',
      country: 'IN',
      city: 'Karjat',
      community: 'Neral Belt',
      address: 'Gat 88, Karjat-Murbad Highway',
      propertyType: 'Orchard / Estate',
      category: 'Agricultural',
      listingType: 'Sale',
      bedrooms: 2,
      bathrooms: 2,
      builtUpAreaSqFt: 108900,
      areaUnit: 'Acres',
      landAreaValue: 2.5,
      surveyNumber: 'Gat 88/2',
      naStatus: 'Agricultural',
      price: 28500000,
      currency: 'INR',
      status: 'Active',
      ownerDetails: { name: 'Desai Family', phone: '+91 99999 00000', flatNumber: 'Estate Bungalow' },
      legalDocuments: [{ docKey: 'satbara_7_12', label: '7/12 Satbara Extract', status: 'Verified', required: true }]
    });
    assert(agroPropRes.status === 201, 'Broker client B created Agricultural Orchard property');

    const brokerColRes = await clientB.post('/directories', {
      scope: 'broker',
      name: 'Kulkarni Weekend Farm Shortlist',
      kind: 'collection',
      category: 'Agricultural',
      linkedPropertyIds: [agroPropRes.data.property._id],
      sharePolicy: {
        hideContactOwner: true,
        hideLegalDocs: true
      }
    });
    assert(brokerColRes.status === 201, 'Created Broker shortlist collection with hideContactOwner & hideLegalDocs');
    const colSlug = brokerColRes.data.directory.sharePolicy.shareSlug;

    const pubBrokerCol = await publicClient.get(`/public/folders/${colSlug}`);
    assert(
      pubBrokerCol.status === 200 && pubBrokerCol.data.items.length === 1,
      'Public Broker collection showcase loads shared Agricultural shortlist'
    );
    const colProp = pubBrokerCol.data.items[0].data;
    assert(
      !colProp.ownerDetails && !colProp.legalDocuments && colProp.areaUnit === 'Acres',
      'Broker shared collection strips ownerDetails & legalDocuments when hidden while preserving Acres metadata'
    );

    // 7. Tenant B Settings Defaults Isolation & Link Revocation
    const putSettingsB = await clientB.put('/settings', {
      publicShareDefaults: {
        hideSoldUnits: true,
        hideHeldUnits: true,
        hideExactPrice: true,
        hideCostSheet: true,
        hideLegalDocs: false,
        hideContactOwner: true,
        defaultExpiryDays: 14
      }
    });
    assert(putSettingsB.status === 200 && putSettingsB.data.settings?.publicShareDefaults?.hideExactPrice === true, 'Tenant B saved publicShareDefaults');
    const settingsARes = await clientA.get('/settings');
    assert(settingsARes.data.settings?.publicShareDefaults?.hideExactPrice === false, 'Tenant A publicShareDefaults remains isolated');

    const revokeRes = await clientB.patch(`/directories/${brokerColRes.data.directory._id}`, {
      sharePolicy: { revoke: true }
    });
    assert(revokeRes.status === 200, 'Revoked Broker shared collection link');
    const revokedGet = await publicClient.get(`/public/folders/${colSlug}`);
    assert(revokedGet.status === 410, 'Revoked shared directory returns 410 Gone publicly');

    // 8. Project Edit Syncs Root Directory & Shortlist Unlink Preserves Underlying Unit
    const renameProjRes = await clientA.put(`/projects/${corpRes.data.project._id}`, {
      name: 'Horizon Business Square Phase 2',
      isPublicHidden: true
    });
    assert(renameProjRes.status === 200, 'Renamed Corporate project via PUT /projects/:id');
    const syncedDirsAfterRename = await clientA.get('/directories?scope=developer');
    const syncedCorpRoot = syncedDirsAfterRename.data.directories.find(
      (d: any) => d._id === corpRoot._id
    );
    assert(
      syncedCorpRoot?.name === 'Horizon Business Square Phase 2' && syncedCorpRoot?.isPublicHidden === true,
      'Project rename & visibility change syncs immediately onto project_root directory'
    );
    await clientA.put(`/projects/${corpRes.data.project._id}`, {
      name: 'Horizon Business Square',
      isPublicHidden: false
    });

    const devShortlistRes = await clientA.post('/directories', {
      scope: 'developer',
      name: 'VIP Office Shortlist',
      kind: 'collection',
      category: 'Corporate',
      linkedUnitIds: [u1Res.data.unit._id]
    });
    assert(devShortlistRes.status === 201, 'Created Developer VIP shortlist collection');
    const unlinkRes = await clientA.patch(`/directories/${devShortlistRes.data.directory._id}`, {
      linkedUnitIds: []
    });
    assert(
      unlinkRes.status === 200 && unlinkRes.data.directory.linkedUnitIds.length === 0,
      'Removed unit from shortlist collection without deleting unit'
    );
    const invCheckRes = await clientA.get('/inventory');
    assert(
      invCheckRes.data.units.some((u: any) => u._id === u1Res.data.unit._id),
      'Underlying unit remains intact in inventory after shortlist removal'
    );

    // 9. Public Folder Inquiry Creates Site Visit, Project-Scoped Unit Lookup & Collection-Scoped Similar Units
    const visitCheckAfterFolderInq = await clientA.get('/site-visits');
    assert(
      visitCheckAfterFolderInq.status === 200 &&
        Array.isArray(visitCheckAfterFolderInq.data.visits) &&
        visitCheckAfterFolderInq.data.visits.some((v: any) =>
          String(v.clientPhone || '').replace(/\D/g, '').includes('9811122334')
        ),
      'Public folder inquiry creates a RealEstateSiteVisit entry alongside the Lead'
    );

    // Create a second project with an identical unitNumber C-1001 to verify ?project= scoping
    const secondProjRes = await clientA.post('/projects', {
      name: 'Apex Tech Plaza',
      projectCode: 'ATP-CORP-02',
      developerName: 'Apex Landmarks',
      country: 'IN',
      projectType: 'Corporate',
      city: 'Pune',
      location: 'Baner',
      reraNumber: 'P52100099102',
      status: 'Under Construction',
      totalUnits: 20,
      availableUnits: 18,
      grossDevelopmentValue: 1800000000,
      estimatedConstructionCost: 1000000000,
      projectedProfitMargin: 44
    });
    const secondUnitRes = await clientA.post('/inventory', {
      projectId: 'ATP-CORP-02',
      projectName: 'Apex Tech Plaza',
      projectSlug: secondProjRes.data.project.slug,
      unitNumber: 'C-1001',
      tower: 'East Block',
      floor: 4,
      unitType: 'Office Suite',
      carpetAreaSqFt: 1600,
      superBuiltUpSqFt: 2050,
      baseRatePerSqFt: 14000,
      floorRisePerSqFt: 0,
      plcCharge: 0,
      carParkingCost: 0,
      totalAgreementValue: 22400000,
      currency: 'INR',
      status: 'Available'
    });
    assert(secondUnitRes.status === 201, 'Created duplicate unitNumber C-1001 in second project');
    const scopedUnitGet = await publicClient.get(
      `/public/units/C-1001?project=${encodeURIComponent(secondProjRes.data.project.slug)}`
    );
    assert(
      scopedUnitGet.status === 200 && scopedUnitGet.data.unit?.projectId === 'ATP-CORP-02',
      'Project-scoped public unit lookup resolves the exact project unit even with duplicate unitNumber'
    );

    // Re-link only u1 into devShortlistRes and verify similarUnits stays scoped strictly inside the collection
    await clientA.patch(`/directories/${devShortlistRes.data.directory._id}`, {
      linkedUnitIds: [u1Res.data.unit._id]
    });
    const scopedSimilarGet = await publicClient.get(
      `/public/units/${u1Res.data.unit._id}?dir=${encodeURIComponent(devShortlistRes.data.directory.sharePolicy.shareSlug)}`
    );
    assert(
      scopedSimilarGet.status === 200 &&
        Array.isArray(scopedSimilarGet.data.similarUnits) &&
        scopedSimilarGet.data.similarUnits.length === 0,
      'Public unit detail under a shortlist collection scopes similarUnits strictly to that collection'
    );

    // 10. Media Upload, Path Traversal Defense, Project Landmarks Persistence & Public TaxContext Redaction
    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    );
    const uploadForm = new FormData();
    uploadForm.append('file', new Blob([png1x1], { type: 'image/png' }), 'elevation-hero.png');
    const uploadFetch = await fetch(`http://127.0.0.1:${port}/api/real-estate/media/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'x-tenant-id': tenantA._id.toString()
      },
      body: uploadForm
    });
    const uploadJson = (await uploadFetch.json()) as { success?: boolean; url?: string };
    assert(
      uploadFetch.status === 201 && Boolean(uploadJson.url),
      'POST /media/upload accepts image multipart upload and returns public asset URL'
    );

    const mediaPathRel = String(uploadJson.url || '').replace('/api/real-estate', '');
    const publicMediaGet = await publicClient.get(mediaPathRel);
    assert(publicMediaGet.status === 200, 'Public GET /public/media/:filename serves uploaded image without auth');

    const traversalGet = await publicClient.get('/public/media/..%2F..%2Fpackage.json');
    assert(
      traversalGet.status === 400 || traversalGet.status === 404,
      'Path traversal attempt on /public/media is blocked'
    );

    const richProjRes = await clientA.put(`/projects/${corpRes.data.project._id}`, {
      locationCoordinates: { lat: 18.5515, lng: 73.9482 },
      proximityMatrix: [
        { category: 'Transit', name: 'Eon IT Metro Station', distance: '450 m · 5 mins walk' }
      ],
      masterAssets: {
        sharedAmenities: [{ title: 'Executive Conference Center' }],
        sitePhotos: [uploadJson.url],
        videoWalkthroughUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      }
    });
    assert(
      richProjRes.status === 200 &&
        richProjRes.data.project?.locationCoordinates?.lat === 18.5515 &&
        richProjRes.data.project?.proximityMatrix?.length === 1,
      'PUT /projects/:id persists locationCoordinates, proximityMatrix, and masterAssets'
    );

    const unmaskedUnitDetail = await publicClient.get(`/public/units/${u1Res.data.unit._id}`);
    assert(
      unmaskedUnitDetail.status === 200 &&
        Boolean(unmaskedUnitDetail.data.taxContext?.presets?.length) &&
        Array.isArray(unmaskedUnitDetail.data.comparisonUnits),
      'Unmasked public unit returns taxContext presets and comparisonUnits array'
    );

    const maskedTaxCheck = await publicClient.get(
      `/public/units/${u1Res.data.unit._id}?dir=${encodeURIComponent(corpRoot.sharePolicy.shareSlug)}`
    );
    assert(
      maskedTaxCheck.status === 200 && maskedTaxCheck.data.taxContext === null,
      'Public unit hides taxContext when directory sharePolicy enables hideCostSheet or hideExactPrice'
    );

    console.log(`\n=== DIRECTORY & SHARING TEST SUITE COMPLETED: ${passed} PASSED, ${failed} FAILED ===`);
    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error('Fatal directory test suite error:', err);
    process.exitCode = 1;
  } finally {
    if (server) server.close();
    await mongoose.disconnect().catch(() => {});
    if (mongod) await mongod.stop();
  }
}

void runDirectoryTests();
