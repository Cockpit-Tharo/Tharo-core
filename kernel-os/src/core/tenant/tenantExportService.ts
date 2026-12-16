import mongoose from 'mongoose';
import { S3Client, ListObjectsV2Command } from '@aws-sdk/client-s3';
import Tenant, { sanitizeTenantForCache } from './Tenant';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import ScheduledMessage from '../queue/ScheduledMessage';
import BroadcastCampaign from '../campaign/BroadcastCampaign';
import Workflow from '../automation/Workflow';
import WorkflowRun from '../automation/WorkflowRun';
import WalletTransaction from '../wallet/WalletTransaction';
import SalonClient from '../../models/salon/SalonClient';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonAttendance from '../../models/salon/SalonAttendance';
import SalonCoupon from '../../models/salon/SalonCoupon';
import { SalonFormTemplate, SalonFormSubmission } from '../../models/salon/SalonDigitalForm';
import SalonExpense from '../../models/salon/SalonExpense';
import SalonInventoryBatch from '../../models/salon/SalonInventoryBatch';
import SalonInventorySettings from '../../models/salon/SalonInventorySettings';
import SalonPackageTemplate from '../../models/salon/SalonPackage';
import SalonPayroll from '../../models/salon/SalonPayroll';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonPurchaseOrder from '../../models/salon/SalonPurchaseOrder';
import SalonService from '../../models/salon/SalonService';
import SalonSettings from '../../models/salon/SalonSettings';
import SalonStaff from '../../models/salon/SalonStaff';
import SalonStockAudit from '../../models/salon/SalonStockAudit';
import SalonStockMovement from '../../models/salon/SalonStockMovement';
import SalonSupplier from '../../models/salon/SalonSupplier';
import SalonWaitlist from '../../models/salon/SalonWaitlist';
import SalonCashShift from '../../models/salon/SalonCashShift';
import SalonGiftCard from '../../models/salon/SalonGiftCard';
import CustomerUnmaskAudit from '../logging/CustomerUnmaskAudit';
import DentalAppointment from '../../models/dental/DentalAppointment';
import DentalInvoice from '../../models/dental/DentalInvoice';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import { getR2Config } from '../media/r2StorageService';

export interface TenantExportManifest {
  exportedAt: string;
  tenantId: string;
  tenantSlug?: string;
  tenantName?: string;
  collections: Record<string, number>;
  r2Prefix: string;
  r2ObjectKeys: string[];
}

export interface TenantDataExportBundle {
  manifest: TenantExportManifest;
  ndjsonByCollection: Record<string, string>;
}

async function listTenantR2Keys(tenantId: string): Promise<string[]> {
  const cfg = getR2Config();
  if (!cfg.isConfigured) return [];
  const prefix = `tenants/${tenantId}/`;
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });

  const keys: string[] = [];
  let continuationToken: string | undefined;
  do {
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: cfg.bucketName,
        Prefix: prefix,
        ContinuationToken: continuationToken,
        MaxKeys: 1000,
      })
    );
    for (const item of res.Contents || []) {
      if (item.Key) keys.push(item.Key);
    }
    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken && keys.length < 50_000);

  return keys;
}

/**
 * Exports all tenant-scoped MongoDB documents as sanitized NDJSON plus the
 * `tenants/{tenantId}/` R2 object inventory for enterprise offboarding or Pool-to-Silo migration.
 * Never exports other tenants' data or raw Tenant secrets.
 */
export async function exportTenantDataArchive(
  tenantId: string,
  options?: { includeR2Listing?: boolean }
): Promise<TenantDataExportBundle> {
  if (!mongoose.Types.ObjectId.isValid(tenantId)) {
    throw new Error('Invalid tenantId for export.');
  }

  const tObjId = new mongoose.Types.ObjectId(tenantId);
  const tStr = tObjId.toString();
  const tenantDoc: any = await Tenant.findById(tObjId).lean();
  if (!tenantDoc) {
    throw new Error('Tenant not found.');
  }

  const sanitizedTenant = sanitizeTenantForCache(tenantDoc);

  const objectIdScope = { tenantId: tObjId };
  const stringOrObjScope = { tenantId: { $in: [tStr, tObjId] } };

  const collectionQueries: Array<[string, Promise<any[]>]> = [
    ['tenants', Promise.resolve([sanitizedTenant])],
    ['customers', Customer.find(objectIdScope).lean()],
    ['messages', Message.find(objectIdScope).lean()],
    ['scheduledMessages', ScheduledMessage.find(objectIdScope).lean()],
    ['broadcastCampaigns', BroadcastCampaign.find(objectIdScope).lean()],
    ['workflows', Workflow.find(objectIdScope).lean()],
    ['workflowRuns', WorkflowRun.find(objectIdScope).lean()],
    ['walletTransactions', WalletTransaction.find(objectIdScope).lean()],
    ['salonClients', SalonClient.find(stringOrObjScope).lean()],
    ['salonAppointments', SalonAppointment.find(stringOrObjScope).lean()],
    ['salonInvoices', SalonInvoice.find(stringOrObjScope).lean()],
    ['salonAttendances', SalonAttendance.find(stringOrObjScope).lean()],
    ['salonCoupons', SalonCoupon.find(stringOrObjScope).lean()],
    ['salonFormTemplates', SalonFormTemplate.find(stringOrObjScope).lean()],
    ['salonFormSubmissions', SalonFormSubmission.find(stringOrObjScope).lean()],
    ['salonExpenses', SalonExpense.find(stringOrObjScope).lean()],
    ['salonInventoryBatches', SalonInventoryBatch.find(stringOrObjScope).lean()],
    ['salonInventorySettings', SalonInventorySettings.find(stringOrObjScope).lean()],
    ['salonPackageTemplates', SalonPackageTemplate.find(stringOrObjScope).lean()],
    ['salonPayrolls', SalonPayroll.find(stringOrObjScope).lean()],
    ['salonProducts', SalonProduct.find(stringOrObjScope).lean()],
    ['salonPurchaseOrders', SalonPurchaseOrder.find(stringOrObjScope).lean()],
    ['salonServices', SalonService.find(stringOrObjScope).lean()],
    ['salonSettings', SalonSettings.find(stringOrObjScope).lean()],
    ['salonStaff', SalonStaff.find(stringOrObjScope).lean()],
    ['salonStockAudits', SalonStockAudit.find(stringOrObjScope).lean()],
    ['salonStockMovements', SalonStockMovement.find(stringOrObjScope).lean()],
    ['salonSuppliers', SalonSupplier.find(stringOrObjScope).lean()],
    ['salonWaitlists', SalonWaitlist.find(stringOrObjScope).lean()],
    ['salonCashShifts', SalonCashShift.find(stringOrObjScope).lean()],
    ['salonGiftCards', SalonGiftCard.find(stringOrObjScope).lean()],
    ['customerUnmaskAudits', CustomerUnmaskAudit.find(objectIdScope).lean()],
    ['dentalAppointments', DentalAppointment.find(stringOrObjScope).lean()],
    ['dentalInvoices', DentalInvoice.find(stringOrObjScope).lean()],
    ['realEstateLeads', RealEstateLead.find(stringOrObjScope).lean()],
    ['realEstateProperties', RealEstateProperty.find(stringOrObjScope).lean()],
  ];

  const resolved = await Promise.all(
    collectionQueries.map(async ([name, promise]) => [name, await promise] as const)
  );

  const counts: Record<string, number> = {};
  const ndjsonByCollection: Record<string, string> = {};

  for (const [name, docs] of resolved) {
    counts[name] = docs.length;
    ndjsonByCollection[name] = docs.map((d) => JSON.stringify(d)).join('\n');
  }

  const r2ObjectKeys =
    options?.includeR2Listing === false ? [] : await listTenantR2Keys(tStr).catch(() => []);

  return {
    manifest: {
      exportedAt: new Date().toISOString(),
      tenantId: tStr,
      tenantSlug: tenantDoc.slug,
      tenantName: tenantDoc.name,
      collections: counts,
      r2Prefix: `tenants/${tStr}/`,
      r2ObjectKeys,
    },
    ndjsonByCollection,
  };
}
