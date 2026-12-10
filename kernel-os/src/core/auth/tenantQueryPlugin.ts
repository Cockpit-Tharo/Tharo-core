import { Schema, Query } from 'mongoose';

/**
 * Option key allowing verified platform control-plane operations (e.g. HQ rollups,
 * global cron sweeps) to explicitly opt out of per-tenant query scoping.
 */
export const CONTROL_PLANE_BYPASS_OPTION = 'controlPlaneBypass';

const SCOPED_QUERY_HOOKS = [
  'find',
  'findOne',
  'findOneAndUpdate',
  'findOneAndDelete',
  'updateOne',
  'updateMany',
  'deleteOne',
  'deleteMany',
  'countDocuments',
] as const;

/**
 * Mongoose plugin that enforces `tenantId` presence on tenant-scoped queries
 * unless `{ controlPlaneBypass: true }` is explicitly supplied in query options.
 */
export function tenantQueryPlugin(schema: Schema): void {
  if (!schema.path('tenantId')) {
    return;
  }

  for (const hook of SCOPED_QUERY_HOOKS) {
    schema.pre(hook as any, function (this: Query<any, any>, next) {
      const opts = (this.getOptions?.() || {}) as Record<string, unknown>;
      if (opts[CONTROL_PLANE_BYPASS_OPTION] === true) {
        return next();
      }
      const filter = (this.getFilter?.() || {}) as Record<string, unknown>;
      if (filter.tenantId === undefined || filter.tenantId === null || filter.tenantId === '') {
        return next(
          new Error(
            `[TenantQueryPlugin] Missing required tenantId filter on ${this.model?.modelName || 'Model'}.${hook}().`
          )
        );
      }
      return next();
    });
  }
}
