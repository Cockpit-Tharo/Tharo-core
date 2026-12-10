import mongoose, { Connection } from 'mongoose';
import Tenant from '../tenant/Tenant';

const siloConnections = new Map<string, Connection>();

/**
 * Pool-to-Silo Tenant DB Registry Hook:
 * - Defaults cleanly to the shared MongoDB Atlas connection (`mongoose.connection`) on Stage 0–2.
 * - When an enterprise tenant has `dbClusterUriKey` provisioned (e.g. `SILO_MONGO_URI_ACME`),
 *   lazily resolves and caches a dedicated Mongoose connection without rewriting any route queries.
 */
export async function getTenantDb(tenantId?: string | null): Promise<Connection> {
  if (!tenantId || !mongoose.Types.ObjectId.isValid(String(tenantId))) {
    return mongoose.connection;
  }

  try {
    const tenant: any = await Tenant.findById(tenantId)
      .select('dbClusterUriKey')
      .lean();
    const envKey = String(tenant?.dbClusterUriKey || '').trim();
    if (!envKey) {
      return mongoose.connection;
    }

    const dedicatedUri = (process.env[envKey] || '').trim();
    if (!dedicatedUri) {
      console.warn(`[TenantDbRegistry] Env key "${envKey}" for tenant ${tenantId} is unset; using shared pool.`);
      return mongoose.connection;
    }

    const existing = siloConnections.get(envKey);
    if (existing && existing.readyState === 1) {
      return existing;
    }

    const conn = await mongoose
      .createConnection(dedicatedUri, {
        maxPoolSize: Math.max(2, Number(process.env.SILO_MONGO_MAX_POOL_SIZE || 10)),
        serverSelectionTimeoutMS: 8000,
      })
      .asPromise();

    siloConnections.set(envKey, conn);
    return conn;
  } catch (err: any) {
    console.warn(`[TenantDbRegistry] Lookup failed for tenant ${tenantId}; falling back to shared pool:`, err?.message || err);
    return mongoose.connection;
  }
}

/**
 * Gracefully closes all dedicated silo connections during SIGTERM shutdown.
 */
export async function closeAllTenantSiloDbs(): Promise<void> {
  const entries = Array.from(siloConnections.entries());
  siloConnections.clear();
  for (const [, conn] of entries) {
    await conn.close().catch(() => {});
  }
}
