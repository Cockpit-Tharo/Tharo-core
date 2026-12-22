import mongoose, { Connection, Model, Schema } from 'mongoose';

function getWeddingDbName(): string {
  return (process.env.WEDDING_DB_NAME || 'tharo_wedding_os').trim() || 'tharo_wedding_os';
}

let dedicatedConn: Connection | null = null;
let dedicatedConnPromise: Promise<Connection> | null = null;
let isDedicatedPool = false;
const modelCache = new WeakMap<Connection, Map<string, Model<any>>>();

export function isWeddingDedicatedPool(): boolean {
  return isDedicatedPool;
}

export function hasConfiguredWeddingMongoUri(): boolean {
  return isValidExternalMongoUri(process.env.WEDDING_MONGO_URI);
}

export function getWeddingDbHealthStatus(): {
  connected: boolean;
  dedicatedPool: boolean;
  status: 'ok' | 'degraded';
} {
  const dedicatedPool = hasConfiguredWeddingMongoUri();
  const connected = dedicatedPool
    ? Boolean(dedicatedConn && isDedicatedPool && dedicatedConn.readyState === 1)
    : mongoose.connection.readyState === 1;
  return {
    connected,
    dedicatedPool,
    status: connected ? 'ok' : 'degraded',
  };
}

function isValidExternalMongoUri(uri?: string): uri is string {
  if (!uri) return false;
  const trimmed = uri.trim();
  if (!trimmed) return false;
  if (trimmed.includes('<username>') || trimmed.includes('<wedding_db_user>') || trimmed.includes('cluster0.abcde.mongodb.net')) {
    return false;
  }
  return trimmed.startsWith('mongodb://') || trimmed.startsWith('mongodb+srv://');
}

/**
 * Returns the isolated Wedding OS Mongoose connection (`tharo_wedding_os`).
 * - When `WEDDING_MONGO_URI` is configured (scoped Atlas user `wedding_os_svc` in production),
 *   opens a dedicated connection pool (maxPoolSize: 15, minPoolSize: 2).
 * - Otherwise, cleanly binds to logical DB `tharo_wedding_os` on the active Mongoose connection
 *   via `useDb(..., { useCache: true })`, enabling zero-config local dev & in-memory stress tests.
 */
export async function initWeddingConnection(explicitUri?: string): Promise<Connection> {
  if (dedicatedConn && dedicatedConn.readyState === 1) {
    return dedicatedConn;
  }

  const candidateUri = explicitUri || process.env.WEDDING_MONGO_URI;
  if (isValidExternalMongoUri(candidateUri)) {
    if (!dedicatedConnPromise) {
      dedicatedConnPromise = mongoose
        .createConnection(candidateUri, {
          dbName: getWeddingDbName(),
          maxPoolSize: 15,
          minPoolSize: 2,
          serverSelectionTimeoutMS: 5000,
          socketTimeoutMS: 45000,
        })
        .asPromise()
        .then((conn) => {
          dedicatedConn = conn;
          isDedicatedPool = true;
          return conn;
        })
        .catch((err) => {
          isDedicatedPool = false;
          dedicatedConnPromise = null;
          throw err;
        });
    }
    return dedicatedConnPromise;
  }

  if (mongoose.connection.readyState === 1) {
    dedicatedConn = mongoose.connection.useDb(getWeddingDbName(), { useCache: true });
    isDedicatedPool = false;
    return dedicatedConn;
  }

  throw new Error('Wedding OS database connection requested before MongoDB connected.');
}

/**
 * Synchronously resolves the current Wedding OS database handle (`tharo_wedding_os`).
 * Works both with dedicated `WEDDING_MONGO_URI` connections and `useDb` fallback.
 */
export function getWeddingConnection(): Connection {
  if (dedicatedConn) {
    return dedicatedConn;
  }
  const dbConn = mongoose.connection.useDb(getWeddingDbName(), { useCache: true });
  return dbConn;
}

/**
 * Resets cached connection state (primarily used in server shutdown and isolated test suites).
 */
export async function closeWeddingConnection(): Promise<void> {
  if (dedicatedConn && isDedicatedPool && dedicatedConn !== mongoose.connection) {
    await dedicatedConn.close();
  }
  dedicatedConn = null;
  dedicatedConnPromise = null;
  isDedicatedPool = false;
}

/**
 * Compiles or retrieves a cached Mongoose model strictly scoped to `tharo_wedding_os`.
 */
export function getWeddingModel<T>(
  modelName: string,
  schema: Schema<T>,
  collectionName?: string
): Model<T> {
  const conn = getWeddingConnection();
  let connMap = modelCache.get(conn);
  if (!connMap) {
    connMap = new Map<string, Model<any>>();
    modelCache.set(conn, connMap);
  }

  const existingCached = connMap.get(modelName);
  if (existingCached) {
    return existingCached as Model<T>;
  }

  if (conn.models[modelName]) {
    connMap.set(modelName, conn.models[modelName]);
    return conn.models[modelName] as Model<T>;
  }

  const compiled = conn.model<T>(modelName, schema, collectionName);
  connMap.set(modelName, compiled);
  return compiled;
}

export { getWeddingDbName };
export const WEDDING_DB_NAME = getWeddingDbName();
