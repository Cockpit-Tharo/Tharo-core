import { Schema, Query, Aggregate } from 'mongoose';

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
  'distinct',
] as const;

function hasTenantIdFilter(filter: unknown): boolean {
  if (!filter || typeof filter !== 'object') return false;
  const f = filter as Record<string, unknown>;
  if (f.tenantId !== undefined && f.tenantId !== null && f.tenantId !== '') {
    return true;
  }
  if (Array.isArray(f.$and)) {
    return f.$and.some((clause) => hasTenantIdFilter(clause));
  }
  return false;
}

/**
 * Mongoose plugin that enforces `tenantId` presence on tenant-scoped queries,
 * `distinct`, and `aggregate` pipelines unless `{ controlPlaneBypass: true }`
 * is explicitly supplied in query/aggregate options.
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
      if (!hasTenantIdFilter(filter)) {
        return next(
          new Error(
            `[TenantQueryPlugin] Missing required tenantId filter on ${this.model?.modelName || 'Model'}.${hook}().`
          )
        );
      }
      return next();
    });
  }

  schema.pre('aggregate', function (this: Aggregate<any>, next) {
    const opts = ((this as any).options || {}) as Record<string, unknown>;
    if (opts[CONTROL_PLANE_BYPASS_OPTION] === true) {
      return next();
    }
    const pipeline = typeof this.pipeline === 'function' ? this.pipeline() : [];
    const firstStage = Array.isArray(pipeline) && pipeline.length > 0 ? pipeline[0] : null;
    const matchFilter =
      firstStage && typeof firstStage === 'object' && '$match' in firstStage
        ? ((firstStage as { $match?: Record<string, unknown> }).$match ?? null)
        : null;
    if (!matchFilter || !hasTenantIdFilter(matchFilter)) {
      return next(
        new Error(
          `[TenantQueryPlugin] Missing required leading $match tenantId filter on ${(this as any)._model?.modelName || 'Model'}.aggregate().`
        )
      );
    }
    return next();
  });
}
