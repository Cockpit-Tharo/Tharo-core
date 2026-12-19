---
trigger: model_decision
description: Universal Add, Edit, View Dossier, and Operational Wizard drawer contracts across all Tharo OS verticals—4 canonical drawer archetypes, optional field clearing (clearFields + null), key={_id} reset rule, inline BarcodeScanner fallback for iOS Safari, RoleGuard gating, and public portal parity.
---

# Add, Edit & View Drawers

> **Section:** Overlays, Drawers & Domain Workflows
> **Platforms / Scope:** Universal Tharo OS Core (`SalonSplitInspector`, `SalonPagedForm`, all vertical Create/Edit/Dossier/Wizard panels & public portals)

Standardized domain-agnostic taxonomy and field/persistence contracts for every **Add**, **Edit**, **View Dossier**, **Multi-Phase Wizard**, and **Utility Modal** mounted inside `SplitInspector` across any Tharo OS vertical.

---

## 1. Four Canonical Drawer & Modal Archetypes

Every vertical workspace composes all user tasks using four standardized drawer patterns rather than inventing ad-hoc dialog shells:

### Archetype A — Add / Edit Operational Drawer (`PagedForm` in `SplitInspector`)
- **Geometry:** `standard` (`312/344px`) for standard entities (`[Client/Contact]`, `[Service/Item]`, `Product`, `Supplier`, `Expense`, `Waitlist`, `Promo Coupon`, `Gift Card`, `Form Template`, `Tax Bill`); `wide` (`336/372px`) for multi-line carts (`Multi-Service Booking`) or multi-page statutory onboarding (`Staff Profile`).
- **Behavior:**
  - Always pass **`key={editingEntity?._id || 'new'}`** (and `resetKey`) to `SplitInspector` / `PagedForm` so switching between entities or Create vs Edit never leaks stale field state.
  - Use CRM `[Client/Contact]` autocomplete whenever creating appointments, waitlist entries, direct bookings, or bills so records link via canonical `clientId`.
  - Provide optional Walk-in quick-fill helpers where applicable (keeping Date of Birth, Anniversary, Referral Source, Tax ID, and secondary metadata strictly optional so walk-in intake never blocks).
  - Use explicit toggle switches alongside catalog items for **`taxRate`** (`0|5|12|18|28`), **`taxInclusive`**, **`hsnSac`**, and **`onlineBookable`** so catalog config drives billing accuracy automatically.

### Archetype B — Read-Only Multi-Tab Entity 360 Dossier (`SplitInspector` Detail Mode)
- **Tabs & Layout:** Compact `SegmentedControl` tabs at top of inspector (`Overview`, `History (N)`, `Media / Docs`, `Pay & Leave`, `Statutory`, `Recipients`, `Ledger`, etc.) paired with a `<MoreVertical />` **`DrawerActionsMenu` (`z-[9999]`, `w=184/196`)** in the top-right header next to Close (`X`).
- **Capabilities:** Inline safe status updates (`Select` w/ optimistic UI rollback + honest error toast), one-click cross-module navigation (Book, POS Checkout, WhatsApp Thread, Payroll), wallet adjustments / loyalty tier updates, and R2 signed gallery/document uploads.

### Archetype C — Multi-Phase Operational Wizards & Financial Close Drawers
- **2-Phase Completion -> Checkout -> Follow-Up Panel:** Phase 1 edits performed cart items, staff attribution, discounts (`Flat` / `%`), promo coupons, Gift Card lookup, and 4/5-way split payment; Phase 2 dispatches A4/Thermal receipt, WhatsApp bill, Next Booking suggestion, and Reputation Review request.
- **Supply Chain Wizards:** Multi-item Purchase Order `Receive GRN` (allocates freight/discounts, records stock movements, optional linked operating expense); Inter-Branch Stock Transfer (source -> destination, multi-SKU quantities, FEFO lot preview w/ compensating rollback); Physical Stocktake Audit sessions.
- **Cash Register & Z-Report Drawer (`CashShiftDrawer`):** Open shift (`openingCash`, notes); active shift shows authoritative server `liveSummary` (`Cash Sales Net of Gift Card`, `Gift Card Cash`, `Petty Cash`, `Cash Refunds`, `Expected Cash`), denomination counters (`500..10 + coins`), live variance, and 2-step close confirm + historical Z-reports.

### Archetype D — Preview, QR, Signature & Scanner Overlays
- **`DocumentPreviewModal` (`z-[290]`, `max-w-2xl`):** Image / PDF `<iframe>` viewer + file replace (`<= 1.5MB`).
- **`BarcodeScanner` (`z-[310]`):** Uses native `BarcodeDetector` (`220ms` scan loop across EAN-13/8, UPC-A/E, Code-128/39, QR). **Mandatory iOS Safari / Firefox Fallback:** When `BarcodeDetector` is unsupported, keep the scanner modal open cleanly and switch to an inline text input + `"Apply Code"` button rather than immediately closing (`BUG-111` rule).
- **Photo Lightbox (`z-[320]`, `max-w-2xl`):** Displays signed Cloudflare R2 before/after images + metadata captions.
- **Landscape Signature Pad (`z-[9999]`):** Fullscreen mobile canvas capture (`bg-slate-950/92`) for digital consent/contract signing.
- **QR Display Modals (`148px–164px` local SVG QR + printable A6 card):** Zero third-party QR image URL dependencies.

---

## 2. Mandatory Persistence, Safety & Validation Rules

1. **Clearable Optional Fields (`clearFields` + `null`):** When editing an existing record and a previously populated optional text/date field (`email`, `dateOfBirth`, `anniversaryDate`, `referralSource`, `preferredStaff`, `notes`, `alert`, etc.) is cleared to `""`, explicitly send **`clearFields: [...]`** and **`null`** in the `PUT` payload so backend updates `$unset` / null out removed fields instead of silently ignoring empty strings.
2. **Honest Optimistic Rollback (Zero Fake Success IDs):** Never fabricate client IDs (e.g. `cli-*`) or emit `"Saved"` toasts inside `catch` blocks when an API call fails—always roll back optimistic state and display the server error cleanly. Guard debounced auto-saves (e.g. reputation review links) and flush coupon/form debounces cleanly on unmount.
3. **RBAC on Drawer Actions:** Wrap Invoice Refunds (with mandatory `>= 3`-char reason when policy requires), Wallet Adjustments, Gift Card Void, Record Deletions, Payroll Approval, Stock Audit Finalize, and Template WABA Cloning inside `<RoleGuard>`.
4. **Public Customer Portals (`Zero Login, Token/Subdomain Scoped`):**
   - **Self-Booking (`/book/[slug]`):** Resolves vertical from tenant config, consumes query prefills (`waitlistId`, `date`, `serviceId`, `staff`, `name`, `phone`), enforces policy lead-time/horizon & multi-item flags, honors holiday/half-day blocks, and falls back to Standby Waitlist.
   - **Digital Consent Form (`/forms/fill`):** Always forwards `tenantSlug`, renders `164px` QR handoff on desktop while allowing mobile/tablet completion, flags allergy responses automatically on `[Client/Contact]`, and captures digital signature.
   - **Digital Tax Invoice & Self-Pay (`/pay/[vertical]/[id]`):** Renders tax-compliant invoice (`CGST+SGST` vs `IGST`, Gift Card deduction, A4 print) plus live UPI QR (`136px` + `upi://` intent) and server-verified gateway checkout (`/checkout` -> `/verify`; production blocks unverified `/capture`).

---

## Related Guidelines

- [inspector-drawers.md](./inspector-drawers.md)
- [forms-and-validation.md](./forms-and-validation.md)
- [pickers-and-selects.md](./pickers-and-selects.md)
- [pos-and-billing.md](./pos-and-billing.md)
- [calendar-and-schedule.md](./calendar-and-schedule.md)
- [security-auth-and-rbac.md](./security-auth-and-rbac.md)
