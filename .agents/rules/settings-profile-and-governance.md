---
trigger: model_decision
description: Far-Left 52px UtilityRail, Two-Stage Floating UtilitySidePanels (260ms hover-arming & 18px submenuCorridor), UserProfileModal Control Centre (860px Profile / 940px Settings w/ 256px sidebar, 12 tabs, 3 groups, 27 search anchors), Vertical Policy Governance Panels & honest [Coming Soon] disabled controls, TOTP 2FA QR/re-auth, and /login, /accept-invite, /onboarding flows.
---

# Settings, Profile and Governance

> **Section:** Shell, Preferences & Identity
> **Platforms / Scope:** Universal Tharo OS Core (`UtilityRail.tsx`, `UtilitySidePanels.tsx`, `UserProfileModal.tsx`, `settingsCatalog.ts`, `TotpTwoFactorPanel.tsx`, `profile/<vertical>/*`, `/login`, `/accept-invite`, `/onboarding`)

Far-left stationary `52px` Utility Rail, Two-Stage Floating Liquid Glass Side Popovers, the `860px`/`940px` Left-Anchored Profile & Settings Control Centre (`12` sections across `3` groups), modular Vertical Governance Policy Panels with honest `[Coming Soon]` badges, TOTP 2FA, and public auth/onboarding routes.

---

## 1. Stationary Utility Rail (`UtilityRail.tsx`, `52px`) & Side Popovers (`UtilitySidePanels.tsx`)

- **52px Rail (`hidden lg:flex w-[52px] h-full py-2.5 justify-between z-[45]`, `.utilityRailLight/Dark`):**
  - **Top Stack (`gap-1.5`):** `Go Back` (`w-8 h-8 rounded-xl`) + Operator Avatar (`w-9 h-9 rounded-full`, **`bg-[#008069] text-white`** when Profile popover active; `2px` presence ring `ring-emerald-500/70` / `ring-amber-500/70` / `ring-rose-500/70` with **NO corner dot**).
  - **Bottom Stack (`gap-1.5`):** `Edit Widgets` (`LayoutGrid`), `Appearance` (**`<Moon className="text-blue-400" />`** in Dark Mode / **`<Sun className="text-amber-500" />`** in Light Mode -> triggers W3C `650ms` desktop wipe), `Settings` (`w-9 h-9`, active uses `bg-slate-900/10` light / `dark:bg-white/15` dark).
  - **Capsule Rail Tooltips (`.railItem`):** Each control sets `data-no-tahoe-pill="true"` and renders rounded pill `.railTooltipPillLight/Dark` (`left: calc(100% + 10px)`, `border-radius: 9999px`, `padding: 5px 12px`, `font-size: 12px`, `z-index: 60`, `140ms` opacity fade).
- **Two-Stage Side Popovers (`left-[60px] z-50`, `.sidePopoverLight/Dark` `0.92` opacity `blur(36px) saturate(180%) rounded-[22px]`, `POPOVER_SPRING 460/38/0.8`):**
  - **Profile Popover (`top-3 w-[280px]`):** Authenticated name/role (never hardcoded personal demo personas in real workspaces), `[Branch/Location]` indicator, Operator Availability (`Online | Offline` in simplified health/wellness verticals; `Online | In-Office | Away | Offline` elsewhere), `Edit Personal Profile`, `Sign Out`.
  - **Two-Stage Settings Popover (`bottom-3 flex items-end gap-2`):** Stage 1 (`w-[272px]`) arms hover triggers after **`260ms`** (`hoverArmedRef`) to prevent accidental menu flash. Stage 2 (`w-[308px] max-h-[min(520px,calc(100dvh-2rem))]`) bridges the `8px` gap via **`18px` invisible `.submenuCorridor::before` (`left: -14px`)**, covering **Workspace Settings (12 sections)**, **Switch Locations**, **Switch OS (5 verticals incl. `wedding_os`)**, **Demo & Simulation** (strictly dev/demo gated), **Language**, and **Audit Logs**.

---

## 2. Profile & Settings Control Centre (`UserProfileModal.tsx` & `settingsCatalog.ts`)

Anchored flush beside the `52px` rail (`lg:left-[60px] top-3 bottom-3 rounded-[24px] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl`), mobile `left-3 right-3 z-[120]` with safe-area + `--keyboard-inset` offsets over `bg-black/[0.20] dark:bg-black/[0.38]`.

- **Two Container Widths:**
  - `mode="profile"` (**`lg:w-[min(860px,calc(100vw-76px))]`**): Personal profile form (`/api/agents/me`) + unsaved-changes discard `TahoeConfirmPopover`.
  - `mode="settings"` (**`lg:w-[min(940px,calc(100vw-76px))]`**): Persistent **`md:w-[256px]` left navigation rail** (`bg-[#eef1f6]/65 dark:bg-[#14161c]/85`), `data-testid="settings-sidebar-search"` deep anchor search (`[data-settings-anchor="<anchorId>"]`), Role badge, and Operator Availability switch.
- **Canonical `12`-Section / `3`-Group / `27`-Anchor Catalog (`settingsCatalog.ts`):**
  1. **Team & Locations:** Organization & Branches (`GET/POST/PUT /api/tenants/:slug`), Roles & 7-action RBAC Matrix (`/api/team/invites`, `/members`), Operating Hours & Holidays (+ vertical Booking Safety panel), Commissions & Payroll (+ vertical Commission/Payroll panel).
  2. **AI & Messaging:** AI Receptionist & Brain Test (`POST .../test-ai-brain`), BYOK AI Keys (`setup | playground | usage` via `/api/ai/*`), Integrations (Meta Embedded Signup v5, CoEx `15/s`, Routing Card, `/api/v1` API keys, HMAC Webhooks + quiet hours & 8 template slugs).
  3. **Billing, Tax & Security:** Payments, Vault & GST (Password/TOTP 15m Payment Vault lock + 6 gateways: UPI/Cashfree/Razorpay/PhonePe/PayU/Stripe + Bank settlement + GST slabs `0/5/12/18/28` & Anti-Theft rules), Loyalty & Inventory Policy, Subscription & 3-tab Wallets (`ai | calling | meta`, pool allocate/reclaim, Plivo DID, Meta Spend Sync), Security & Privacy (`TotpTwoFactorPanel`, Sessions `/api/auth/sessions`, CIDR allowlist `/api/auth/security-policy`, White-Label & Support Access Audit), Help & Support (`7` ticket categories).

---

## 3. Modular Vertical Governance & Honest `[Coming Soon]` Rule

- Mount domain-specific rule cards inside modular components under `web/src/components/profile/<vertical>/` (using recessed Tahoe inputs, `Select`/`TimePicker`, `text-base sm:text-sm` mobile anti-zoom, and explicit `"Save Changes"` + toast feedback) rather than bloating `UserProfileModal.tsx`.
- Merge server-side via `DEFAULT_POLICY <- Tenant.settings.policy <- BranchSettings.policy` (`GET/PUT /api/tenants/:slug/settings`).
- **Honest Deferred Controls Contract:** Backend returns `unimplementedPolicyKeys[]` (`unimplementedSalonPolicyKeys`). Any control listed in that array MUST render a subtle inline `<ComingSoonBadge />` and `disabled` attribute so **100% of enabled controls enforce cleanly at runtime**. *(Reference benchmark: Salon OS governs 63 policy fields across 7 panels, 46 live-enforced and 17 honestly deferred incl. tipping UI, `autoBufferMinutes`, deposits, `pointsExpiryDays`, `backbarAutoDeductOn`, `autoDraftPoOnLowStock`, Pipo high-risk lock, and white-label controls.)*

---

## 4. TOTP 2FA, Login, Invite & Onboarding Flows

- **`TotpTwoFactorPanel.tsx`:** Renders local SVG QR (`generateQrMatrix`, zero external QR fetch) + Copy Secret via `POST /api/auth/2fa/enroll`, confirms 6 digits via `/verify`. When `twoFactorEnabled === true`, **Rotate Secret** & **Disable 2FA** prompt for `currentPassword` or `currentTotpCode` to satisfy backend `REAUTH_REQUIRED`.
- **`/login` (`web/src/app/login/page.tsx`):** Supports `login | register`. If `POST /api/auth/login` returns `401` with `requires2FA || code === 'TOTP_REQUIRED'`, keeps `email`/`password` intact (`readOnly`), reveals 6-digit `#login-totp` challenge (`one-time-code`) + `"Back / Change account"` link, and posts `{ email, password, totpCode }`. Sanitizes `?next=` with single-leading-slash relative path check `/^\/(?![/\\])/`.
- **`/accept-invite` (`web/src/app/accept-invite/page.tsx`):** Loads `/api/team/invites/token/:token`, ensures clean `/api/auth/switch-workspace` handoff before redirecting to vertical subdomain.
- **`/onboarding` (`web/src/app/onboarding/page.tsx`):** Auth-guarded workspace provisioning (`standard_pro` / `enterprise`) wired to `POST /api/saas/checkout` (Cashfree SDK) with order polling and seamless workspace launch.

---

## Related Guidelines

- [platform-shell-and-top-bar.md](./platform-shell-and-top-bar.md)
- [pipo-ai-drawer-and-system.md](./pipo-ai-drawer-and-system.md)
- [security-auth-and-rbac.md](./security-auth-and-rbac.md)
- [add-edit-view-drawers.md](./add-edit-view-drawers.md)
