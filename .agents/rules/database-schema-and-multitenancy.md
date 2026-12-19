---
trigger: model_decision
description: Multi-tenant database schema standards—core vs vertical models, Pool-to-Silo tenantDbRegistry, mandatory tenantQueryPlugin across queries & aggregates, partialFilterExpression unique indexes (NEVER sparse compound indexes), 18 verified TTLs, soft delete conventions, ACID withMongoTransaction, atomic boolean claims & conditional $inc guards.
---

# Database Schema and Multi-Tenancy

> **Section:** Data Modeling & Persistence
> **Platforms / Scope:** Universal Tharo OS Core (`kernel-os/src/core/auth/tenantQueryPlugin.ts`, `kernel-os/src/core/db/tenantDbRegistry.ts`, `kernel-os/src/core/wallet/walletService.ts`, Mongoose core & vertical schemas)

Multi-tenant schema isolation rules, connection pool/silo registry, mandatory `tenantQueryPlugin` query hooks, non-sparse partial unique indexing, TTL retention catalog, soft-delete conventions, and ACID/atomic idempotency patterns.

---

## 1. Core vs. Vertical Separation & Connection Silos

- **Strict Directory Partitioning:** Domain-agnostic primitives (`Tenant`, `User`, `UserSession`, `Membership`, `Invite`, `Customer`, `Message`, `MetaTemplate`, `Workflow`, `BroadcastCampaign`, `ScheduledMessage`, `WorkspaceRole`, `SlotReservation`, `WalletTransaction`, `Pipo*`, `Webhook*`, `SystemEventLog`) live in `core/`. Industry entities live strictly inside `models/<vertical>/`. Never embed vertical nouns inside `core/`.
- **Pool-to-Silo Registry (`tenantDbRegistry.ts` & Mongoose Pool):** Default pool uses `maxPoolSize: 15`, `minPoolSize: 2`, `readPreference: 'secondaryPreferred'`. Dedicated enterprise tenants (`Tenant.dbClusterUriKey`) lazily open cached isolated connections cleanly drained on `SIGTERM`.
- **Mandatory `tenantQueryPlugin` (`tenantQueryPlugin.ts`):**
  - Attaches pre-hooks across 10 query methods (`find`, `findOne`, `findOneAndUpdate`, `findOneAndDelete`, `updateOne`, `updateMany`, `deleteOne`, `deleteMany`, `countDocuments`, `distinct`) AND `aggregate` (requiring leading `$match` containing `tenantId`).
  - Throws immediately if `tenantId` filter is absent unless `{ controlPlaneBypass: true }` is passed explicitly for platform admin/webhook lookups.

---

## 2. Partial Unique Indexes & Delete Conventions

- **NEVER Use `sparse: true` on Compound Unique Indexes (Commit `dded44b` / `5085bc7`):**
  - In MongoDB, compound `{ tenantId: 1, optionalField: 1 }` with `sparse: true` still indexes documents where `optionalField` is missing/null as long as `tenantId` exists—causing `E11000` duplicate-key crashes on multiple empty values!
  - ALWAYS use explicit **`partialFilterExpression`**:
    ```ts
    schema.index(
      { tenantId: 1, phone: 1 },
      { unique: true, partialFilterExpression: { phone: { $type: 'string', $gt: '' } } }
    );
    ```
  - Enforce `pre('validate')` identity guards on `Customer` requiring at least one identifier (`phone | bsuid | instagramScopedId | email`).
- **Delete Semantics:**
  - **Soft Delete (`isDeleted: true, deletedAt: new Date()`):** Communication & CRM audit entities (`Customer`, `Message` [30d TTL on `deletedAt`], `WhatsAppGroup`).
  - **Soft Deactivate (`isActive: false`):** Master catalog & `[Staff/Agent]` / `[Branch/Location]` configs so historical invoices remain joinable.
  - **Scoped Transactional Removal (`findOneAndDelete({ _id, tenantId })`):** Operational queue entries or draft templates (paired with parent side-effect reversal where already linked).

---

## 3. Verified TTL Indexes & Idempotent Concurrency Primitives

| Model(s) | TTL Field | Retention |
|---|---|---|
| `PipoSession`, `ShortLink`, `SaasCheckoutOrder`, `HqSession` / `UserSession` (`expiresAt`) | `expiresAt` | `0s` |
| `PipoStagedAction` | `expiresAt` | `3600s` (`+1h`) |
| `SlotReservation` | `holdExpiresAt` | `7200s` (`2h`) |
| `WebhookDeadLetter` / `UserSession` (`revokedAt`) / `WebhookInbox` / `ConversationSession` | `createdAt` / `revokedAt` / `expiresAt` | `7d` / `7d` / `14d` / `14d` |
| `Invite`, `ScheduledMessage` (`executedAt`), `WorkflowRun` (`completedAt`), `Message` (`deletedAt`), `SystemEventLog` | field | `30d` (or `LOG_RETENTION_DAYS`) |
| `AiUsageLog`, `PipoAuditLog` / `DentalAuditLog` / `MetaDataDeletionRequest`, `UnmaskAuditLog`, `CustomerUnmaskAudit` | `createdAt` | `90d` / `180d` / `365d` |

- **`withMongoTransaction` (`walletService.ts:121`):** Uses ACID replica-set sessions (`readPreference: 'primary'`, `readConcern: 'snapshot'`, `writeConcern: 'majority'`), degrading gracefully on standalone dev instances via atomic single-document conditional updates.
- **Atomic Boolean Claim Flags:** Claim multi-step side effects exactly once via `findOneAndUpdate({ _id, tenantId, <flag>: { $ne: true } }, { $set: { <flag>: true } })` (`inventoryDeducted`, `crmSettled`, `packagesProvisioned`, `inventoryRestockedOnRefund`, `completionProcessed`, `backbarDeducted`, `metaPricing.recordedAt`, `WebhookInbox` `pending -> processing` lock w/ 5m stale recovery).
- **Atomic Conditional `$inc` Guards:** **Never** debit financial balances, AI credits, usage counters, or inventory quantities via read-modify-save. Always execute atomic `findOneAndUpdate({ ..., balanceField: { $gte: amt } }, { $inc: { balanceField: -amt } })` (matching Wallet Ledger, Dual-Bucket Credits via positional `$elemMatch`, Gift Cards w/ `redemptions.invoiceId: { $ne }`, and Coupons w/ `$expr: { $lt: [usedCount, totalMaxUses] }`).

> **Current Code Note:** Audits identified concrete DB hardening gaps in existing code that future vertical modules must NOT repeat: (1) `tenantQueryPlugin` is missing on Dental (`22`), Real Estate (`24`), and `14` core models (`SlotReservation`, `AiUsageLog`, `WorkflowRun`, `SaasCheckoutOrder`, `DeveloperCredential`, `TenantDailyCogs`, `UnmaskAuditLog`, `CustomAttributeSchema`, `Pipo*`, `ConversationSession`, `WalletTransaction`, `Webhook*`); (2) `SalonClient.phone`, `SalonCoupon.code`, `SalonExpense.expenseId`, and `SalonProduct.sku` currently lack `unique: true` constraints; (3) `buildSalonFilter` / `LEGACY_BRANCH_ID_MAP` hardcode `'main'`/`calicut`/`kochi`/`bangalore` aliases; (4) Loyalty adjust/redeem (`salonRouter.ts:12535-12626`) and client wallet deduction (`salonInvoiceSettlement.ts:259`) use non-atomic read-modify-save instead of conditional `$inc`.

---

## Related Guidelines

- [backend-architecture-and-api.md](./backend-architecture-and-api.md)
- [security-auth-and-rbac.md](./security-auth-and-rbac.md)
- [business-logic-and-calculation-engine.md](./business-logic-and-calculation-engine.md)
- [integrations-webhooks-and-ai-backend.md](./integrations-webhooks-and-ai-backend.md)
