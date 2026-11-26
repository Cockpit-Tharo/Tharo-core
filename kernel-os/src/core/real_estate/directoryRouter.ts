import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import RealEstateDirectory, {
  DirectoryCategory,
  DirectoryScope,
  IDirectorySharePolicy,
  IRealEstateDirectory
} from '../../models/real_estate/RealEstateDirectory';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import RealEstateUnit from '../../models/real_estate/RealEstateUnit';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import RealEstateMandate from '../../models/real_estate/RealEstateMandate';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import { getOrCreateRealEstateSettings } from '../../models/real_estate/RealEstateSettings';
import systemLogService from '../logging/systemLogService';
import {
  clampNumber,
  requireValidObjectId,
  resolvePublicDemoTenantId,
  resolveTenantId,
  sanitizeInput
} from './realEstateSecurity';

export function normalizeDirectoryCategory(raw?: string): DirectoryCategory {
  const val = String(raw || '').trim();
  if (val === 'Agricultural' || val === 'Plotted') return 'Agricultural';
  if (val === 'Corporate' || val === 'Commercial') return 'Corporate';
  return 'Residential';
}

export function slugifyText(raw: string): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return cleaned || 'folder';
}

export async function generateUniqueShareSlug(baseName: string): Promise<string> {
  const base = slugifyText(baseName);
  const directExists = await RealEstateDirectory.exists({
    $or: [{ 'sharePolicy.shareSlug': base }, { slug: base }]
  });
  if (!directExists) return base;

  for (let i = 0; i < 6; i++) {
    const suffix = crypto.randomBytes(3).toString('hex');
    const candidate = `${base}-${suffix}`;
    const clash = await RealEstateDirectory.exists({
      $or: [{ 'sharePolicy.shareSlug': candidate }, { slug: candidate }]
    });
    if (!clash) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

function buildDefaultSharePolicy(
  shareSlug: string,
  defaults?: {
    hideSoldUnits?: boolean;
    hideHeldUnits?: boolean;
    hideExactPrice?: boolean;
    hideCostSheet?: boolean;
    hideLegalDocs?: boolean;
    hideContactOwner?: boolean;
    defaultExpiryDays?: number;
  },
  overrides?: Partial<IDirectorySharePolicy>
): IDirectorySharePolicy {
  const expiryDays = clampNumber(defaults?.defaultExpiryDays, 0, 365, 0);
  const defaultExpiresAt = expiryDays > 0 ? new Date(Date.now() + expiryDays * 86400000) : null;
  return {
    isEnabled: overrides?.isEnabled !== undefined ? Boolean(overrides.isEnabled) : true,
    shareSlug,
    hideSoldUnits:
      overrides?.hideSoldUnits !== undefined
        ? Boolean(overrides.hideSoldUnits)
        : Boolean(defaults?.hideSoldUnits ?? true),
    hideHeldUnits:
      overrides?.hideHeldUnits !== undefined
        ? Boolean(overrides.hideHeldUnits)
        : Boolean(defaults?.hideHeldUnits ?? false),
    hideExactPrice:
      overrides?.hideExactPrice !== undefined
        ? Boolean(overrides.hideExactPrice)
        : Boolean(defaults?.hideExactPrice ?? false),
    hideCostSheet:
      overrides?.hideCostSheet !== undefined
        ? Boolean(overrides.hideCostSheet)
        : Boolean(defaults?.hideCostSheet ?? false),
    hideLegalDocs:
      overrides?.hideLegalDocs !== undefined
        ? Boolean(overrides.hideLegalDocs)
        : Boolean(defaults?.hideLegalDocs ?? false),
    hideContactOwner:
      overrides?.hideContactOwner !== undefined
        ? Boolean(overrides.hideContactOwner)
        : Boolean(defaults?.hideContactOwner ?? false),
    customTitle: overrides?.customTitle ? String(overrides.customTitle).trim().slice(0, 120) : undefined,
    customSubtitle: overrides?.customSubtitle
      ? String(overrides.customSubtitle).trim().slice(0, 220)
      : undefined,
    expiresAt: overrides?.expiresAt !== undefined ? overrides.expiresAt : defaultExpiresAt,
    revokedAt: overrides?.revokedAt !== undefined ? overrides.revokedAt : null
  };
}

export function applyVisibilityPolicyToUnit<T extends Record<string, any>>(
  rawUnit: T,
  policy?: Partial<IDirectorySharePolicy> | null
): T & { priceMasked?: boolean } {
  const unit: Record<string, any> =
    typeof rawUnit?.toObject === 'function' ? rawUnit.toObject() : { ...rawUnit };

  if (
    !unit.vastu ||
    unit.vastu.showOnPublic === false ||
    typeof unit.vastu.complianceScore !== 'number'
  ) {
    delete unit.vastu;
  }

  if (!policy) return unit as T & { priceMasked?: boolean };

  if (policy.hideExactPrice) {
    unit.totalAgreementValue = 0;
    unit.baseRatePerSqFt = 0;
    unit.monthlyLeaseRent = undefined;
    unit.priceMasked = true;
    if (unit.pricingDetails) {
      unit.pricingDetails = {
        ...unit.pricingDetails,
        baseRatePerSqFt: 0,
        allInclusiveAgreementValue: 0,
        estimatedMonthlyEmi: undefined
      };
    }
  }

  if (policy.hideCostSheet) {
    delete unit.pricingDetails;
    delete unit.circleRatePerSqFt;
    delete unit.floorRisePerSqFt;
    delete unit.plcCharge;
    delete unit.carParkingCost;
    delete unit.camPerSqFt;
    delete unit.monthlyLeaseRent;
  }

  if (policy.hideContactOwner && unit.salesContact) {
    unit.salesContact = {
      agentName: 'Authorized Advisory Desk',
      agentPhone: '',
      agentTitle: 'Property Advisory Desk'
    };
  }

  return unit as T & { priceMasked?: boolean };
}

export function applyVisibilityPolicyToProperty<T extends Record<string, any>>(
  rawProp: T,
  policy?: Partial<IDirectorySharePolicy> | null
): T & { priceMasked?: boolean } {
  const prop: Record<string, any> =
    typeof rawProp?.toObject === 'function' ? rawProp.toObject() : { ...rawProp };

  if (
    !prop.vastu ||
    prop.vastu.showOnPublic === false ||
    typeof prop.vastu.complianceScore !== 'number'
  ) {
    delete prop.vastu;
  }

  if (!policy) return prop as T & { priceMasked?: boolean };

  if (policy.hideExactPrice) {
    prop.price = 0;
    prop.pricePerSqFt = 0;
    prop.priceMasked = true;
  }

  if (policy.hideCostSheet) {
    delete prop.circleRatePerSqFt;
    delete prop.camPerSqFt;
  }

  if (policy.hideLegalDocs) {
    delete prop.legalDocuments;
    delete prop.tenPointChecklist;
    delete prop.permitNumber;
    if (prop.developerDetails) {
      prop.developerDetails = {
        ...prop.developerDetails,
        projectReraId: undefined
      };
    }
  }

  if (policy.hideContactOwner) {
    delete prop.ownerDetails;
    prop.assignedAgentName = 'Authorized Advisory Desk';
    if (prop.developerDetails) {
      prop.developerDetails = {
        ...prop.developerDetails,
        builderName: undefined
      };
    }
  }

  return prop as T & { priceMasked?: boolean };
}

export function applyVisibilityPolicyToProject<T extends Record<string, any>>(
  rawProj: T | null,
  policy?: Partial<IDirectorySharePolicy> | null
): (T | null) {
  if (!rawProj) return null;
  const proj: Record<string, any> =
    typeof rawProj?.toObject === 'function' ? rawProj.toObject() : { ...rawProj };

  if (!policy) return proj as T;

  if (policy.hideLegalDocs) {
    delete proj.statutoryApprovals;
    proj.reraNumber = 'Verified Upon Inquiry';
  }
  if (policy.hideCostSheet) {
    delete proj.taxOverrides;
  }
  if (policy.hideContactOwner) {
    proj.developerName = 'Authorized Development Partner';
  }

  return proj as T;
}

export async function ensureDirectoriesSynced(tenantId: string, scope: DirectoryScope): Promise<void> {
  const verticalFilter =
    scope === 'broker' ? { vertical: 'broker_os' } : { vertical: { $ne: 'broker_os' } };

  const [projects, units, existingDirs, settings] = await Promise.all([
    RealEstateProject.find({ tenantId, ...verticalFilter }),
    RealEstateUnit.find({ tenantId, ...verticalFilter }),
    RealEstateDirectory.find({ tenantId, scope }),
    getOrCreateRealEstateSettings(tenantId)
  ]);

  const rootByProjectId = new Map<string, IRealEstateDirectory>();
  const rootByProjectCode = new Map<string, IRealEstateDirectory>();
  const towerByKey = new Map<string, IRealEstateDirectory>();

  for (const dir of existingDirs) {
    if (dir.kind === 'project_root') {
      if (dir.projectId) rootByProjectId.set(String(dir.projectId), dir);
      if (dir.projectCode) rootByProjectCode.set(String(dir.projectCode), dir);
    } else if (dir.kind === 'tower' && dir.parentId) {
      towerByKey.set(`${dir.parentId}::${dir.name.trim().toLowerCase()}`, dir);
    }
  }

  for (const proj of projects) {
    const pid = proj._id.toString();
    let rootDir: IRealEstateDirectory | undefined =
      rootByProjectId.get(pid) ||
      (proj.projectCode ? rootByProjectCode.get(proj.projectCode) : undefined);

    if (!rootDir) {
      const shareSlug = await generateUniqueShareSlug(proj.slug || proj.name);
      const createdRoot = (await RealEstateDirectory.create({
        tenantId,
        scope,
        name: proj.name,
        slug: slugifyText(proj.slug || proj.name),
        kind: 'project_root',
        category: normalizeDirectoryCategory(proj.projectType),
        parentId: null,
        projectId: pid,
        projectCode: proj.projectCode,
        coverImage: proj.heroImage,
        description: proj.location ? `${proj.location}${proj.city ? `, ${proj.city}` : ''}` : undefined,
        isPublicHidden: Boolean(proj.isPublicHidden),
        sharePolicy: buildDefaultSharePolicy(shareSlug, settings.publicShareDefaults),
        sortOrder: 0
      })) as IRealEstateDirectory;
      rootDir = createdRoot;
      rootByProjectId.set(pid, createdRoot);
      if (proj.projectCode) rootByProjectCode.set(proj.projectCode, createdRoot);
    } else {
      const nextCategory = normalizeDirectoryCategory(proj.projectType);
      const nextSlug = slugifyText(proj.slug || proj.name);
      const nextDescription = proj.location ? `${proj.location}${proj.city ? `, ${proj.city}` : ''}` : undefined;
      const nextHidden = Boolean(proj.isPublicHidden);
      let dirty = false;
      if (rootDir.name !== proj.name) {
        rootDir.name = proj.name;
        dirty = true;
      }
      if (rootDir.slug !== nextSlug) {
        rootDir.slug = nextSlug;
        dirty = true;
      }
      if (rootDir.category !== nextCategory) {
        rootDir.category = nextCategory;
        dirty = true;
      }
      if (rootDir.projectCode !== proj.projectCode) {
        rootDir.projectCode = proj.projectCode;
        dirty = true;
      }
      if (proj.heroImage && rootDir.coverImage !== proj.heroImage) {
        rootDir.coverImage = proj.heroImage;
        dirty = true;
      }
      if (nextDescription !== undefined && rootDir.description !== nextDescription) {
        rootDir.description = nextDescription;
        dirty = true;
      }
      if (Boolean(rootDir.isPublicHidden) !== nextHidden) {
        rootDir.isPublicHidden = nextHidden;
        dirty = true;
      }
      if (dirty) {
        await rootDir.save();
      }
    }

    const rootId = rootDir._id.toString();
    const projectUnits = units.filter(
      (u) =>
        u.projectId === proj.projectCode ||
        u.projectId === pid ||
        (u.projectName && u.projectName.toLowerCase() === proj.name.toLowerCase())
    );

    const towerNames = new Set<string>();
    if (Array.isArray(proj.phases)) {
      for (const ph of proj.phases) {
        if (ph?.towerName?.trim()) towerNames.add(ph.towerName.trim());
      }
    }
    for (const u of projectUnits) {
      if (u.tower?.trim()) towerNames.add(u.tower.trim());
    }

    for (const towerName of towerNames) {
      const key = `${rootId}::${towerName.toLowerCase()}`;
      if (!towerByKey.has(key)) {
        const towerShareSlug = await generateUniqueShareSlug(`${proj.name}-${towerName}`);
        const towerDir = await RealEstateDirectory.create({
          tenantId,
          scope,
          name: towerName,
          slug: slugifyText(towerName),
          kind: 'tower',
          category: normalizeDirectoryCategory(proj.projectType),
          parentId: rootId,
          projectId: pid,
          projectCode: proj.projectCode,
          isPublicHidden: false,
          sharePolicy: buildDefaultSharePolicy(towerShareSlug, settings.publicShareDefaults),
          sortOrder: 0
        });
        towerByKey.set(key, towerDir);
      }
    }

    // Backfill folderId ONLY on units without an existing folder assignment
    const bulkOps: Array<{ updateOne: { filter: Record<string, any>; update: Record<string, any> } }> = [];
    for (const u of projectUnits) {
      if (u.folderId) continue;
      const towerName = u.tower?.trim();
      const targetTower = towerName ? towerByKey.get(`${rootId}::${towerName.toLowerCase()}`) : undefined;
      const assignedFolderId = targetTower ? targetTower._id.toString() : rootId;
      bulkOps.push({
        updateOne: {
          filter: { _id: u._id, tenantId },
          update: { $set: { folderId: assignedFolderId } }
        }
      });
    }
    if (bulkOps.length > 0) {
      await RealEstateUnit.bulkWrite(bulkOps);
    }
  }
}

async function resolvePublicDirectoryBySlug(
  rawSlug: string,
  ensureSeededFn?: (tenantId: string) => Promise<void>
): Promise<IRealEstateDirectory | null> {
  const safeSlug = rawSlug.trim().slice(0, 120);
  if (!safeSlug) return null;

  let dir = await RealEstateDirectory.findOne({
    $or: [{ 'sharePolicy.shareSlug': safeSlug }, { slug: safeSlug }]
  });

  if (!dir) {
    let proj = await RealEstateProject.findOne({
      $or: [{ slug: safeSlug }, { projectCode: safeSlug }]
    });

    if (!proj && ensureSeededFn) {
      const demoTenantId = await resolvePublicDemoTenantId();
      await ensureSeededFn(demoTenantId);
      await ensureDirectoriesSynced(demoTenantId, 'developer');
      dir = await RealEstateDirectory.findOne({
        $or: [{ 'sharePolicy.shareSlug': safeSlug }, { slug: safeSlug }]
      });
      if (dir) return dir;
      proj = await RealEstateProject.findOne({
        $or: [{ slug: safeSlug }, { projectCode: safeSlug }]
      });
    }

    if (proj) {
      await ensureDirectoriesSynced(proj.tenantId, 'developer');
      dir = await RealEstateDirectory.findOne({
        tenantId: proj.tenantId,
        projectId: proj._id.toString(),
        kind: 'project_root'
      });
    }
  }

  return dir;
}

export function collectVisibleSubtree(
  rootId: string,
  allDirs: IRealEstateDirectory[]
): {
  dirById: Map<string, IRealEstateDirectory>;
  childrenByParent: Map<string, IRealEstateDirectory[]>;
  visibleSubtreeSet: Set<string>;
} {
  const dirById = new Map<string, IRealEstateDirectory>();
  const childrenByParent = new Map<string, IRealEstateDirectory[]>();

  for (const d of allDirs) {
    const id = d._id.toString();
    dirById.set(id, d);
    const parentKey = d.parentId ? String(d.parentId) : '__root__';
    const arr = childrenByParent.get(parentKey) || [];
    arr.push(d);
    childrenByParent.set(parentKey, arr);
  }

  const visibleSubtreeSet = new Set<string>();
  const queue: string[] = [rootId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visibleSubtreeSet.has(current)) continue;
    visibleSubtreeSet.add(current);
    const children = childrenByParent.get(current) || [];
    for (const child of children) {
      if (!child.isPublicHidden) {
        queue.push(child._id.toString());
      }
    }
  }

  return { dirById, childrenByParent, visibleSubtreeSet };
}

export function createDirectoryRouters(ensureSeededFn?: (tenantId: string) => Promise<void>): {
  publicDirectoryRouter: Router;
  authenticatedDirectoryRouter: Router;
} {
  const publicDirectoryRouter = Router();
  const authenticatedDirectoryRouter = Router();

  // ── PUBLIC DIRECTORY SHOWCASE ROUTES (NO AUTH REQUIRED) ──────────────────────

  publicDirectoryRouter.get('/public/folders/:slugOrToken', async (req: Request, res: Response) => {
    try {
      const rawSlug = typeof req.params.slugOrToken === 'string' ? req.params.slugOrToken : '';
      const dir = await resolvePublicDirectoryBySlug(rawSlug, ensureSeededFn);
      if (!dir) {
        return res.status(404).json({ success: false, error: 'Shared directory link not found.' });
      }
      if (dir.isPublicHidden) {
        return res.status(404).json({ success: false, error: 'This directory is currently hidden.' });
      }
      if (dir.sharePolicy?.revokedAt) {
        return res.status(410).json({ success: false, error: 'This shared directory link has been revoked.' });
      }
      if (dir.sharePolicy?.expiresAt && new Date(dir.sharePolicy.expiresAt).getTime() < Date.now()) {
        return res.status(410).json({ success: false, error: 'This shared directory link has expired.' });
      }
      if (dir.sharePolicy && dir.sharePolicy.isEnabled === false) {
        return res.status(403).json({ success: false, error: 'Public sharing is disabled for this directory.' });
      }

      await ensureDirectoriesSynced(dir.tenantId, dir.scope);

      const allScopeDirs = await RealEstateDirectory.find({
        tenantId: dir.tenantId,
        scope: dir.scope
      }).sort({ sortOrder: 1, name: 1 });

      const rootId = dir._id.toString();
      const { dirById, childrenByParent, visibleSubtreeSet } = collectVisibleSubtree(rootId, allScopeDirs);

      const requestedSub = typeof req.query.sub === 'string' ? req.query.sub.trim() : '';
      let activeFolder: IRealEstateDirectory = dir;
      if (requestedSub) {
        if (!visibleSubtreeSet.has(requestedSub)) {
          return res.status(404).json({ success: false, error: 'Subfolder is hidden or outside shared scope.' });
        }
        const subDoc = dirById.get(requestedSub);
        if (!subDoc) {
          return res.status(404).json({ success: false, error: 'Subfolder not found.' });
        }
        activeFolder = subDoc;
      }

      const activeId = activeFolder._id.toString();

      // Breadcrumbs from shared root down to activeFolder
      const breadcrumbs: Array<{ _id: string; name: string; category: DirectoryCategory }> = [];
      let cursor: IRealEstateDirectory | undefined = activeFolder;
      const seenCrumbs = new Set<string>();
      while (cursor && !seenCrumbs.has(cursor._id.toString())) {
        seenCrumbs.add(cursor._id.toString());
        breadcrumbs.unshift({
          _id: cursor._id.toString(),
          name: cursor._id.toString() === rootId && dir.sharePolicy.customTitle ? dir.sharePolicy.customTitle : cursor.name,
          category: cursor.category
        });
        if (cursor._id.toString() === rootId) break;
        cursor = cursor.parentId ? dirById.get(String(cursor.parentId)) : undefined;
      }

      const subfolders = (childrenByParent.get(activeId) || [])
        .filter((child) => !child.isPublicHidden)
        .map((child) => ({
          _id: child._id.toString(),
          name: child.name,
          kind: child.kind,
          category: child.category,
          coverImage: child.coverImage,
          description: child.description
        }));

      const subtreeIdsForActive: string[] = [];
      const qIds = [activeId];
      const seenActiveSubtree = new Set<string>();
      while (qIds.length > 0) {
        const curr = qIds.shift()!;
        if (seenActiveSubtree.has(curr)) continue;
        seenActiveSubtree.add(curr);
        subtreeIdsForActive.push(curr);
        for (const ch of childrenByParent.get(curr) || []) {
          if (!ch.isPublicHidden) qIds.push(ch._id.toString());
        }
      }

      const policy = dir.sharePolicy;
      const items: Array<{ itemType: 'unit' | 'property'; data: Record<string, any> }> = [];

      const shouldQueryUnits =
        dir.scope === 'developer' ||
        Boolean(dir.projectId) ||
        Boolean(activeFolder.projectId) ||
        activeFolder.kind === 'project_root' ||
        activeFolder.kind === 'tower' ||
        (Array.isArray(activeFolder.linkedUnitIds) && activeFolder.linkedUnitIds.length > 0);
      const shouldQueryProperties =
        dir.scope === 'broker' ||
        (Array.isArray(activeFolder.linkedPropertyIds) && activeFolder.linkedPropertyIds.length > 0);

      let matchedProject: Record<string, any> | null = null;
      if (activeFolder.projectId) {
        matchedProject = await RealEstateProject.findOne({
          _id: activeFolder.projectId,
          tenantId: dir.tenantId
        }).lean();
      } else if (dir.projectId) {
        matchedProject = await RealEstateProject.findOne({
          _id: dir.projectId,
          tenantId: dir.tenantId
        }).lean();
      }

      if (shouldQueryUnits) {
        const unitVerticalFilter =
          dir.scope === 'broker' ? { vertical: 'broker_os' } : { vertical: { $ne: 'broker_os' } };
        let unitQuery: Record<string, any>;
        if (activeFolder.kind === 'collection') {
          unitQuery = {
            tenantId: dir.tenantId,
            ...unitVerticalFilter,
            _id: { $in: activeFolder.linkedUnitIds || [] },
            isPublicHidden: { $ne: true }
          };
        } else {
          const orBranches: Record<string, any>[] = [{ folderId: { $in: subtreeIdsForActive } }];
          if (activeFolder.kind === 'project_root' && matchedProject) {
            orBranches.push({
              folderId: null,
              $or: [
                { projectId: matchedProject.projectCode },
                { projectId: String(matchedProject._id) },
                { projectName: matchedProject.name }
              ]
            });
          }
          unitQuery = {
            tenantId: dir.tenantId,
            ...unitVerticalFilter,
            isPublicHidden: { $ne: true },
            $or: orBranches
          };
        }

        const rawUnits = await RealEstateUnit.find(unitQuery).sort({ floor: -1, unitNumber: 1 });
        for (const u of rawUnits) {
          if (policy.hideSoldUnits && u.status === 'Sold') continue;
          if (policy.hideHeldUnits && (u.status === 'Held' || u.status === 'Reserved' || u.status === 'Booked')) {
            continue;
          }
          items.push({
            itemType: 'unit',
            data: applyVisibilityPolicyToUnit(u, policy)
          });
        }
      }

      if (shouldQueryProperties) {
        const orBranches: Record<string, any>[] = [];
        if (activeFolder.kind === 'collection' || (activeFolder.linkedPropertyIds && activeFolder.linkedPropertyIds.length > 0)) {
          orBranches.push({ _id: { $in: activeFolder.linkedPropertyIds || [] } });
        }
        if (activeFolder.kind !== 'collection') {
          orBranches.push({ folderId: { $in: subtreeIdsForActive } });
        }

        const propQuery =
          orBranches.length > 0
            ? { tenantId: dir.tenantId, isPublicHidden: { $ne: true }, $or: orBranches }
            : { tenantId: dir.tenantId, isPublicHidden: { $ne: true }, folderId: '__none__' };

        const rawProps = await RealEstateProperty.find(propQuery).sort({ createdAt: -1 });
        for (const p of rawProps) {
          if (policy.hideSoldUnits && (p.status === 'Sold' || p.status === 'Rented')) continue;
          if (policy.hideHeldUnits && (p.status === 'Under Offer' || p.status === 'Draft')) continue;
          items.push({
            itemType: 'property',
            data: applyVisibilityPolicyToProperty(p, policy)
          });
        }
      }

      const redactedProject = applyVisibilityPolicyToProject(matchedProject, policy);

      return res.json({
        success: true,
        directory: {
          _id: rootId,
          name: policy.customTitle || dir.name,
          subtitle: policy.customSubtitle || dir.description,
          slug: dir.slug,
          shareSlug: policy.shareSlug,
          kind: dir.kind,
          category: dir.category,
          coverImage: dir.coverImage || matchedProject?.heroImage
        },
        activeFolder: {
          _id: activeId,
          name: activeFolder.name,
          kind: activeFolder.kind,
          category: activeFolder.category,
          description: activeFolder.description
        },
        breadcrumbs,
        subfolders,
        project: redactedProject,
        scope: dir.scope,
        visibilityPolicy: policy,
        items
      });
    } catch (error: any) {
      return res.status(500).json({ success: false, error: error.message });
    }
  });

  publicDirectoryRouter.post('/public/folders/:slugOrToken/inquire', async (req: Request, res: Response) => {
    try {
      const rawSlug = typeof req.params.slugOrToken === 'string' ? req.params.slugOrToken : '';
      const dir = await resolvePublicDirectoryBySlug(rawSlug, ensureSeededFn);
      if (!dir || dir.isPublicHidden || dir.sharePolicy?.revokedAt || !dir.sharePolicy?.isEnabled) {
        return res.status(404).json({ success: false, error: 'Shared directory is unavailable.' });
      }
      if (dir.sharePolicy?.expiresAt && new Date(dir.sharePolicy.expiresAt).getTime() < Date.now()) {
        return res.status(410).json({ success: false, error: 'This shared directory link has expired.' });
      }

      const body = sanitizeInput(req.body || {});
      const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 30) : '';
      if (!phone || phone.replace(/\D/g, '').length < 6) {
        return res.status(400).json({ success: false, error: 'Valid contact phone number is required.' });
      }
      const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 80) : 'Directory Visitor';
      const preferredDate = body.preferredDate ? String(body.preferredDate).slice(0, 40) : '';
      const message = body.message ? String(body.message).slice(0, 400) : '';

      let lead = await RealEstateLead.findOne({ tenantId: dir.tenantId, phone });
      if (!lead) {
        lead = new RealEstateLead({
          tenantId: dir.tenantId,
          name,
          phone,
          email: typeof body.email === 'string' ? body.email.trim().slice(0, 120) : undefined,
          country: 'IN',
          source: 'Dynamic Micro-Listing',
          stage: 'Site Visit Scheduled',
          score: 85,
          budgetMin: 10000000,
          budgetMax: 50000000,
          currency: 'INR',
          preferredType: dir.category === 'Corporate' ? 'Commercial Office' : dir.category === 'Agricultural' ? 'Plot' : 'Apartment',
          preferredLocations: [],
          interestedProject: dir.sharePolicy.customTitle || dir.name,
          slaStatus: 'healthy',
          notes: `Directory showcase inquiry for "${dir.name}". ${preferredDate ? `Preferred date: ${preferredDate}. ` : ''}${message}`
        });
        await lead.save();
      } else {
        lead.activities = lead.activities || [];
        lead.activities.push({
          type: 'Site Visit',
          summary: `Directory showcase inquiry for "${dir.name}". ${preferredDate ? `Date: ${preferredDate}. ` : ''}${message}`,
          actor: name,
          createdAt: new Date()
        });
        lead.lastContactedAt = new Date();
        await lead.save();
      }

      const parsedDate = preferredDate ? new Date(preferredDate) : null;
      const scheduledAt =
        parsedDate && !Number.isNaN(parsedDate.getTime())
          ? parsedDate
          : new Date(Date.now() + 86400000);
      const siteVisit = new RealEstateSiteVisit({
        tenantId: dir.tenantId,
        clientName: lead.name,
        clientPhone: lead.phone,
        agentName: lead.assignedAgentName || 'Advisory Desk',
        projectNameOrProperty: dir.sharePolicy.customTitle || dir.name,
        scheduledAt,
        status: 'Scheduled',
        nextStep: 'Send Cost Sheet'
      });
      await siteVisit.save();

      return res.json({
        success: true,
        message: 'Visit inquiry received.',
        leadId: lead._id,
        siteVisitId: siteVisit._id
      });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  // ── AUTHENTICATED DESKTOP FINDER DIRECTORY ROUTES ────────────────────────────

  authenticatedDirectoryRouter.get('/directories', async (req: Request, res: Response) => {
    try {
      const tenantId = await resolveTenantId(req, res);
      if (!tenantId) return;

      if (ensureSeededFn) {
        await ensureSeededFn(tenantId);
      }

      const scope: DirectoryScope = req.query.scope === 'broker' ? 'broker' : 'developer';
      await ensureDirectoriesSynced(tenantId, scope);

      const settings = await getOrCreateRealEstateSettings(tenantId);
      const directories = await RealEstateDirectory.find({ tenantId, scope }).sort({
        sortOrder: 1,
        createdAt: 1
      });

      const dealProjection =
        '_id dealNumber stage dealType dealValue totalPaid clientName clientPhone agentName mandateId projectId projectName unitId unitNumber propertyOrUnitTitle dealCategory coBroker homeLoan possessionStatus createdAt updatedAt';

      if (scope === 'developer') {
        const [projects, units, deals] = await Promise.all([
          RealEstateProject.find({ tenantId, vertical: { $ne: 'broker_os' } }).sort({ createdAt: -1 }),
          RealEstateUnit.find({ tenantId, vertical: { $ne: 'broker_os' } }).sort({ floor: -1, unitNumber: 1 }),
          RealEstateDeal.find({ tenantId, vertical: { $ne: 'broker_os' } })
            .select(dealProjection)
            .sort({ updatedAt: -1 })
            .lean()
        ]);
        return res.json({
          success: true,
          scope,
          directories,
          projects,
          units,
          properties: [],
          deals,
          publicShareDefaults: settings.publicShareDefaults
        });
      }

      const [projects, mandates, units, properties, deals] = await Promise.all([
        RealEstateProject.find({ tenantId, vertical: 'broker_os' }).sort({ createdAt: -1 }),
        RealEstateMandate.find({ tenantId, vertical: 'broker_os' }).sort({ createdAt: -1 }),
        RealEstateUnit.find({ tenantId, vertical: 'broker_os' }).sort({ floor: -1, unitNumber: 1 }),
        RealEstateProperty.find({ tenantId }).sort({ createdAt: -1 }),
        RealEstateDeal.find({ tenantId, vertical: 'broker_os' })
          .select(dealProjection)
          .sort({ updatedAt: -1 })
          .lean()
      ]);
      return res.json({
        success: true,
        scope,
        directories,
        projects,
        mandates,
        units,
        properties,
        deals,
        publicShareDefaults: settings.publicShareDefaults
      });
    } catch (error: any) {
      return res.status(500).json({ success: false, error: error.message });
    }
  });

  authenticatedDirectoryRouter.post('/directories', async (req: Request, res: Response) => {
    try {
      const tenantId = await resolveTenantId(req, res);
      if (!tenantId) return;

      const clean = sanitizeInput(req.body || {});
      const name = String(clean.name || '').trim().slice(0, 120);
      if (!name) {
        return res.status(400).json({ success: false, error: 'Folder name is required.' });
      }

      const scope: DirectoryScope = clean.scope === 'broker' ? 'broker' : 'developer';
      const category = normalizeDirectoryCategory(clean.category);
      const kind = clean.kind === 'collection' ? 'collection' : clean.kind === 'tower' ? 'tower' : 'folder';

      let parentId: string | null = null;
      let resolvedProjectId: string | null = clean.projectId ? String(clean.projectId).slice(0, 80) : null;
      let resolvedProjectCode: string | null = clean.projectCode ? String(clean.projectCode).slice(0, 80) : null;

      if (clean.parentId) {
        if (!requireValidObjectId(String(clean.parentId), res, 'parent folder ID')) return;
        const parentDir = await RealEstateDirectory.findOne({ _id: clean.parentId, tenantId, scope });
        if (!parentDir) {
          return res.status(404).json({ success: false, error: 'Parent folder not found.' });
        }
        parentId = parentDir._id.toString();
        if (!resolvedProjectId && parentDir.projectId) resolvedProjectId = parentDir.projectId;
        if (!resolvedProjectCode && parentDir.projectCode) resolvedProjectCode = parentDir.projectCode;
      }

      const settings = await getOrCreateRealEstateSettings(tenantId);
      const shareSlug = await generateUniqueShareSlug(name);

      const dir = await RealEstateDirectory.create({
        tenantId,
        scope,
        name,
        slug: slugifyText(name),
        kind,
        category,
        parentId,
        projectId: resolvedProjectId,
        projectCode: resolvedProjectCode,
        coverImage: clean.coverImage ? String(clean.coverImage).trim().slice(0, 500) : undefined,
        description: clean.description ? String(clean.description).trim().slice(0, 300) : undefined,
        linkedUnitIds: Array.isArray(clean.linkedUnitIds)
          ? clean.linkedUnitIds.slice(0, 200).map((id: any) => String(id))
          : [],
        linkedPropertyIds: Array.isArray(clean.linkedPropertyIds)
          ? clean.linkedPropertyIds.slice(0, 200).map((id: any) => String(id))
          : [],
        isPublicHidden: Boolean(clean.isPublicHidden),
        sharePolicy: buildDefaultSharePolicy(shareSlug, settings.publicShareDefaults, clean.sharePolicy || {}),
        sortOrder: clampNumber(clean.sortOrder, 0, 10000, 0)
      });

      systemLogService.logInfo('REAL_ESTATE', 'DIRECTORY_CREATED', `Created ${kind} "${dir.name}" in ${scope} explorer.`, {
        tenantId,
        vertical: scope === 'broker' ? 'broker_os' : 'developer_os',
        req,
        target: { type: 'directory', id: dir._id.toString(), name: dir.name }
      });

      return res.status(201).json({ success: true, directory: dir });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  // Bulk Move (must sit before parameterized :id routes cleanly, explicit paths here)
  authenticatedDirectoryRouter.patch('/directories/move', async (req: Request, res: Response) => {
    try {
      const tenantId = await resolveTenantId(req, res);
      if (!tenantId) return;

      const clean = sanitizeInput(req.body || {});
      const folderIds: string[] = Array.isArray(clean.folderIds)
        ? clean.folderIds.slice(0, 100).map((v: any) => String(v))
        : [];
      const unitIds: string[] = Array.isArray(clean.unitIds)
        ? clean.unitIds.slice(0, 200).map((v: any) => String(v))
        : [];
      const propertyIds: string[] = Array.isArray(clean.propertyIds)
        ? clean.propertyIds.slice(0, 200).map((v: any) => String(v))
        : [];
      const targetFolderId: string | null = clean.targetFolderId ? String(clean.targetFolderId).trim() : null;

      let targetDir: IRealEstateDirectory | null = null;
      if (targetFolderId) {
        if (!requireValidObjectId(targetFolderId, res, 'target folder ID')) return;
        targetDir = await RealEstateDirectory.findOne({ _id: targetFolderId, tenantId });
        if (!targetDir) {
          return res.status(404).json({ success: false, error: 'Destination folder not found.' });
        }
      }

      // Cycle detection when moving folders
      if (folderIds.length > 0 && targetFolderId) {
        const allTenantDirs = await RealEstateDirectory.find({ tenantId });
        const parentMap = new Map<string, string | null>();
        for (const d of allTenantDirs) {
          parentMap.set(d._id.toString(), d.parentId ? String(d.parentId) : null);
        }

        const movingSet = new Set(folderIds);
        let cursor: string | null = targetFolderId;
        const visited = new Set<string>();
        while (cursor && !visited.has(cursor)) {
          visited.add(cursor);
          if (movingSet.has(cursor)) {
            return res.status(400).json({
              success: false,
              error: 'Cannot move a folder inside itself or one of its subfolders.'
            });
          }
          cursor = parentMap.get(cursor) || null;
        }
      }

      if (targetDir?.kind === 'collection') {
        if (folderIds.length > 0) {
          return res.status(400).json({
            success: false,
            error: 'Cannot move folders inside a shared shortlist collection.'
          });
        }
        const addToSet: Record<string, any> = {};
        if (unitIds.length > 0) {
          addToSet.linkedUnitIds = { $each: unitIds };
        }
        if (propertyIds.length > 0) {
          addToSet.linkedPropertyIds = { $each: propertyIds };
        }
        if (Object.keys(addToSet).length > 0) {
          await RealEstateDirectory.updateOne({ _id: targetDir._id, tenantId }, { $addToSet: addToSet });
        }
        return res.json({
          success: true,
          moved: { folderIds: [], unitIds, propertyIds, targetFolderId },
          linkedToCollection: true
        });
      }

      if (folderIds.length > 0) {
        if (targetDir?.projectId) {
          await RealEstateDirectory.updateMany(
            { _id: { $in: folderIds }, tenantId },
            {
              $set: {
                parentId: targetFolderId,
                projectId: targetDir.projectId,
                projectCode: targetDir.projectCode
              }
            }
          );
        } else {
          await RealEstateDirectory.updateMany(
            { _id: { $in: folderIds }, tenantId, kind: 'project_root' },
            { $set: { parentId: targetFolderId } }
          );
          await RealEstateDirectory.updateMany(
            { _id: { $in: folderIds }, tenantId, kind: { $ne: 'project_root' } },
            { $set: { parentId: targetFolderId, projectId: null }, $unset: { projectCode: 1 } }
          );
        }
      }

      if (unitIds.length > 0) {
        const unitSet: Record<string, any> = { folderId: targetFolderId };
        if (targetDir?.kind === 'tower') {
          unitSet.tower = targetDir.name;
        }
        if (targetDir?.projectId) {
          const targetProj = await RealEstateProject.findOne({ _id: targetDir.projectId, tenantId });
          if (targetProj) {
            unitSet.projectId =
              targetProj.vertical === 'broker_os' ? targetProj._id.toString() : targetProj.projectCode;
            unitSet.projectName = targetProj.name;
            unitSet.projectSlug = targetProj.slug;
          }
        }
        await RealEstateUnit.updateMany({ _id: { $in: unitIds }, tenantId }, { $set: unitSet });
      }

      if (propertyIds.length > 0) {
        await RealEstateProperty.updateMany(
          { _id: { $in: propertyIds }, tenantId },
          { $set: { folderId: targetFolderId } }
        );
      }

      return res.json({ success: true, moved: { folderIds, unitIds, propertyIds, targetFolderId } });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  // Bulk Hide / Show Visibility
  authenticatedDirectoryRouter.patch('/directories/visibility', async (req: Request, res: Response) => {
    try {
      const tenantId = await resolveTenantId(req, res);
      if (!tenantId) return;

      const clean = sanitizeInput(req.body || {});
      const isPublicHidden = Boolean(clean.isPublicHidden);
      const folderIds: string[] = Array.isArray(clean.folderIds)
        ? clean.folderIds.slice(0, 100).map((v: any) => String(v))
        : [];
      const unitIds: string[] = Array.isArray(clean.unitIds)
        ? clean.unitIds.slice(0, 200).map((v: any) => String(v))
        : [];
      const propertyIds: string[] = Array.isArray(clean.propertyIds)
        ? clean.propertyIds.slice(0, 200).map((v: any) => String(v))
        : [];

      if (folderIds.length > 0) {
        await RealEstateDirectory.updateMany(
          { _id: { $in: folderIds }, tenantId },
          { $set: { isPublicHidden } }
        );
        const rootFolders = await RealEstateDirectory.find({
          _id: { $in: folderIds },
          tenantId,
          kind: 'project_root',
          projectId: { $ne: null }
        });
        const projectIds = rootFolders.map((d) => d.projectId).filter(Boolean);
        if (projectIds.length > 0) {
          await RealEstateProject.updateMany(
            { _id: { $in: projectIds }, tenantId },
            { $set: { isPublicHidden } }
          );
        }
      }

      if (unitIds.length > 0) {
        await RealEstateUnit.updateMany({ _id: { $in: unitIds }, tenantId }, { $set: { isPublicHidden } });
      }

      if (propertyIds.length > 0) {
        await RealEstateProperty.updateMany({ _id: { $in: propertyIds }, tenantId }, { $set: { isPublicHidden } });
      }

      return res.json({ success: true, isPublicHidden, folderIds, unitIds, propertyIds });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  authenticatedDirectoryRouter.patch('/directories/:id', async (req: Request, res: Response) => {
    try {
      const tenantId = await resolveTenantId(req, res);
      if (!tenantId) return;
      if (!requireValidObjectId(req.params.id, res, 'directory ID')) return;

      const dir = await RealEstateDirectory.findOne({ _id: req.params.id, tenantId });
      if (!dir) {
        return res.status(404).json({ success: false, error: 'Directory not found.' });
      }

      const clean = sanitizeInput(req.body || {});
      if (typeof clean.name === 'string' && clean.name.trim()) {
        dir.name = clean.name.trim().slice(0, 120);
        dir.slug = slugifyText(dir.name);
      }
      if (clean.description !== undefined) {
        dir.description = clean.description ? String(clean.description).trim().slice(0, 300) : undefined;
      }
      if (clean.category !== undefined) {
        dir.category = normalizeDirectoryCategory(clean.category);
      }
      if (clean.coverImage !== undefined) {
        dir.coverImage = clean.coverImage ? String(clean.coverImage).trim().slice(0, 500) : undefined;
      }
      if (clean.isPublicHidden !== undefined) {
        dir.isPublicHidden = Boolean(clean.isPublicHidden);
        if (dir.kind === 'project_root' && dir.projectId) {
          await RealEstateProject.updateOne(
            { _id: dir.projectId, tenantId },
            { $set: { isPublicHidden: dir.isPublicHidden } }
          );
        }
      }
      if (Array.isArray(clean.linkedUnitIds)) {
        dir.linkedUnitIds = Array.from(
          new Set(clean.linkedUnitIds.slice(0, 200).map((id: any) => String(id).trim()).filter(Boolean))
        );
      }
      if (Array.isArray(clean.linkedPropertyIds)) {
        dir.linkedPropertyIds = Array.from(
          new Set(clean.linkedPropertyIds.slice(0, 200).map((id: any) => String(id).trim()).filter(Boolean))
        );
      }
      if (clean.sortOrder !== undefined) {
        dir.sortOrder = clampNumber(clean.sortOrder, 0, 10000, dir.sortOrder);
      }

      if (clean.sharePolicy && typeof clean.sharePolicy === 'object') {
        const sp = clean.sharePolicy;
        const currentPolicy = dir.sharePolicy || ({} as IDirectorySharePolicy);
        let nextShareSlug = currentPolicy.shareSlug || (await generateUniqueShareSlug(dir.name));
        if (sp.regenerateSlug) {
          nextShareSlug = await generateUniqueShareSlug(dir.name);
        } else if (typeof sp.shareSlug === 'string' && sp.shareSlug.trim() && sp.shareSlug.trim() !== currentPolicy.shareSlug) {
          const desired = slugifyText(sp.shareSlug.trim());
          const clash = await RealEstateDirectory.exists({
            _id: { $ne: dir._id },
            'sharePolicy.shareSlug': desired
          });
          nextShareSlug = clash ? await generateUniqueShareSlug(desired) : desired;
        }

        let revokedAt = currentPolicy.revokedAt || null;
        let isEnabled = sp.isEnabled !== undefined ? Boolean(sp.isEnabled) : currentPolicy.isEnabled;
        if (sp.revoke === true) {
          revokedAt = new Date();
          isEnabled = false;
        } else if (sp.revoke === false || sp.regenerateSlug || sp.isEnabled === true) {
          revokedAt = null;
        }

        let expiresAt = currentPolicy.expiresAt || null;
        if (sp.expiresAt === null || sp.expiresAt === '') {
          expiresAt = null;
        } else if (sp.expiresAt) {
          const parsed = new Date(sp.expiresAt);
          if (!Number.isNaN(parsed.getTime())) expiresAt = parsed;
        }

        dir.sharePolicy = {
          isEnabled,
          shareSlug: nextShareSlug,
          hideSoldUnits: sp.hideSoldUnits !== undefined ? Boolean(sp.hideSoldUnits) : currentPolicy.hideSoldUnits,
          hideHeldUnits: sp.hideHeldUnits !== undefined ? Boolean(sp.hideHeldUnits) : currentPolicy.hideHeldUnits,
          hideExactPrice: sp.hideExactPrice !== undefined ? Boolean(sp.hideExactPrice) : currentPolicy.hideExactPrice,
          hideCostSheet: sp.hideCostSheet !== undefined ? Boolean(sp.hideCostSheet) : currentPolicy.hideCostSheet,
          hideLegalDocs: sp.hideLegalDocs !== undefined ? Boolean(sp.hideLegalDocs) : currentPolicy.hideLegalDocs,
          hideContactOwner:
            sp.hideContactOwner !== undefined ? Boolean(sp.hideContactOwner) : currentPolicy.hideContactOwner,
          customTitle: sp.customTitle !== undefined ? String(sp.customTitle || '').trim().slice(0, 120) : currentPolicy.customTitle,
          customSubtitle:
            sp.customSubtitle !== undefined ? String(sp.customSubtitle || '').trim().slice(0, 220) : currentPolicy.customSubtitle,
          expiresAt,
          revokedAt
        };
      }

      await dir.save();
      return res.json({ success: true, directory: dir });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  authenticatedDirectoryRouter.delete('/directories/:id', async (req: Request, res: Response) => {
    try {
      const tenantId = await resolveTenantId(req, res);
      if (!tenantId) return;
      if (!requireValidObjectId(req.params.id, res, 'directory ID')) return;

      const dir = await RealEstateDirectory.findOne({ _id: req.params.id, tenantId });
      if (!dir) {
        return res.status(404).json({ success: false, error: 'Directory not found.' });
      }

      if (dir.kind === 'project_root' && dir.projectId) {
        const projStillExists = await RealEstateProject.exists({ _id: dir.projectId, tenantId });
        if (projStillExists && req.query.force !== 'true') {
          return res.status(400).json({
            success: false,
            error: 'Delete or archive the Project record to remove its root project folder.'
          });
        }
      }

      const fallbackParentId = dir.parentId ? String(dir.parentId) : null;
      await Promise.all([
        RealEstateDirectory.updateMany(
          { tenantId, parentId: dir._id.toString() },
          { $set: { parentId: fallbackParentId } }
        ),
        RealEstateUnit.updateMany(
          { tenantId, folderId: dir._id.toString() },
          { $set: { folderId: fallbackParentId } }
        ),
        RealEstateProperty.updateMany(
          { tenantId, folderId: dir._id.toString() },
          { $set: { folderId: fallbackParentId } }
        )
      ]);

      await dir.deleteOne();
      return res.json({ success: true, deletedId: dir._id.toString() });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error.message });
    }
  });

  return { publicDirectoryRouter, authenticatedDirectoryRouter };
}
