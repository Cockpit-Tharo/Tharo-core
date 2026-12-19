---
trigger: model_decision
description: Zero-trust Auth/JWT lifecycle, Owner HQ control-plane isolation, RFC 6238 TOTP 2FA w/ REAUTH_REQUIRED, 15m Payment Vault lock, server-verified RoleGuard (zero localStorage trust), enforceTenantScope & branch kill-switch, JIT support PII masking, AES-256-GCM, 7-gateway webhook HMAC matrix, pinned-IP SSRF defense, XSS/CSV neutralization, and anti-theft guardrails.
---

# Security, Auth and RBAC

> **Section:** Application Security & Anti-Theft
> **Platforms / Scope:** Universal Tharo OS Core (`core/auth/*`, `core/hq/*`, `core/security/*`, `core/logging/*`, `paymentsRouter.ts`, `web/src/components/auth/RoleGuard.tsx`, `web/src/lib/{api,sanitizeUrl,sanitizeCsv}.ts`)

End-to-end authentication, Owner HQ isolation, RFC 6238 TOTP 2FA, Payment Vault locks, server-verified RBAC, tenant/branch multi-tenancy isolation, JIT impersonation PII redaction, cryptography, webhook HMAC verification, pinned-IP SSRF defense, injection escaping, and operational anti-theft controls.

---

## 1. Authentication, HQ Isolation, TOTP 2FA & Payment Vault Lock

- **Credentials & JWT Lifecycle (`authService.ts`, `authRouter.ts`):**
  - `bcrypt` cost **`12`**; unknown login emails run `200–300ms` constant-time `bcryptDelay`.
  - Pinned **`HS256`** JWTs (`15m` access, `7d` refresh; prod aborts startup if default secrets remain).
  - Refresh cookie: `httpOnly: true`, `secure: isProd`, `sameSite: 'lax'`, `domain: '.tharo.tech'` (prod). `POST /api/auth/refresh` verifies SHA-256 hash against `User.refreshTokenHash` (`select: false`); mismatch triggers **stolen-token invalidation** across sessions. Password change revokes all sessions.
  - `requireAuth` checks active `UserSession` + 45s LRU (`User.isActive`, `Tenant.active`, `securityPolicy.enforceIpAllowlist` CIDR), failing **closed (`503`)** on DB error.
- **Owner HQ Control Plane (`hqAuthMiddleware.ts`):** Separate `HQ_JWT_SECRET` (asserted `!==` access/refresh secrets), `2h` expiry (`iss: 'tharo-hq-auth'`, `aud: 'tharo-hq'`, `PLATFORM_OWNER`, `totpVerified: true`), `HQ_ALLOWED_CIDRS`, `HqSession` verification (`503` fail-closed), host-only cookie `tharo_hq_token` (`sameSite: 'strict'`, `path: '/api/hq'`).
- **TOTP 2FA (`totpService.ts`):** RFC 6238 SHA-1 160-bit Base32 encrypted via AES-256-GCM in `User.totpSecretEnc` (`select: false`), `±1` step `timingSafeEqual`. `POST /api/auth/2fa/enroll` blocks secret rotation with `403 REAUTH_REQUIRED` if 2FA is active unless `currentPassword` or `currentTotpCode` is verified. `/login` challenges with `401 TOTP_REQUIRED`.
- **15-Minute Payment Vault Lock (`paymentsRouter.ts`):** Gateway config mutations fail with `423 VAULT_LOCKED` until an admin verifies password/TOTP at `POST .../vault/unlock`, opening a 15-minute write window + `PAYMENT_VAULT_UNLOCKED` audit log.

---

## 2. Zero-Trust RBAC, Isolation, JIT Impersonation & Instant Revocation

- **Frontend Verified Role (`RoleGuard.tsx`, `api.ts`):** **Zero `localStorage['tharo_user_role']` trust.** Subscribes via `useSyncExternalStore` strictly to server-verified `verifiedSessionRole` from `GET /api/auth/workspaces`, defaulting unknown states to least-privilege **`VIEWER`**. Wraps all financial/destructive CTAs & WABA Template Clone.
- **Backend Multi-Tenancy Stack:** `enforceTenantScope` (`403 TENANT_ACCESS_DENIED`) -> `rejectViewerMutations` (`403 VIEWER_READ_ONLY`) -> `tenantQueryPlugin` -> Branch Guard (45s LRU, `403 BRANCH_ACCESS_DENIED`, fail-closed `500`) -> Anti-escalation (`403 PRIVILEGE_ESCALATION_BLOCKED` on `PROTECTED_ADMIN_MODULES/PRIVILEGES`, loop-free reporting tree).
- **Instant Staff Kill Switch:** Deactivating staff or revoking invites atomically revokes `Membership`, revokes all `UserSession`s, kills live SSE streams (`terminateUserTenantStreams`), invalidates `authStatusCache`, and unbinds CoEx channel state.
- **JIT Support Impersonation (`supportImpersonationMiddleware.ts`):** Checks non-revoked `SupportAccessRequest` (fail-closed `401`), enforces `READ_ONLY`, logs every request, and sanitizes `res.json` to strip secrets (`accessToken`, `passwordHash`, `secretKey`, `totpSecretEnc`) and mask PII/KYC/compensation (`[MASKED_SENSITIVE_FIELD]`).

---

## 3. Cryptography, Webhook HMAC Matrix, SSRF & Injection Hygiene

- **AES-256-GCM (`secretCrypto.ts`):** Envelope `enc:v1:<12B ivHex>:<16B tagHex>:<cipherHex>` encrypting Meta tokens, all 6 payment gateway secrets, telephony creds, and `bankDetails.accountNumberEnc` (prod requires `>=16`-char key).
- **Public Portal Tokens (`publicLinkToken.ts`):** HMAC-SHA256 `${scope}:${resourceId}:${tenantId}:${exp}` (`90d` TTL, `timingSafeEqual`). Prod requires valid token (`401`/`403`) and blocks unverified `/capture` (`403`).

| Source | Verification Header & Method | Replay / Extra Defense |
|---|---|---|
| **Meta (WA / IG / Ads / Calls)** | `X-Hub-Signature-256` (`sha256=<hex>`) over `rawBody` (`timingSafeEqual`) | `verify_token` + `WebhookInbox` dedup |
| **Cashfree PG** | Base64 HMAC-SHA256(`${x-webhook-timestamp}${rawBody}`) (`timingSafeEqual`) | `5m` drift check + `GET /orders/{id}` verify + Marker |
| **Razorpay / Stripe** | `x-razorpay-signature` hex / `stripe-signature` (`t=...,v1=...`, `5m` drift) | Payment signature match (`order\|payment`) |
| **PhonePe / PayU** | `X-VERIFY` `${sha256(base64+salt)}###idx` / SHA-512 reverse hash | Server status check |
| **Twilio / Plivo / Outbound** | `validateRequest` / `X-Plivo-Signature-V2` + nonce / `X-Tharo-Signature` | `safeHttpClient` signed delivery |

- **Pinned-IP SSRF Protection (`safeHttpClient.ts`):** Rejects localhost, `.local`, `.internal`, cloud metadata IPs, URL credentials, non-HTTPS (prod), and private/loopback/CGNAT/link-local/IPv4-mapped ranges; resolves all DNS IPs upfront and pins validated IP inside custom HTTP/HTTPS `Agent` (`maxRedirects: 0`, `10MB` cap, `safeFollowGet` max `5` hops).
- **XSS, Redirect, HTML Print & CSV Formula Escaping:**
  - `sanitizeHref` (`sanitizeUrl.ts`): permits only `http:`, `https:`, `mailto:`, `tel:`, `/`; blocks `javascript:`, `data:`. `/login` validates `?next=` via `/^\/(?![/\\])/`.
  - Print utilities escape every interpolated string via `escapeHtml`.
  - CSV exports MUST sanitize leading `[=+\-@\t\r]` cells via `'` prefixing (UTF-8 BOM) and respect `restrictCsvExportToAdmins` + `canExportCsv`.
- **Anti-Theft Operational Guardrails:** Role discount ceilings (`roleMaxDiscountPct`), server-authoritative catalog pricing unless manager override, mandatory refund reason (`>= 3` chars), Z-report cash shift variance alerts, and bulk phone unmask logging (`CustomerUnmaskAudit` `365d` TTL -> `security:bulk_unmask_alert` at `>= 5/hr`).

> **Current Code Note:** (1) `platformStatusMiddleware.ts:90` reads cookie `hq_sid` whereas `hqAuthMiddleware.ts:6` sets `tharo_hq_token` (cookie-based founder bypass mismatch). (2) `web/src/components/salon/inventory/inventoryHelpers.ts:454` lacks CSV formula escaping and client-side CSV downloads bypass server-side `restrictCsvExportToAdmins`; `sanitizeCsv.ts:1` misses leading `\t`/`\r`. Always route new exports through shared sanitized helpers (`[=+\-@\t\r]`) and server permission guards.

---

## Related Guidelines

- [backend-architecture-and-api.md](./backend-architecture-and-api.md)
- [database-schema-and-multitenancy.md](./database-schema-and-multitenancy.md)
- [settings-profile-and-governance.md](./settings-profile-and-governance.md)
- [integrations-webhooks-and-ai-backend.md](./integrations-webhooks-and-ai-backend.md)
