---
trigger: model_decision
description: Universal verified mathematical & operational calculation engine—data-driven tax/GST extraction & pro-rata discounts (CGST/SGST/IGST), Z-Report cash shift reconciliation, accrual COGS vs CapEx P&L, landed cost & FEFO/FIFO/WAC depletion, ABC/ROP, non-stacking tiered commissions & configurable payroll, loyalty/package/gift-card math, and idempotent settlement/refund pipelines.
---

# Business Logic and Calculation Engine

> **Section:** Domain Algorithms & Financial Correctness
> **Platforms / Scope:** Universal Tharo OS Core (`salonInventoryAccounting`, `salonInvoiceSettlement`, `salonStaffPayrollEngine`, `salonReportService`, `smartInterceptor`, frontend cart helpers)

Deterministic, precision-audited algorithms for billing, tax extraction, cash reconciliation, inventory valuation, staff payroll/commissions, loyalty progression, and settlement/refund pipelines. **Principle:** All tax slabs, statutory limits, currency rates, timezones, and coupon rules MUST be read from `[Tenant/Workspace]` / `[Branch/Location]` configuration—never hardcoded in code.

---

## 1. Tax Extraction, Pro-Rata Discounts & Settlement Math

- **Precision Rounding:** `round2(v) = Math.round((v + Number.EPSILON) * 100) / 100`; unit costs use `round4(v)`. Cash round-off (`Math.round(total)`) applies only when `policy.roundOffCash && paymentMethod === 'cash'`.
- **Discount Cap & Zero-Penny-Drift Pro-Rata Allocation:**
  1. Role cap: Admin `100%`, Manager `roleMaxDiscountPct.manager`, Operator `roleMaxDiscountPct.cashier`. Auto tier discounts apply only if neither coupon nor manual discount is present.
  2. Filter eligible lines by coupon/discount scope. For lines `0..N-2`: `lineDiscount = round2((totalDisc * lineTotal) / eligibleBase)`. **Final eligible line receives exact `remainingDisc`** so `sum(lineDiscount) === totalDisc`.
- **Tax Extraction (`taxInclusive` vs Exclusive across Services, Products & Packages):**
  - `afterDisc = max(0, lineTotal - lineDiscount)`.
  - **Inclusive:** `net = round2(afterDisc / (1 + r / 100))`, `tax = round2(afterDisc - net)`, `gross = round2(afterDisc)`.
  - **Exclusive:** `net = round2(afterDisc)`, `tax = round2(net * r / 100)`, `gross = round2(net + tax)`.
- **Intra-State vs Inter-State Split:**
  - `isInterState = Boolean(input.isInterState) || (sellerTaxCode.slice(0,2) !== buyerTaxCode.slice(0,2))`.
  - **Inter-State:** `igst = tax`, `cgst = 0`, `sgst = 0`.
  - **Intra-State (Remainder-Safe):** `cgst = round2(tax / 2)`, `sgst = round2(tax - cgst)`.
- **Pre-Tender Gift Card & Split Tolerance:** Subtract verified Gift Card redemption BEFORE split tender check (`netPayable = max(0, totalAmount - giftCardAmount)`). Tender sum must match `netPayable` within `±0.50` on creation (`±1.00` on Mark Paid).
- **Idempotent Settlement & Full Refund Reversal:** Paying atomically updates Gift Card balance, provisions packages, deducts retail batches (`allowExpiredFallback: false`) + service recipes, awards net points & upward tier, updates CRM `[Client/Contact]`, marks linked booking settled, reconciles monthly payroll, and feeds Z-report cash. Refunding blocks re-opening, restocks lots, reverses LTV/visits/points/wallet/packages/gift cards/coupon counts, and re-runs payroll.

---

## 2. Cash Shift Z-Report & Accrual COGS P&L

- **Live Z-Report Summary (`computeLiveCashShiftSummary`):** Across `[openedAt, closedAt]`:
  - `cashSales` = cash invoices (`totalAmount - giftCardAmount`) + split `cash` tenders.
  - `giftCardCashSales` = cash-purchased gift cards; `cashRefunds` = cash/split refunds; `pettyCashExpenses` = paid `cash`/`petty_cash` vouchers.
  - `expectedCash = round2(openingCash + cashSales + giftCardCashSales - pettyCashExpenses - cashRefunds)`; `actualCash = 500*n500 + 200*n200 + 100*n100 + 50*n50 + 20*n20 + 10*n10 + coins`; `variance = round2(actualCash - expectedCash)`.
- **Anti-Double-Count Accrual P&L (`salonReportService.ts:762-776`):**
  - `accrualCogs = max(0, retailCogs[sales - returns]) + supplyCogs[service + manual usage]`.
  - `effectiveOpEx = max(0, totalCashExpenses - inventoryAssetOutlays[PO/stock-linked expenses]) + accrualCogs`.
  - `netProfit = paidRevenue - effectiveOpEx`.

---

## 3. Inventory Landed Cost, WAC, FEFO/FIFO/WAC, ABC & ROP

- **GRN Landed Cost:** `baseExTax = taxIncl ? raw / (1 + r/100) : raw`; `afterDisc = max(0, baseExTax - disc)`; `tax = round2(afterDisc * r/100)`; if ITC eligible -> `afterDisc + unitFreight`, else `afterDisc + tax + unitFreight`.
- **Moving WAC:** `newWac = round2((prevStock * prevCost + addedQty * landedUnitCost) / (prevStock + addedQty))`.
- **Batch Depletion:** Supports `ml/l` & `g/kg` content conversion (`piecesRequired = needed / netContentPerPiece`), consumes partially opened units first, sorts `fefo` (`expiry ASC, received ASC`) vs `fifo`/`wac` (`received ASC`). Retail sales block expired stock (`allowExpiredFallback: false`); internal supply consumption allows fallback (`true`). Under `wac`, re-allocates remaining portfolio value proportionally with final lot absorbing residual penny.
- **ABC & Statistical ROP:** `score = burnValue30d * 3 + inventoryValue` (`<70%` cumulative = `A`, `<90%` = `B`, rest = `C`). `ROP = max(lowThreshold, ceil(avgDailyBurn30d * (leadDays + safetyDays)))`.

---

## 4. Non-Stacking Commissions, Statutory Payroll & Loyalty

- **Priority Commission (Strict Non-Stacking):**
  - Service/Item: `(1) Item override > (2) Category override > (3) Staff base rate > 0%`. Internal Supplies = strictly `0%`; Retail: `line > product > staff > policy > 0%`.
  - Basis options: `gross_selling` | `net_after_discount` | `net_ex_gst` | `net_of_consumable`. Package redemption: `zero` | `prorated` | `full_menu`.
  - Tiered revenue slabs apply highest qualifying slab to `performedServiceRevenue` and distribute any positive uplift proportionally across performed rows (residual on final row).
- **Configurable Statutory & Attendance Math:**
  - `workingDays = max(22, daysInMonth - 4)`; `dailyWage = base / workingDays`; `hourlyWage = dailyWage / shiftHours` (default `9h`; shifts `> 300m` subtract `60m` break); `OT = max(0, round1(worked - 9)) * hourlyWage * 2`; `effectiveLopDays = lopDays + halfDays * 0.5`; apply tenant-configurable basic wage floor, EPF, ESIC, PT, TDS formulas, posting employer cost `(gross - LOP) + employerContributions` as an Expense upon Payout.
- **Loyalty:** Earn `floor((total / 100) * earnRate)`; Burn `round2(points * burnValue)` capped at `maxPointsRedeemPct%`; Tiers advance strictly monotonically upward.

> **Current Code Note (Existing Tech Debt Not to Replicate):** (1) Several Salon backend & CSV files fall back to hardcoded `18%` GST, `999721`/`3305`, or `'CGST (9%)'/'SGST (9%)'` CSV headers (`SalonInvoicesView.tsx:718-719`), and `salonReportService.ts:277` drops `$igstAmount` while `:55` fails to flush Redis `salon:report:*` keys. (2) `timeScopeBuckets.ts` hardcodes `IST_OFFSET_MS` (`+05:30`). (3) `seedCouponsIfEmpty` (`salonRouter.ts:9983`) runs on empty production tenants without demo gating, and `SalonSettings` attaches `DEFAULT_SALON_COUPONS`. (4) `salonStaffPayrollEngine.ts` hardcodes India EPF (`12%`/`₹15k`), ESIC (`0.75%`/`3.25%`/`₹21k`), PT, TDS, and `ensureStaffStatutoryFields` fabricates synthetic KYC details on demo/seeded staff records.

---

## Related Guidelines

- [pos-and-billing.md](./pos-and-billing.md)
- [database-schema-and-multitenancy.md](./database-schema-and-multitenancy.md)
- [settings-profile-and-governance.md](./settings-profile-and-governance.md)
- [telemetry-and-analytics.md](./telemetry-and-analytics.md)
