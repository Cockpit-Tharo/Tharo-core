import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth } from './authMiddleware';
import { enforceTenantScope } from './enforceTenantScope';
import User from './User';
import Tenant from '../tenant/Tenant';
import { systemLogService } from '../logging';
import WorkspaceRole, { IWorkspaceRole, WorkspaceRoleVertical } from '../../models/WorkspaceRole';
import DentalRole from '../../models/dental/DentalRole';
import DentalStaff from '../../models/dental/DentalStaff';
import SalonStaff from '../../models/salon/SalonStaff';

const router = Router();
router.use(requireAuth);
router.use(enforceTenantScope);

export type CanonicalAuditVertical = WorkspaceRoleVertical;

export interface AuditAccessResult {
  allowed: boolean;
  canView: boolean;
  canEdit: boolean;
  isDeveloper: boolean;
  isOsSuperAdmin: boolean;
  vertical?: CanonicalAuditVertical;
}

const VALID_VERTICALS: CanonicalAuditVertical[] = ['dental', 'salon', 'developer_os', 'broker_os'];

export function normalizeWorkspaceVertical(raw?: unknown): CanonicalAuditVertical | undefined {
  if (typeof raw !== 'string') return undefined;
  const val = raw.trim().toLowerCase();
  if (!val || val === 'all') return undefined;
  if (val === 'dental' || val === 'clinic' || val === 'clinic_os') return 'dental';
  if (val === 'salon' || val === 'salon_os') return 'salon';
  if (val === 'developer_os' || val === 'developer') return 'developer_os';
  if (val === 'broker_os' || val === 'broker') return 'broker_os';
  return undefined;
}

const RoleBodySchema = z.object({
  vertical: z.string().optional(),
  roleId: z.string().min(2).max(80).optional(),
  name: z.string().min(2).max(100),
  description: z.string().max(400).optional().default(''),
  roleScope: z.enum(['Organisation', 'Branch', 'Custom']).optional().default('Organisation'),
  branchScope: z.string().max(120).optional().default('All Branches'),
  permissions: z.record(z.string(), z.record(z.string(), z.boolean())).optional().default({}),
  additionalPrivileges: z.array(z.string()).optional().default([])
});

async function resolveTenantId(req: Request, res: Response): Promise<string | null> {
  if (req.user && req.user.role !== 'SUPER_ADMIN') {
    if (!req.user.tenantId) {
      res.status(403).json({ error: 'Access denied: No tenant assigned.', code: 'TENANT_ACCESS_DENIED' });
      return null;
    }
    return String(req.user.tenantId);
  }

  const candidate =
    (typeof req.query.tenantId === 'string' && req.query.tenantId.trim()) ||
    (typeof req.body?.tenantId === 'string' && req.body.tenantId.trim()) ||
    req.user?.tenantId;

  if (candidate && mongoose.Types.ObjectId.isValid(String(candidate))) {
    return String(candidate);
  }

  const defaultTenant = (await Tenant.findOne({ slug: 'tharo-demo' }).lean()) || (await Tenant.findOne({}).lean());
  if (!defaultTenant) {
    res.status(404).json({ error: 'No active tenant found.', code: 'NO_TENANT_FOUND' });
    return null;
  }
  return String(defaultTenant._id);
}

function getDefaultRolesForVertical(tenantId: string, vertical: CanonicalAuditVertical) {
  if (vertical === 'dental') {
    return [
      {
        tenantId,
        vertical,
        roleId: 'role_super_admin',
        name: 'Super Admin',
        description: 'Full OS control across branches, billing, compliance, staff delegation, and Clinic Audit Logs.',
        roleScope: 'Organisation' as const,
        branchScope: 'All Branches',
        assignedCount: 1,
        permissions: {
          'Patients Management': { View: true, Create: true, Edit: true, Delete: true, Approve: true, Export: true, Manage: true },
          'Appointments & Queue': { View: true, Create: true, Edit: true, Delete: true, Approve: true, Export: true, Manage: true },
          'Audit & System Logs': { View: true, Edit: true, Manage: true }
        },
        additionalPrivileges: [
          'View All Branches', 'Create Branches', 'Edit Branches', 'Manage Branch Access',
          'Invite Administrators', 'Invite Staff', 'Assign Roles', 'Delegate Permissions',
          'Approve Refunds', 'Approve Discounts', 'Export Patient Data', 'Access Financial Reports',
          'Manage Clinic Settings', 'View Audit & Logs', 'Edit Audit & Logs'
        ],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical,
        roleId: 'role_clinic_manager',
        name: 'Clinic Manager',
        description: 'Manages daily floor operations, staffing schedules, and billing approvals.',
        roleScope: 'Branch' as const,
        branchScope: 'Assigned Branch',
        assignedCount: 2,
        permissions: {
          'Patients Management': { View: true, Create: true, Edit: true },
          'Appointments & Queue': { View: true, Create: true, Edit: true, Manage: true },
          'Billing & Payments': { View: true, Create: true, Edit: true, Approve: true }
        },
        additionalPrivileges: ['Approve Refunds', 'Approve Discounts', 'Access Financial Reports'],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical,
        roleId: 'role_senior_dentist',
        name: 'Senior Dentist',
        description: 'Full clinical charting, prescriptions, odontogram edits, and treatment plan approvals.',
        roleScope: 'Branch' as const,
        branchScope: 'Assigned Branch',
        assignedCount: 4,
        permissions: {
          'Clinical Notes & EMR': { View: true, Create: true, Edit: true, Approve: true },
          'Treatment Plans': { View: true, Create: true, Edit: true, Approve: true },
          'Prescriptions & Rx': { View: true, Create: true, Edit: true }
        },
        additionalPrivileges: ['Clinical Sign-Off'],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical,
        roleId: 'role_front_desk',
        name: 'Front Desk / Coordinator',
        description: 'Reception check-ins, appointment booking, invoice collection, and WhatsApp follow-ups.',
        roleScope: 'Branch' as const,
        branchScope: 'Assigned Branch',
        assignedCount: 3,
        permissions: {
          'Appointments & Queue': { View: true, Create: true, Edit: true },
          'Billing & Payments': { View: true, Create: true }
        },
        additionalPrivileges: [],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical,
        roleId: 'role_branch_manager',
        name: 'Branch Manager',
        description: 'Operates a single branch clinic desk; Audit & System Logs access only when delegated by Super Admin.',
        roleScope: 'Branch' as const,
        branchScope: 'Assigned Branch',
        assignedCount: 1,
        permissions: {
          'Patients Management': { View: true, Create: true, Edit: true },
          'Appointments & Queue': { View: true, Create: true, Edit: true },
          'Audit & System Logs': { View: false, Edit: false }
        },
        additionalPrivileges: [],
        isSystemDefault: true,
        isActive: true
      }
    ];
  }

  if (vertical === 'salon') {
    const fullModulePerms = { View: true, Create: true, Edit: true, Delete: true, Approve: true, Export: true, Manage: true };
    const operateModulePerms = { View: true, Create: true, Edit: true, Delete: false, Approve: false, Export: true, Manage: false };
    const viewOnlyModulePerms = { View: true, Create: false, Edit: false, Delete: false, Approve: false, Export: false, Manage: false };

    return [
      {
        tenantId,
        vertical,
        roleId: 'role_super_admin',
        name: 'Super Admin',
        description: 'Full Salon & Spa OS access across locations, POS ledgers, payroll, and Salon Audit Logs.',
        roleScope: 'Organisation' as const,
        branchScope: 'All Branches',
        assignedCount: 1,
        permissions: {
          'Client Management (CRM)': fullModulePerms,
          'Appointments & Schedule': fullModulePerms,
          'Stylists & Attendance': fullModulePerms,
          'Service Menu & Packages': fullModulePerms,
          'Billing & Invoices': fullModulePerms,
          'Point of Sale (POS)': fullModulePerms,
          'Retail & Backbar Inventory': fullModulePerms,
          'Expense & Cash Flow': fullModulePerms,
          'Commissions & Payroll': fullModulePerms,
          'Loyalty & Gift Cards': fullModulePerms,
          'Finance & GST Ledgers': fullModulePerms,
          'Reports & Analytics': fullModulePerms,
          'Branch Management': fullModulePerms,
          'System Configuration': fullModulePerms,
          'Integrations & APIs': fullModulePerms,
          'Data Export & Backup': fullModulePerms,
          'Audit & System Logs': fullModulePerms,
        },
        additionalPrivileges: [
          'View All Branches', 'Create Branches', 'Edit Branches', 'Manage Branch Access',
          'Invite Administrators', 'Invite Staff', 'Assign Roles', 'Delegate Permissions',
          'Approve Refunds', 'Approve Discounts', 'Access Financial Reports',
          'Manage Salon Settings', 'View Audit & Logs', 'Edit Audit & Logs'
        ],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical,
        roleId: 'role_salon_manager',
        name: 'Salon Manager',
        description: 'Manages stylist shifts, station floor assignments, inventory counts, and POS rebates.',
        roleScope: 'Branch' as const,
        branchScope: 'Assigned Branch',
        assignedCount: 2,
        permissions: {
          'Client Management (CRM)': { ...operateModulePerms, Manage: true },
          'Appointments & Schedule': { ...operateModulePerms, Approve: true, Manage: true },
          'Stylists & Attendance': { ...operateModulePerms, Approve: true, Manage: true },
          'Service Menu & Packages': operateModulePerms,
          'Billing & Invoices': { ...operateModulePerms, Approve: true },
          'Point of Sale (POS)': { ...operateModulePerms, Approve: true },
          'Retail & Backbar Inventory': { ...operateModulePerms, Approve: true, Manage: true },
          'Expense & Cash Flow': operateModulePerms,
          'Commissions & Payroll': viewOnlyModulePerms,
          'Loyalty & Gift Cards': operateModulePerms,
          'Reports & Analytics': { ...viewOnlyModulePerms, Export: true },
        },
        additionalPrivileges: ['Approve Discounts', 'Access Financial Reports', 'Invite Staff'],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical,
        roleId: 'role_front_desk',
        name: 'Front Desk Receptionist',
        description: 'Client check-in, walk-in triage, appointment bookings, phone/WhatsApp inquiries, and POS checkout.',
        roleScope: 'Branch' as const,
        branchScope: 'Assigned Branch',
        assignedCount: 3,
        permissions: {
          'Client Management (CRM)': operateModulePerms,
          'Appointments & Schedule': operateModulePerms,
          'Service Menu & Packages': viewOnlyModulePerms,
          'Billing & Invoices': { View: true, Create: true, Edit: true },
          'Point of Sale (POS)': { View: true, Create: true, Edit: true },
          'Loyalty & Gift Cards': { View: true, Create: true, Edit: true },
        },
        additionalPrivileges: [],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical,
        roleId: 'role_senior_stylist',
        name: 'Senior Stylist / Therapist',
        description: 'Manages personal station queue, client formula notes, and chair-side add-ons.',
        roleScope: 'Branch' as const,
        branchScope: 'Assigned Branch',
        assignedCount: 5,
        permissions: {
          'Client Management (CRM)': { View: true, Edit: true },
          'Appointments & Schedule': { View: true, Edit: true },
          'Service Menu & Packages': viewOnlyModulePerms,
          'Point of Sale (POS)': { View: true, Create: true },
        },
        additionalPrivileges: [],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical,
        roleId: 'role_branch_manager',
        name: 'Branch Manager',
        description: 'Standard branch supervisor without Audit Log visibility unless delegated by Super Admin.',
        roleScope: 'Branch' as const,
        branchScope: 'Assigned Branch',
        assignedCount: 1,
        permissions: {
          'Client Management (CRM)': operateModulePerms,
          'Appointments & Schedule': { ...operateModulePerms, Manage: true },
          'Stylists & Attendance': operateModulePerms,
          'Billing & Invoices': viewOnlyModulePerms,
          'Point of Sale (POS)': viewOnlyModulePerms,
          'Audit & System Logs': { View: false, Edit: false }
        },
        additionalPrivileges: ['Approve Discounts'],
        isSystemDefault: true,
        isActive: true
      }
    ];
  }

  if (vertical === 'developer_os') {
    return [
      {
        tenantId,
        vertical,
        roleId: 'role_dev_managing_director',
        name: 'Managing Director',
        description: 'Full Developer OS governance across RERA projects, demand milestones, escrow, and Developer Audit Logs.',
        roleScope: 'Organisation' as const,
        branchScope: 'All Projects',
        assignedCount: 1,
        permissions: {
          'Project Master & RERA': { View: true, Create: true, Edit: true, Approve: true, Manage: true },
          'Demand Notes & Escrow': { View: true, Create: true, Edit: true, Approve: true, Manage: true },
          'Audit & System Logs': { View: true, Edit: true, Manage: true }
        },
        additionalPrivileges: [
          'View All Branches', 'Assign Roles', 'Delegate Permissions',
          'Approve Discounts', 'Access Financial Reports',
          'View Audit & Logs', 'Edit Audit & Logs'
        ],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical,
        roleId: 'role_developer_director',
        name: 'Director of Developer Sales',
        description: 'Controls tower pricing sheets, channel partner broadcasts, and unit hold approvals.',
        roleScope: 'Organisation' as const,
        branchScope: 'All Projects',
        assignedCount: 2,
        permissions: {
          'Tower & Unit Inventory': { View: true, Create: true, Edit: true, Manage: true },
          'Channel Partner Desk': { View: true, Create: true, Edit: true }
        },
        additionalPrivileges: ['Approve Special Discounts'],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical,
        roleId: 'role_branch_manager',
        name: 'Branch Manager',
        description: 'Project site desk manager; Audit & System Logs restricted unless delegated.',
        roleScope: 'Branch' as const,
        branchScope: 'Assigned Project',
        assignedCount: 2,
        permissions: {
          'Site Snags & Possession': { View: true, Create: true, Edit: true },
          'Audit & System Logs': { View: false, Edit: false }
        },
        additionalPrivileges: [],
        isSystemDefault: true,
        isActive: true
      }
    ];
  }

  return [
    {
      tenantId,
      vertical,
      roleId: 'role_principal_broker',
      name: 'Principal Broker',
      description: 'Full Broker OS authority across deal rooms, commission splits, Tally exports, and Broker Audit Logs.',
      roleScope: 'Organisation' as const,
      branchScope: 'All Branches',
      assignedCount: 1,
      permissions: {
        'Commission Splits & Payouts': { View: true, Create: true, Edit: true, Approve: true, Manage: true },
        'Mandates & Deal Room': { View: true, Create: true, Edit: true, Manage: true },
        'Audit & System Logs': { View: true, Edit: true, Manage: true }
      },
      additionalPrivileges: [
        'View All Branches', 'Assign Roles', 'Delegate Permissions',
        'Approve Commission Payouts', 'Access Financial Reports',
        'View Audit & Logs', 'Edit Audit & Logs'
      ],
      isSystemDefault: true,
      isActive: true
    },
    {
      tenantId,
      vertical,
      roleId: 'role_branch_manager_broker',
      name: 'Territory Sales Director',
      description: 'Oversees buyer pipeline, co-broking split proposals, and regional branch productivity.',
      roleScope: 'Branch' as const,
      branchScope: 'Assigned Branch',
      assignedCount: 2,
      permissions: {
        'Buyer Leads & Walkthroughs': { View: true, Create: true, Edit: true, Manage: true },
        'Co-Broking & Splits': { View: true, Create: true, Edit: true }
      },
      additionalPrivileges: ['Approve Commission Payouts'],
      isSystemDefault: true,
      isActive: true
    },
    {
      tenantId,
      vertical,
      roleId: 'role_senior_agent',
      name: 'Senior Property Consultant',
      description: 'Executes buyer walkthroughs, mandate pitching, and closing coordination.',
      roleScope: 'Branch' as const,
      branchScope: 'Assigned Branch',
      assignedCount: 4,
      permissions: {
        'Buyer Leads & Walkthroughs': { View: true, Create: true, Edit: true }
      },
      additionalPrivileges: [],
      isSystemDefault: true,
      isActive: true
    },
    {
      tenantId,
      vertical,
      roleId: 'role_branch_manager',
      name: 'Branch Manager',
      description: 'Brokerage branch lead; Audit & System Logs restricted unless delegated by Principal Broker.',
      roleScope: 'Branch' as const,
      branchScope: 'Assigned Branch',
      assignedCount: 1,
      permissions: {
        'Buyer Leads & Walkthroughs': { View: true, Create: true, Edit: true },
        'Audit & System Logs': { View: false, Edit: false }
      },
      additionalPrivileges: [],
      isSystemDefault: true,
      isActive: true
    }
  ];
}

async function ensureRolesSeeded(tenantId: string, vertical: CanonicalAuditVertical): Promise<IWorkspaceRole[]> {
  let existing = await WorkspaceRole.find({ tenantId, vertical, isActive: true }).sort({ createdAt: 1 }).lean();
  if (existing.length > 0) {
    return existing as unknown as IWorkspaceRole[];
  }
  const smallMode = await (await import('../tenant/Tenant')).isSmallSeedMode(tenantId, vertical);
  if (smallMode) {
    return [];
  }

  if (vertical === 'dental') {
    const dentalRoles = await DentalRole.find({ tenantId, isActive: true }).sort({ createdAt: 1 }).lean();
    if (dentalRoles.length > 0) {
      const mirrored = dentalRoles.map((r: any) => ({
        tenantId,
        vertical: 'dental' as const,
        roleId: r.roleId,
        name: r.name,
        description: r.description || '',
        roleScope: r.roleScope || 'Organisation',
        branchScope: r.branchScope || 'All Branches',
        assignedCount: r.assignedCount || 0,
        permissions: r.permissions || {},
        additionalPrivileges: r.additionalPrivileges || [],
        isSystemDefault: Boolean(r.isSystemDefault),
        isActive: r.isActive !== false
      }));
      await WorkspaceRole.bulkWrite(
        mirrored.map((doc) => ({
          updateOne: {
            filter: { tenantId, vertical: 'dental', roleId: doc.roleId },
            update: { $setOnInsert: doc },
            upsert: true
          }
        }))
      );
      existing = await WorkspaceRole.find({ tenantId, vertical, isActive: true }).sort({ createdAt: 1 }).lean();
      return existing as unknown as IWorkspaceRole[];
    }
  }

  const defaults = getDefaultRolesForVertical(tenantId, vertical);
  await WorkspaceRole.bulkWrite(
    defaults.map((doc) => ({
      updateOne: {
        filter: { tenantId, vertical, roleId: doc.roleId },
        update: { $setOnInsert: doc },
        upsert: true
      }
    }))
  );

  if (vertical === 'dental') {
    await DentalRole.bulkWrite(
      defaults.map((doc) => ({
        updateOne: {
          filter: { tenantId, roleId: doc.roleId },
          update: {
            $setOnInsert: {
              tenantId: doc.tenantId,
              roleId: doc.roleId,
              name: doc.name,
              description: doc.description,
              roleScope: doc.roleScope,
              branchScope: doc.branchScope,
              assignedCount: doc.assignedCount,
              permissions: doc.permissions,
              additionalPrivileges: doc.additionalPrivileges,
              isSystemDefault: doc.isSystemDefault,
              isActive: doc.isActive
            }
          },
          upsert: true
        }
      }))
    );
  }

  existing = await WorkspaceRole.find({ tenantId, vertical, isActive: true }).sort({ createdAt: 1 }).lean();
  return existing as unknown as IWorkspaceRole[];
}

function evaluateRoleGrants(
  permissions: Record<string, Record<string, boolean>> | undefined,
  additionalPrivileges: string[] | undefined
): { canView: boolean; canEdit: boolean } {
  const privs = Array.isArray(additionalPrivileges) ? additionalPrivileges : [];
  const auditMod = permissions?.['Audit & System Logs'] || {};
  const canEdit =
    privs.includes('Edit Audit & Logs') ||
    auditMod.Edit === true ||
    auditMod.Manage === true;
  const canView =
    canEdit ||
    privs.includes('View Audit & Logs') ||
    auditMod.View === true;
  return { canView, canEdit };
}

/**
 * Unified 3-Tier Audit RBAC Resolver (single source of truth for GET/PATCH /api/admin/logs* and /api/roles/audit-access):
 * - Platform Developers (SUPER_ADMIN): full View + Edit + Technical Stack diagnostics.
 * - OS Super Admins (TENANT_ADMIN): full View + Edit within their tenant & active OS, without developer-only Technical Stack.
 * - Regular Staff (AGENT / VIEWER): strictly denied unless delegated via Roles & Permissions or Staff Privileges for that vertical.
 */
export async function resolveAuditAccess(
  req: Request,
  requiredLevel: 'view' | 'edit',
  verticalHint?: CanonicalAuditVertical
): Promise<AuditAccessResult> {
  if (!req.user) {
    return { allowed: false, canView: false, canEdit: false, isDeveloper: false, isOsSuperAdmin: false };
  }

  if (req.user.role === 'SUPER_ADMIN') {
    return {
      allowed: true,
      canView: true,
      canEdit: true,
      isDeveloper: true,
      isOsSuperAdmin: true,
      vertical: verticalHint
    };
  }

  if (req.user.role === 'TENANT_ADMIN') {
    return {
      allowed: true,
      canView: true,
      canEdit: true,
      isDeveloper: false,
      isOsSuperAdmin: true,
      vertical: verticalHint
    };
  }

  const tenantId = req.user.tenantId ? String(req.user.tenantId) : undefined;
  if (!tenantId) {
    return { allowed: false, canView: false, canEdit: false, isDeveloper: false, isOsSuperAdmin: false };
  }

  const userEmail = req.user.email ? String(req.user.email).toLowerCase().trim() : undefined;
  const userDoc = req.user.userId
    ? await User.findById(req.user.userId).select('email assignedQueues').lean()
    : null;
  const effectiveEmail = (userDoc?.email || userEmail || '').toLowerCase().trim();
  const assignedQueues = Array.isArray(userDoc?.assignedQueues) ? userDoc.assignedQueues : [];

  let canView = false;
  let canEdit = false;

  const mergeGrants = (grants: { canView: boolean; canEdit: boolean }) => {
    if (grants.canEdit) {
      canEdit = true;
      canView = true;
    } else if (grants.canView) {
      canView = true;
    }
  };

  // Direct per-user queue tags (e.g. from assigned user role or explicit queue grant)
  const queueRoleIds = assignedQueues
    .filter((entry) => typeof entry === 'string' && entry.startsWith('role:'))
    .map((entry) => entry.replace(/^role:/, '').trim())
    .filter(Boolean);
  if (assignedQueues.includes('priv:Edit Audit & Logs')) {
    mergeGrants({ canView: true, canEdit: true });
  } else if (assignedQueues.includes('priv:View Audit & Logs')) {
    mergeGrants({ canView: true, canEdit: false });
  }

  const targetVerticals: CanonicalAuditVertical[] = verticalHint ? [verticalHint] : VALID_VERTICALS;

  if (targetVerticals.includes('dental')) {
    const staffOr: any[] = [];
    if (req.user.userId) staffOr.push({ userId: String(req.user.userId) });
    if (effectiveEmail) staffOr.push({ email: effectiveEmail });

    const dentalStaff =
      staffOr.length > 0
        ? await DentalStaff.findOne({
            tenantId,
            accountAccess: { $ne: false },
            accountStatus: { $nin: ['Suspended', 'Deactivated'] },
            $or: staffOr
          }).lean()
        : null;

    if (dentalStaff) {
      mergeGrants(evaluateRoleGrants(dentalStaff.permissions, dentalStaff.additionalPrivileges));
      const matchedDentalRole =
        (await WorkspaceRole.findOne({
          tenantId,
          vertical: 'dental',
          roleId: dentalStaff.roleId,
          isActive: true
        }).lean()) ||
        (await DentalRole.findOne({ tenantId, roleId: dentalStaff.roleId, isActive: true }).lean());
      if (matchedDentalRole) {
        mergeGrants(evaluateRoleGrants((matchedDentalRole as any).permissions, (matchedDentalRole as any).additionalPrivileges));
      }
    }
  }

  if (targetVerticals.includes('salon') && effectiveEmail) {
    const salonStaff = await SalonStaff.findOne({
      tenantId,
      email: effectiveEmail,
      isActive: true
    }).lean<any>();

    if (salonStaff?.roleId || salonStaff?.role) {
      let matchedSalonRole: any = null;
      if (salonStaff.roleId) {
        matchedSalonRole = await WorkspaceRole.findOne({
          tenantId,
          vertical: 'salon',
          roleId: salonStaff.roleId,
          isActive: true
        }).lean();
      }
      if (!matchedSalonRole && salonStaff.role) {
        const escapedRole = salonStaff.role.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        matchedSalonRole = await WorkspaceRole.findOne({
          tenantId,
          vertical: 'salon',
          isActive: true,
          $or: [{ roleId: salonStaff.role }, { name: new RegExp(`^${escapedRole}$`, 'i') }]
        }).lean();
      }
      if (matchedSalonRole) {
        mergeGrants(evaluateRoleGrants((matchedSalonRole as any).permissions, (matchedSalonRole as any).additionalPrivileges));
      }
    }
  }

  if (queueRoleIds.length > 0) {
    const assignedRoles = await WorkspaceRole.find({
      tenantId,
      vertical: { $in: targetVerticals },
      roleId: { $in: queueRoleIds },
      isActive: true
    }).lean();
    for (const roleDoc of assignedRoles) {
      mergeGrants(evaluateRoleGrants((roleDoc as any).permissions, (roleDoc as any).additionalPrivileges));
    }
  }

  const allowed = requiredLevel === 'edit' ? canEdit : canView;
  return {
    allowed,
    canView,
    canEdit,
    isDeveloper: false,
    isOsSuperAdmin: false,
    vertical: verticalHint
  };
}

const ROLE_MANAGEMENT_PRIVILEGES = new Set([
  'Assign Roles',
  'Delegate Permissions',
]);

const PROTECTED_ADMIN_MODULES = new Set([
  'Audit & System Logs',
  'System Configuration',
  'Roles & Permissions',
]);

const PROTECTED_ADMIN_PRIVILEGES = new Set([
  'Edit Audit & Logs',
  'Assign Roles',
  'Delegate Permissions',
]);

function hasProtectedEscalationPayload(
  permissions?: Record<string, Record<string, boolean>>,
  additionalPrivileges?: string[]
): boolean {
  if (permissions) {
    for (const mod of PROTECTED_ADMIN_MODULES) {
      const modPerms = permissions[mod];
      if (modPerms && Object.values(modPerms).some(Boolean)) {
        return true;
      }
    }
  }
  if (Array.isArray(additionalPrivileges)) {
    if (additionalPrivileges.some((p) => PROTECTED_ADMIN_PRIVILEGES.has(p))) {
      return true;
    }
  }
  return false;
}

async function hasDelegatedRolePrivilege(
  tenantId: string,
  vertical: CanonicalAuditVertical,
  roleIdsOrNames: string[],
  directPrivileges?: string[],
  directPermissions?: Record<string, Record<string, boolean>>
): Promise<boolean> {
  if (directPrivileges?.some((p) => ROLE_MANAGEMENT_PRIVILEGES.has(p))) {
    return true;
  }
  if (
    directPermissions?.['System Configuration']?.Manage ||
    directPermissions?.['Roles & Permissions']?.Manage ||
    directPermissions?.['Staff & Attendance']?.Manage ||
    directPermissions?.['Stylists & Attendance']?.Manage
  ) {
    return true;
  }

  const cleanRefs = roleIdsOrNames.map((v) => String(v || '').trim()).filter(Boolean);
  if (cleanRefs.length === 0) return false;

  const orClauses: any[] = cleanRefs.flatMap((ref) => {
    const escaped = ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return [{ roleId: ref }, { name: new RegExp(`^${escaped}$`, 'i') }];
  });

  const matchedRoles = await WorkspaceRole.find({
    tenantId,
    vertical,
    isActive: true,
    $or: orClauses
  }).lean();

  for (const roleDoc of matchedRoles) {
    const privs = Array.isArray((roleDoc as any).additionalPrivileges) ? (roleDoc as any).additionalPrivileges : [];
    if (privs.some((p: string) => ROLE_MANAGEMENT_PRIVILEGES.has(p))) {
      return true;
    }
    const perms = (roleDoc as any).permissions;
    if (
      perms?.['System Configuration']?.Manage ||
      perms?.['Roles & Permissions']?.Manage
    ) {
      return true;
    }
  }
  return false;
}

async function canManageRoles(req: Request, tenantId: string, vertical: CanonicalAuditVertical): Promise<boolean> {
  if (!req.user) return false;
  if (req.user.role === 'SUPER_ADMIN' || req.user.role === 'TENANT_ADMIN') return true;

  const userDoc = req.user.userId
    ? await User.findById(req.user.userId).select('email assignedQueues').lean()
    : null;
  const effectiveEmail = (userDoc?.email || req.user.email || '').toLowerCase().trim();
  const assignedQueues = Array.isArray(userDoc?.assignedQueues) ? userDoc.assignedQueues : [];

  if (assignedQueues.some((q) => ROLE_MANAGEMENT_PRIVILEGES.has(q.replace(/^priv:/, '').trim()))) {
    return true;
  }

  const queueRoleRefs = assignedQueues
    .filter((entry) => typeof entry === 'string' && entry.startsWith('role:'))
    .map((entry) => entry.replace(/^role:/, '').trim())
    .filter(Boolean);

  if (queueRoleRefs.length > 0 && (await hasDelegatedRolePrivilege(tenantId, vertical, queueRoleRefs))) {
    return true;
  }

  if (vertical === 'dental' && (effectiveEmail || req.user.userId)) {
    const staffOr: any[] = [];
    if (req.user.userId) staffOr.push({ userId: String(req.user.userId) });
    if (effectiveEmail) staffOr.push({ email: effectiveEmail });
    const staff = await DentalStaff.findOne({
      tenantId,
      accountAccess: { $ne: false },
      accountStatus: { $nin: ['Suspended', 'Deactivated'] },
      $or: staffOr
    }).lean();
    if (
      staff &&
      (await hasDelegatedRolePrivilege(
        tenantId,
        'dental',
        [staff.roleId || '', staff.roleName || ''],
        staff.additionalPrivileges,
        staff.permissions
      ))
    ) {
      return true;
    }
  }

  if (vertical === 'salon' && effectiveEmail) {
    const salonStaff = await SalonStaff.findOne({
      tenantId,
      email: effectiveEmail,
      isActive: true
    }).lean<any>();
    const salonCandidates = [salonStaff?.roleId, salonStaff?.role].filter((v): v is string => Boolean(v));
    if (
      salonStaff &&
      salonCandidates.length > 0 &&
      (await hasDelegatedRolePrivilege(tenantId, 'salon', salonCandidates))
    ) {
      return true;
    }
  }

  return false;
}

// ── GET /api/roles/audit-access?vertical=... ─────────────────────────────────
router.get('/audit-access', async (req: Request, res: Response) => {
  try {
    let vertical =
      normalizeWorkspaceVertical(req.query.vertical) ||
      normalizeWorkspaceVertical(req.headers['x-active-vertical']);
    if (!vertical && req.user?.tenantId && mongoose.Types.ObjectId.isValid(String(req.user.tenantId))) {
      const tDoc = await Tenant.findById(req.user.tenantId).select('vertical').lean();
      vertical = normalizeWorkspaceVertical((tDoc as any)?.vertical);
    }
    const access = await resolveAuditAccess(req, 'view', vertical);
    return res.status(200).json(access);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/roles?vertical=... ──────────────────────────────────────────────
router.get('/', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    let vertical =
      normalizeWorkspaceVertical(req.query.vertical) ||
      normalizeWorkspaceVertical(req.headers['x-active-vertical']);
    if (!vertical && mongoose.Types.ObjectId.isValid(tenantId)) {
      const tDoc = await Tenant.findById(tenantId).select('vertical').lean();
      vertical = normalizeWorkspaceVertical((tDoc as any)?.vertical);
    }
    const effectiveVertical: CanonicalAuditVertical = vertical || 'salon';

    const roles = await ensureRolesSeeded(tenantId, effectiveVertical);
    return res.status(200).json({ roles, vertical: effectiveVertical });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── POST /api/roles ──────────────────────────────────────────────────────────
router.post('/', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = RoleBodySchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const vertical = normalizeWorkspaceVertical(parse.data.vertical || req.query.vertical) || 'dental';
    if (!(await canManageRoles(req, tenantId, vertical))) {
      return res.status(403).json({ error: 'Only OS Super Admins or delegated role administrators can create roles.' });
    }
    const isTopAdminCreate = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'TENANT_ADMIN';
    if (!isTopAdminCreate && hasProtectedEscalationPayload(parse.data.permissions, parse.data.additionalPrivileges)) {
      return res.status(403).json({
        error: 'Delegated role managers cannot grant System Configuration, Audit, or Role Delegation privileges.',
        code: 'PRIVILEGE_ESCALATION_BLOCKED'
      });
    }

    const roleId = parse.data.roleId || `role_${Date.now()}`;
    const existing = await WorkspaceRole.findOne({ tenantId, vertical, roleId, isActive: true });
    if (existing) {
      return res.status(409).json({ error: 'A role with this ID already exists in this OS workspace.' });
    }

    const newRole = await WorkspaceRole.create({
      tenantId,
      vertical,
      roleId,
      name: parse.data.name.trim(),
      description: parse.data.description,
      roleScope: parse.data.roleScope,
      branchScope: parse.data.branchScope,
      permissions: parse.data.permissions,
      additionalPrivileges: parse.data.additionalPrivileges,
      isSystemDefault: false,
      isActive: true
    });

    if (vertical === 'dental') {
      await DentalRole.findOneAndUpdate(
        { tenantId, roleId },
        {
          $set: {
            tenantId,
            roleId,
            name: newRole.name,
            description: newRole.description,
            roleScope: newRole.roleScope,
            branchScope: newRole.branchScope,
            permissions: newRole.permissions,
            additionalPrivileges: newRole.additionalPrivileges,
            isSystemDefault: false,
            isActive: true
          }
        },
        { upsert: true, new: true }
      );
    }

    systemLogService.logSecurity('AUTH', 'ROLE_CREATED', `Created role "${newRole.name}" in ${vertical} OS.`, {
      tenantId,
      vertical,
      target: { type: 'role', id: roleId, name: newRole.name },
      details: { additionalPrivileges: newRole.additionalPrivileges },
      req
    });

    return res.status(201).json({ message: 'Role created successfully.', role: newRole });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── PUT /api/roles/:id ───────────────────────────────────────────────────────
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = RoleBodySchema.partial().safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const vertical = normalizeWorkspaceVertical(parse.data.vertical || req.query.vertical) || 'dental';
    if (!(await canManageRoles(req, tenantId, vertical))) {
      return res.status(403).json({ error: 'Only OS Super Admins or delegated role administrators can edit roles.' });
    }

    await ensureRolesSeeded(tenantId, vertical);

    const role = await WorkspaceRole.findOne({
      tenantId,
      vertical,
      $or: [
        { roleId: req.params.id },
        { _id: mongoose.isValidObjectId(req.params.id) ? req.params.id : undefined }
      ]
    });

    if (!role) {
      return res.status(404).json({ error: 'Role not found.' });
    }

    const isTopAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'TENANT_ADMIN';
    if (!isTopAdmin) {
      const isProtectedRole =
        role.roleId === 'role_super_admin' ||
        String(role.roleId || '').includes('super_admin') ||
        Boolean((role as any).isSystemRole);
      if (isProtectedRole) {
        return res.status(403).json({
          error: 'Protected system or Super Admin roles can only be modified by a Tenant Admin or Super Admin.',
          code: 'PROTECTED_ROLE_FORBIDDEN'
        });
      }
      if (hasProtectedEscalationPayload(parse.data.permissions, parse.data.additionalPrivileges)) {
        return res.status(403).json({
          error: 'Delegated role managers cannot grant System Configuration, Audit, or Role Delegation privileges.',
          code: 'PRIVILEGE_ESCALATION_BLOCKED'
        });
      }
    }

    if (parse.data.name !== undefined) role.name = parse.data.name.trim();
    if (parse.data.description !== undefined) role.description = parse.data.description;
    if (parse.data.roleScope !== undefined) role.roleScope = parse.data.roleScope;
    if (parse.data.branchScope !== undefined) role.branchScope = parse.data.branchScope;
    if (parse.data.permissions !== undefined) {
      role.permissions = parse.data.permissions;
      role.markModified('permissions');
    }
    if (parse.data.additionalPrivileges !== undefined) {
      role.additionalPrivileges = parse.data.additionalPrivileges;
    }
    await role.save();

    if (vertical === 'dental') {
      await DentalRole.findOneAndUpdate(
        { tenantId, roleId: role.roleId },
        {
          $set: {
            name: role.name,
            description: role.description,
            roleScope: role.roleScope,
            branchScope: role.branchScope,
            permissions: role.permissions,
            additionalPrivileges: role.additionalPrivileges
          }
        }
      );
    }

    systemLogService.logSecurity('AUTH', 'ROLE_UPDATED', `Updated permissions for role "${role.name}" in ${vertical} OS.`, {
      tenantId,
      vertical,
      target: { type: 'role', id: role.roleId, name: role.name },
      details: {
        additionalPrivileges: role.additionalPrivileges,
        auditLogModule: role.permissions?.['Audit & System Logs'] || null
      },
      req
    });

    return res.status(200).json({ message: 'Role updated successfully.', role });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/roles/:id ────────────────────────────────────────────────────
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const vertical = normalizeWorkspaceVertical(req.query.vertical || req.body?.vertical) || 'dental';
    if (!(await canManageRoles(req, tenantId, vertical))) {
      return res.status(403).json({ error: 'Only OS Super Admins or delegated role administrators can delete roles.' });
    }

    const role = await WorkspaceRole.findOne({
      tenantId,
      vertical,
      $or: [
        { roleId: req.params.id },
        { _id: mongoose.isValidObjectId(req.params.id) ? req.params.id : undefined }
      ]
    });

    if (!role) {
      return res.status(404).json({ error: 'Role not found.' });
    }

    const isTopAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'TENANT_ADMIN';
    if (!isTopAdmin) {
      const isProtectedRole =
        role.roleId === 'role_super_admin' ||
        String(role.roleId || '').includes('super_admin') ||
        Boolean((role as any).isSystemRole);
      if (isProtectedRole) {
        return res.status(403).json({
          error: 'Protected system or Super Admin roles can only be deleted by a Tenant Admin or Super Admin.',
          code: 'PROTECTED_ROLE_FORBIDDEN'
        });
      }
    }
    if (role.isSystemDefault) {
      return res.status(400).json({ error: 'System default roles cannot be deleted. You can edit their permissions instead.' });
    }

    role.isActive = false;
    await role.save();

    if (vertical === 'dental') {
      await DentalRole.findOneAndUpdate({ tenantId, roleId: role.roleId }, { $set: { isActive: false } });
    }

    systemLogService.logSecurity('AUTH', 'ROLE_DELETED', `Deleted role "${role.name}" in ${vertical} OS.`, {
      tenantId,
      vertical,
      target: { type: 'role', id: role.roleId, name: role.name },
      req
    });

    return res.status(200).json({ message: 'Role deleted successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
