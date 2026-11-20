import mongoose from 'mongoose';
import { Request } from 'express';
import SystemEventLog, { LogLevel, LogCategory, ISystemEventLog } from './SystemEventLog';
import { redactSensitiveData, maskPhoneNumber } from './sanitizer';
import { translateErrorToResolution, IResolvedErrorData } from './errorTaxonomy';

export interface LogMajorEventOptions {
  level: LogLevel;
  category: LogCategory;
  vertical?: 'dental' | 'salon' | 'developer_os' | 'broker_os' | 'real_estate' | 'core';
  action: string;
  summary: string;
  tenantId?: string | mongoose.Types.ObjectId | null;
  tenantSlug?: string;
  actor?: {
    userId?: string | mongoose.Types.ObjectId;
    name?: string;
    email?: string;
    role?: string;
    ipAddress?: string;
    userAgent?: string;
  };
  target?: {
    type: string;
    id: string;
    name?: string;
  };
  details?: Record<string, any>;
  error?: any;
  req?: Request;
  durationMs?: number;
  source?: string;
}

class SystemLogService {
  private ringBuffer: any[] = [];
  private readonly maxBufferSize = 250;
  private isFlushing = false;

  constructor() {
    // Monitor Mongoose connection state transitions to flush buffered events
    mongoose.connection.on('connected', () => {
      this.flushRingBuffer();
    });
  }

  /**
   * Main logging method. Non-blocking and resilient to database state.
   */
  public logMajorEvent(options: LogMajorEventOptions): void {
    try {
      const {
        level,
        category,
        action,
        summary,
        tenantId,
        tenantSlug,
        actor,
        target,
        details = {},
        error,
        req,
        durationMs,
        source = 'kernel-os'
      } = options;

      // Extract client network info if express request object is supplied
      const ipAddress = actor?.ipAddress || (req ? (req.headers['x-forwarded-for'] as string || req.socket.remoteAddress || '') : undefined);
      const userAgent = actor?.userAgent || (req ? req.headers['user-agent'] : undefined);
      const reqUser = (req as any)?.user;

      const actorData = {
        userId: actor?.userId || (reqUser?.userId ? new mongoose.Types.ObjectId(reqUser.userId) : undefined),
        name: actor?.name || reqUser?.name,
        email: actor?.email || reqUser?.email,
        role: actor?.role || reqUser?.role,
        ipAddress: ipAddress ? ipAddress.split(',')[0].trim() : undefined,
        userAgent
      };

      // Shard routing tag: tenant string or GLOBAL_CLUSTER
      const shardTag = tenantId ? tenantId.toString() : 'GLOBAL_CLUSTER';

      // Error translation & client resolution playbook
      let errorDiagnostics: IResolvedErrorData | undefined;
      if (error) {
        errorDiagnostics = translateErrorToResolution(error, {
          action,
          tenantSlug
        });
      }

      // ── 1. RENDER STDOUT OUTPUT (WITH SOURCE-LEVEL REDACTION) ───────────────
      const safeSummary = typeof summary === 'string' ? summary : String(summary);
      const tenantTag = tenantSlug ? ` [Tenant: ${tenantSlug}]` : (tenantId ? ` [TenantId: ${tenantId}]` : '');
      const actorTag = actorData.email ? ` (by ${actorData.email})` : '';
      const resolvedTitle = errorDiagnostics ? ` -> ${errorDiagnostics.clientResolution.friendlyTitle} (${errorDiagnostics.clientResolution.incidentReferenceCode})` : '';

      // Redacted console log for Render/Terminal visibility
      const consoleMsg = `[SYSTEM_LOG][${level}][${category}] ${action}: ${safeSummary}${resolvedTitle}${tenantTag}${actorTag}`;
      if (level === 'ERROR') {
        console.error(consoleMsg);
      } else if (level === 'WARN') {
        console.warn(consoleMsg);
      } else {
        console.log(consoleMsg);
      }

      const resolvedVertical = options.vertical || (
        category === 'CLINICAL' ? 'dental' :
        category === 'SALON' ? 'salon' :
        category === 'REAL_ESTATE' ? 'real_estate' :
        'core'
      );

      // ── 2. DATABASE PERSISTENCE (NON-BLOCKING WITH BUFFER FALLBACK) ─────────
      const logDoc = {
        timestamp: new Date(),
        level,
        category,
        vertical: resolvedVertical,
        action,
        summary: safeSummary,
        tenantId: tenantId ? (typeof tenantId === 'string' ? new mongoose.Types.ObjectId(tenantId) : tenantId) : null,
        tenantSlug: tenantSlug || null,
        shardTag,
        actor: actorData,
        target,
        details: redactSensitiveData(details),
        errorDetails: errorDiagnostics?.technical || null,
        clientResolution: errorDiagnostics?.clientResolution || null,
        source,
        durationMs
      };

      if (mongoose.connection.readyState === 1) {
        SystemEventLog.create(logDoc).catch((dbErr) => {
          console.warn(`[SystemLogService Warning] Async DB insert deferred: ${dbErr.message}`);
          this.enqueueToBuffer(logDoc);
        });
      } else {
        // Enqueue into ring buffer if MongoDB is reconnecting
        this.enqueueToBuffer(logDoc);
      }
    } catch (unexpectedErr: any) {
      // Logging engine must NEVER crash the parent process
      console.error('[SystemLogService Internal Exception]', unexpectedErr.message);
    }
  }

  private enqueueToBuffer(doc: any): void {
    if (this.ringBuffer.length >= this.maxBufferSize) {
      this.ringBuffer.shift(); // Evict oldest log to maintain bounded memory
    }
    this.ringBuffer.push(doc);
  }

  private async flushRingBuffer(): Promise<void> {
    if (this.isFlushing || this.ringBuffer.length === 0 || mongoose.connection.readyState !== 1) return;
    this.isFlushing = true;
    try {
      const batch = [...this.ringBuffer];
      this.ringBuffer = [];
      await SystemEventLog.insertMany(batch, { ordered: false });
    } catch (err: any) {
      console.warn(`[SystemLogService Warning] Buffer flush partial error: ${err.message}`);
    } finally {
      this.isFlushing = false;
    }
  }

  // ── Convenience Helpers ───────────────────────────────────────────────────

  public logInfo(category: LogCategory, action: string, summary: string, options?: Partial<LogMajorEventOptions>): void {
    this.logMajorEvent({ level: 'INFO', category, action, summary, ...options });
  }

  public logWarn(category: LogCategory, action: string, summary: string, options?: Partial<LogMajorEventOptions>): void {
    this.logMajorEvent({ level: 'WARN', category, action, summary, ...options });
  }

  public logError(category: LogCategory, action: string, summary: string, error: any, options?: Partial<LogMajorEventOptions>): void {
    this.logMajorEvent({ level: 'ERROR', category, action, summary, error, ...options });
  }

  public logSecurity(category: LogCategory, action: string, summary: string, options?: Partial<LogMajorEventOptions>): void {
    this.logMajorEvent({ level: 'SECURITY', category, action, summary, ...options });
  }
}

export const systemLogService = new SystemLogService();
export default systemLogService;

