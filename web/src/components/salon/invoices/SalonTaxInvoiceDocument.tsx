'use client';

import React from 'react';
import {
  CheckCircle2,
  Clock,
  Gift,
  Mail,
  MapPin,
  Package,
  Phone,
  RotateCcw,
  Scissors,
  ShieldCheck,
} from 'lucide-react';
import { SalonInvoice, SalonInvoiceSalonSnapshot } from '@/types/salon';
import { SalonClientTierName } from '../shared/SalonClientTierBadge';

export interface ResolvedSalonMeta {
  branchName: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  upiVpa?: string;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h && rem) return `${ONES[h]} Hundred ${twoDigitWords(rem)}`;
  if (h) return `${ONES[h]} Hundred`;
  return twoDigitWords(rem);
}

/**
 * Convert an INR amount into Indian numbering system words (Crore / Lakh / Thousand / Hundred / Paise).
 */
export function formatInrAmountInWords(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);

  if (rupees === 0 && paise === 0) return 'Rupees Zero Only';

  const parts: string[] = [];
  const crores = Math.floor(rupees / 10000000);
  const lakhs = Math.floor((rupees % 10000000) / 100000);
  const thousands = Math.floor((rupees % 100000) / 1000);
  const remainder = rupees % 1000;

  if (crores > 0) parts.push(`${twoDigitWords(crores) || threeDigitWords(crores)} Crore`);
  if (lakhs > 0) parts.push(`${twoDigitWords(lakhs)} Lakh`);
  if (thousands > 0) parts.push(`${twoDigitWords(thousands)} Thousand`);
  if (remainder > 0) parts.push(threeDigitWords(remainder));

  const rupeeStr = parts.length > 0 ? `Rupees ${parts.join(' ')}` : 'Rupees Zero';
  if (paise > 0) {
    return `${rupeeStr} and ${twoDigitWords(paise)} Paise Only`;
  }
  return `${rupeeStr} Only`;
}

export function formatInrCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasFraction = Math.abs(safe - Math.round(safe)) > 0.001;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPaymentMethodLabel(method?: string): string {
  switch (method) {
    case 'upi':
      return 'UPI';
    case 'card':
      return 'Card';
    case 'cash':
      return 'Cash';
    case 'wallet':
      return 'Client Wallet';
    case 'split':
      return 'Split Payment';
    case 'online_link':
      return 'Online Payment Link';
    default:
      return 'UPI';
  }
}

export function resolveSalonDetailsForInvoice(
  invoice: SalonInvoice,
  fallback?: Partial<SalonInvoiceSalonSnapshot> & { fallbackName?: string }
): ResolvedSalonMeta {
  const snap = invoice.salonSnapshot || {};
  return {
    branchName: (snap.branchName || fallback?.branchName || fallback?.fallbackName || 'Tharo Salon & Spa').trim(),
    address: (snap.address || fallback?.address || '').trim(),
    phone: (snap.phone || fallback?.phone || '').trim(),
    email: (snap.email || fallback?.email || '').trim(),
    gstin: (snap.gstin !== undefined ? snap.gstin : fallback?.gstin || '').trim().toUpperCase(),
    upiVpa: (snap.upiVpa || fallback?.upiVpa || '').trim(),
  };
}

const escapeHtml = (value: string): string =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Open a clean print / Save-as-PDF window for either an Executive A4 Tax Invoice or 80mm Thermal Slip.
 */
export function printSalonTaxInvoice(
  invoice: SalonInvoice,
  fallbackSalon?: Partial<SalonInvoiceSalonSnapshot> & { fallbackName?: string },
  mode: 'a4' | 'thermal' = 'a4'
) {
  if (typeof window === 'undefined') return;

  const salon = resolveSalonDetailsForInvoice(invoice, fallbackSalon);
  const subtotal = Number(invoice.subtotal || 0);
  const discountAmount = Number(invoice.discountAmount || 0);
  const cgst = Number(invoice.cgstAmount || 0);
  const sgst = Number(invoice.sgstAmount || 0);
  const igst = Number(invoice.igstAmount || 0);
  const totalTax = Math.round((cgst + sgst + igst) * 100) / 100;
  const taxRate = Number(invoice.taxPercentage ?? (totalTax > 0 ? 18 : 0));
  const halfRate = taxRate / 2;
  const totalAmount = Number(invoice.totalAmount || 0);
  const giftCardApplied = Math.max(0, Number(invoice.giftCardAmount || 0));
  const netPayableAfterGiftCard = Math.max(0, Math.round((totalAmount - giftCardApplied) * 100) / 100);
  const netAfterDiscount = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
  const taxableValue =
    totalTax > 0 ? Math.max(0, Math.round((totalAmount - totalTax) * 100) / 100) : netAfterDiscount;
  const isTaxInvoice = Boolean(salon.gstin) || totalTax > 0;
  const docTitle = isTaxInvoice ? 'TAX INVOICE' : 'INVOICE';
  const issueDate = new Date(invoice.paidAt || invoice.createdAt || Date.now());
  const formattedDate = issueDate.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const formattedTime = issueDate.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const hasPackages = (invoice.lineItems || []).some((li) => li.itemType === 'package');

  const winWidth = mode === 'thermal' ? 380 : 860;
  const winHeight = mode === 'thermal' ? 680 : 940;
  const popup = window.open('', '_blank', `width=${winWidth},height=${winHeight}`);
  if (!popup) {
    window.print();
    return;
  }

  if (mode === 'thermal') {
    const itemsRows = (invoice.lineItems || [])
      .map((item) => {
        const qty = Math.max(1, Number(item.quantity) || 1);
        const hsnSac = item.hsnSac || (item.itemType === 'product' ? '3305' : '999721');
        const metaBits = [
          item.itemType === 'package'
            ? `Package${item.sessionsCount ? ` · ${item.sessionsCount * qty} sessions` : ''}${item.validityDays ? ` · ${item.validityDays}d` : ''}`
            : item.itemType === 'product'
              ? 'Retail'
              : 'Service',
          item.staffName ? `Stylist: ${item.staffName}` : '',
          `${item.itemType === 'product' ? 'HSN' : 'SAC'} ${hsnSac}`,
        ]
          .filter(Boolean)
          .join(' · ');
        return `
          <tr>
            <td style="padding:5px 0;vertical-align:top;">
              <div style="font-weight:600;">${qty}x ${escapeHtml(item.name)}</div>
              ${metaBits ? `<div style="font-size:10px;color:#52525b;margin-top:1px;">${escapeHtml(metaBits)}</div>` : ''}
            </td>
            <td style="padding:5px 0;text-align:right;vertical-align:top;white-space:nowrap;font-weight:600;font-variant-numeric:tabular-nums;">
              ${escapeHtml(formatInrCurrency(Number(item.totalPrice || 0)))}
            </td>
          </tr>`;
      })
      .join('');

    popup.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(invoice.invoiceId)} — ${escapeHtml(salon.branchName)}</title>
  <style>
    @page { margin: 6mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; max-width: 300px; margin: 12px auto; font-size: 11.5px; color: #0f172a; line-height: 1.4; }
  </style>
</head>
<body>
  <div style="text-align:center;border-bottom:1px dashed #94a3b8;padding-bottom:10px;margin-bottom:10px;">
    <div style="font-size:14px;font-weight:700;">${escapeHtml(salon.branchName)}</div>
    ${salon.address ? `<div style="font-size:10px;color:#475569;margin-top:2px;">${escapeHtml(salon.address)}</div>` : ''}
    ${salon.phone || salon.email ? `<div style="font-size:10px;color:#475569;margin-top:2px;">${escapeHtml([salon.phone, salon.email].filter(Boolean).join(' · '))}</div>` : ''}
    ${salon.gstin ? `<div style="font-size:10px;color:#0f172a;font-weight:600;margin-top:3px;">GSTIN: ${escapeHtml(salon.gstin)}</div>` : ''}
    <div style="font-size:10px;font-weight:700;letter-spacing:0.06em;margin-top:6px;">${docTitle}</div>
  </div>
  <div style="font-size:11px;margin-bottom:8px;">
    <div><strong>Invoice:</strong> ${escapeHtml(invoice.invoiceId)}</div>
    <div><strong>Date:</strong> ${escapeHtml(formattedDate)} · ${escapeHtml(formattedTime)}</div>
    <div><strong>Client:</strong> ${escapeHtml(invoice.clientName)} (${escapeHtml(invoice.clientPhone)})</div>
    ${invoice.clientGstin ? `<div><strong>Client GSTIN:</strong> ${escapeHtml(invoice.clientGstin)}</div>` : ''}
    <div><strong>Status:</strong> ${escapeHtml(invoice.status === 'pending' ? 'PENDING ONLINE' : invoice.status.toUpperCase())} · ${escapeHtml(formatPaymentMethodLabel(invoice.paymentMethod))}</div>
  </div>
  <table style="width:100%;border-collapse:collapse;border-top:1px dashed #94a3b8;border-bottom:1px dashed #94a3b8;">
    <tbody>${itemsRows}</tbody>
  </table>
  <div style="margin-top:8px;font-size:11px;font-variant-numeric:tabular-nums;">
    <div style="display:flex;justify-content:space-between;padding:2px 0;"><span>Subtotal</span><span>${escapeHtml(formatInrCurrency(subtotal))}</span></div>
    ${discountAmount > 0 ? `<div style="display:flex;justify-content:space-between;padding:2px 0;color:#047857;"><span>Discount${invoice.couponCode ? ` (${escapeHtml(invoice.couponCode)})` : ''}</span><span>-${escapeHtml(formatInrCurrency(discountAmount))}</span></div>` : ''}
    <div style="display:flex;justify-content:space-between;padding:2px 0;"><span>Taxable Value</span><span>${escapeHtml(formatInrCurrency(taxableValue))}</span></div>
    ${
      totalTax > 0
        ? `${
            igst > 0
              ? `<div style="display:flex;justify-content:space-between;padding:2px 0;color:#475569;"><span>IGST (${taxRate}%)</span><span>${escapeHtml(formatInrCurrency(igst))}</span></div>`
              : ''
          }${
            cgst > 0 || sgst > 0 || igst === 0
              ? `<div style="display:flex;justify-content:space-between;padding:2px 0;color:#475569;"><span>CGST (${halfRate}%)</span><span>${escapeHtml(formatInrCurrency(cgst))}</span></div>
                 <div style="display:flex;justify-content:space-between;padding:2px 0;color:#475569;"><span>SGST (${halfRate}%)</span><span>${escapeHtml(formatInrCurrency(sgst))}</span></div>`
              : ''
          }`
        : `<div style="display:flex;justify-content:space-between;padding:2px 0;color:#475569;"><span>GST (0%)</span><span>₹0</span></div>`
    }
    <div style="display:flex;justify-content:space-between;font-weight:700;font-size:13.5px;border-top:1px solid #cbd5e1;padding-top:6px;margin-top:6px;">
      <span>${invoice.status === 'pending' && giftCardApplied === 0 ? 'Total Payable' : 'Grand Total'}</span>
      <span>${escapeHtml(formatInrCurrency(totalAmount))}</span>
    </div>
    ${
      giftCardApplied > 0
        ? `<div style="display:flex;justify-content:space-between;padding:2px 0;color:#0f766e;"><span>Gift Card${invoice.giftCardCode ? ` (${escapeHtml(invoice.giftCardCode)})` : ''}</span><span>-${escapeHtml(formatInrCurrency(giftCardApplied))}</span></div>
           <div style="display:flex;justify-content:space-between;font-weight:700;font-size:12.5px;padding-top:3px;color:#0f172a;"><span>${invoice.status === 'pending' ? 'Net Payable' : 'Net Settled'}</span><span>${escapeHtml(formatInrCurrency(netPayableAfterGiftCard))}</span></div>`
        : ''
    }
  </div>
  <div style="text-align:center;font-size:10px;color:#64748b;margin-top:12px;border-top:1px dashed #cbd5e1;padding-top:8px;">
    Thank you for visiting ${escapeHtml(salon.branchName)}
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    popup.document.close();
    return;
  }

  // Executive A4 Tax Invoice Layout
  const a4ItemRows = (invoice.lineItems || [])
    .map((item, index) => {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const unitPrice = Number(item.unitPrice || 0);
      const lineTotal = Number(item.totalPrice || 0);
      const hsnSac = item.hsnSac || (item.itemType === 'product' ? '3305' : '999721');
      const typeLabel =
        item.itemType === 'package'
          ? 'Prepaid Package'
          : item.itemType === 'product'
            ? 'Retail Product'
            : 'Salon Service';
      const subParts = [
        typeLabel,
        item.itemType === 'package' && item.sessionsCount
          ? `${item.sessionsCount * qty} Sessions · Valid ${item.validityDays || 90} Days`
          : '',
        item.staffName ? `Stylist: ${item.staffName}` : '',
      ].filter(Boolean);

      return `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;text-align:center;font-variant-numeric:tabular-nums;">${index + 1}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;">
            <div style="font-weight:600;color:#0f172a;">${escapeHtml(item.name)}</div>
            <div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtml(subParts.join(' · '))}</div>
          </td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:center;color:#475569;font-variant-numeric:tabular-nums;">${escapeHtml(hsnSac)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:center;color:#0f172a;font-variant-numeric:tabular-nums;">${qty}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;color:#0f172a;font-variant-numeric:tabular-nums;">${escapeHtml(formatInrCurrency(unitPrice))}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600;color:#0f172a;font-variant-numeric:tabular-nums;">${escapeHtml(formatInrCurrency(lineTotal))}</td>
        </tr>`;
    })
    .join('');

  const splitBreakdownHtml =
    invoice.paymentMethod === 'split' && invoice.splitDetails
      ? `<div style="font-size:11px;color:#475569;margin-top:3px;">${[
          invoice.splitDetails.cash ? `Cash: ${formatInrCurrency(invoice.splitDetails.cash)}` : '',
          invoice.splitDetails.upi ? `UPI: ${formatInrCurrency(invoice.splitDetails.upi)}` : '',
          invoice.splitDetails.card ? `Card: ${formatInrCurrency(invoice.splitDetails.card)}` : '',
          invoice.splitDetails.wallet ? `Wallet: ${formatInrCurrency(invoice.splitDetails.wallet)}` : '',
        ]
          .filter(Boolean)
          .join(' · ')}</div>`
      : '';

  const statusBg =
    invoice.status === 'paid'
      ? '#ecfdf5;color:#047857;border:1px solid #a7f3d0;'
      : invoice.status === 'pending'
        ? '#fffbeb;color:#b45309;border:1px solid #fde68a;'
        : '#fff1f2;color:#be123c;border:1px solid #fecdd3;';
  const statusText =
    invoice.status === 'paid'
      ? 'PAID'
      : invoice.status === 'pending'
        ? 'PENDING ONLINE PAYMENT'
        : invoice.status.toUpperCase();

  popup.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(invoice.invoiceId)} — ${escapeHtml(salon.branchName)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 24px;
      font-size: 12.5px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      max-width: 780px;
      margin: 0 auto;
      border: 1px solid #cbd5e1;
      border-radius: 14px;
      overflow: hidden;
    }
    @media print {
      body { padding: 0; }
      .sheet { border: 1px solid #cbd5e1; border-radius: 10px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <!-- Top Letterhead -->
    <div style="padding:24px 28px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:flex-start;gap:24px;">
      <div style="max-width:60%;">
        <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#0f172a;">${escapeHtml(salon.branchName)}</div>
        ${salon.address ? `<div style="font-size:12px;color:#475569;margin-top:4px;">${escapeHtml(salon.address)}</div>` : ''}
        ${
          salon.phone || salon.email
            ? `<div style="font-size:11.5px;color:#475569;margin-top:4px;">${escapeHtml([salon.phone, salon.email].filter(Boolean).join('  |  '))}</div>`
            : ''
        }
        ${
          salon.gstin
            ? `<div style="font-size:11.5px;font-weight:600;color:#0f172a;margin-top:6px;font-variant-numeric:tabular-nums;">GSTIN: ${escapeHtml(salon.gstin)}</div>`
            : ''
        }
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;color:#0f766e;">${docTitle}</div>
        <div style="font-size:16px;font-weight:800;color:#0f172a;margin-top:3px;font-variant-numeric:tabular-nums;">${escapeHtml(invoice.invoiceId)}</div>
        <div style="font-size:11.5px;color:#475569;margin-top:3px;font-variant-numeric:tabular-nums;">Date: ${escapeHtml(formattedDate)} · ${escapeHtml(formattedTime)}</div>
        <div style="display:inline-block;margin-top:8px;padding:3px 10px;border-radius:999px;font-size:10.5px;font-weight:700;letter-spacing:0.04em;background:${statusBg}">${statusText}</div>
      </div>
    </div>

    <!-- Client & Payment Grid -->
    <div style="padding:18px 28px;border-bottom:1px solid #e2e8f0;display:grid;grid-template-columns:1fr 1fr;gap:24px;">
      <div>
        <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#64748b;margin-bottom:4px;">Billed To</div>
        <div style="font-size:14px;font-weight:700;color:#0f172a;">${escapeHtml(invoice.clientName)}</div>
        <div style="font-size:12px;color:#475569;margin-top:2px;font-variant-numeric:tabular-nums;">${escapeHtml(invoice.clientPhone)}</div>
        ${invoice.clientEmail ? `<div style="font-size:11.5px;color:#475569;margin-top:1px;">${escapeHtml(invoice.clientEmail)}</div>` : ''}
        ${invoice.clientGstin ? `<div style="font-size:11.5px;font-weight:600;color:#0f172a;margin-top:4px;font-variant-numeric:tabular-nums;">Client GSTIN: ${escapeHtml(invoice.clientGstin)}</div>` : ''}
      </div>
      <div style="text-align:right;">
        <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#64748b;margin-bottom:4px;">Payment &amp; Billing Details</div>
        <div style="font-size:13px;font-weight:700;color:#0f766e;">${escapeHtml(formatPaymentMethodLabel(invoice.paymentMethod))}</div>
        ${splitBreakdownHtml}
        ${invoice.paymentReference ? `<div style="font-size:11px;color:#475569;margin-top:2px;font-variant-numeric:tabular-nums;">Ref: ${escapeHtml(invoice.paymentReference)}</div>` : ''}
        <div style="font-size:11px;color:#64748b;margin-top:3px;">Currency: INR (₹)</div>
      </div>
    </div>

    <!-- Line Items Table -->
    <div style="padding:20px 28px 8px;">
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:#f8fafc;color:#475569;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;">
            <th style="padding:9px 12px;border-top:1px solid #e2e8f0;border-bottom:1px solid #cbd5e1;text-align:center;width:40px;">#</th>
            <th style="padding:9px 12px;border-top:1px solid #e2e8f0;border-bottom:1px solid #cbd5e1;text-align:left;">Description</th>
            <th style="padding:9px 12px;border-top:1px solid #e2e8f0;border-bottom:1px solid #cbd5e1;text-align:center;width:82px;">HSN/SAC</th>
            <th style="padding:9px 12px;border-top:1px solid #e2e8f0;border-bottom:1px solid #cbd5e1;text-align:center;width:54px;">Qty</th>
            <th style="padding:9px 12px;border-top:1px solid #e2e8f0;border-bottom:1px solid #cbd5e1;text-align:right;width:100px;">Rate</th>
            <th style="padding:9px 12px;border-top:1px solid #e2e8f0;border-bottom:1px solid #cbd5e1;text-align:right;width:110px;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${a4ItemRows}
        </tbody>
      </table>
    </div>

    <!-- Tax Breakup & Amount in Words -->
    <div style="padding:16px 28px 24px;display:grid;grid-template-columns:1.1fr 0.9fr;gap:24px;align-items:start;">
      <div style="space-y:10px;">
        <div style="padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#64748b;">Amount in Words</div>
          <div style="font-size:12px;font-weight:600;color:#0f172a;margin-top:3px;">${escapeHtml(formatInrAmountInWords(totalAmount))}</div>
        </div>
        ${
          hasPackages
            ? `<div style="margin-top:10px;padding:10px 14px;background:#f0fdfa;border:1px solid #ccfbf1;border-radius:10px;font-size:11.5px;color:#0f766e;">
                <strong>Prepaid Package Notice:</strong> ${
                  invoice.status === 'paid'
                    ? 'Included package pass has been activated on the client profile and can be redeemed on upcoming visits.'
                    : 'Included package pass will activate automatically on the client profile once online payment is completed.'
                }
              </div>`
            : ''
        }
        ${
          invoice.notes
            ? `<div style="margin-top:10px;font-size:11px;color:#64748b;"><strong>Notes:</strong> ${escapeHtml(invoice.notes)}</div>`
            : ''
        }
      </div>

      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;font-variant-numeric:tabular-nums;">
        <div style="display:flex;justify-content:space-between;padding:4px 0;color:#475569;">
          <span>Gross Subtotal</span>
          <span style="font-weight:600;color:#0f172a;">${escapeHtml(formatInrCurrency(subtotal))}</span>
        </div>
        ${
          discountAmount > 0
            ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#047857;">
                <span>Discount${invoice.couponCode ? ` (${escapeHtml(invoice.couponCode)})` : ''}</span>
                <span style="font-weight:600;">-${escapeHtml(formatInrCurrency(discountAmount))}</span>
              </div>`
            : ''
        }
        <div style="display:flex;justify-content:space-between;padding:5px 0;border-top:1px dashed #e2e8f0;margin-top:4px;color:#334155;font-weight:600;">
          <span>Taxable Value</span>
          <span>${escapeHtml(formatInrCurrency(taxableValue))}</span>
        </div>
        ${
          totalTax > 0
            ? `${
                igst > 0
                  ? `<div style="display:flex;justify-content:space-between;padding:3px 0;color:#475569;font-size:12px;">
                      <span>IGST (${taxRate}%)</span>
                      <span>${escapeHtml(formatInrCurrency(igst))}</span>
                    </div>`
                  : ''
              }${
                cgst > 0 || sgst > 0 || igst === 0
                  ? `<div style="display:flex;justify-content:space-between;padding:3px 0;color:#475569;font-size:12px;">
                      <span>CGST (${halfRate}%)</span>
                      <span>${escapeHtml(formatInrCurrency(cgst))}</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;padding:3px 0;color:#475569;font-size:12px;">
                      <span>SGST (${halfRate}%)</span>
                      <span>${escapeHtml(formatInrCurrency(sgst))}</span>
                    </div>`
                  : ''
              }
              <div style="display:flex;justify-content:space-between;padding:3px 0;color:#475569;font-size:12px;">
                <span>Total GST (${taxRate}%)</span>
                <span style="font-weight:600;">${escapeHtml(formatInrCurrency(totalTax))}</span>
              </div>`
            : `<div style="display:flex;justify-content:space-between;padding:3px 0;color:#64748b;font-size:12px;">
                <span>GST (0% · Exempt / Non-GST)</span>
                <span>₹0</span>
              </div>`
        }
        <div style="display:flex;justify-content:space-between;align-items:baseline;border-top:1.5px solid #0f172a;margin-top:8px;padding-top:8px;font-size:15px;font-weight:800;color:#0f172a;">
          <span>${invoice.status === 'pending' && giftCardApplied === 0 ? 'Total Payable' : 'Grand Total'}</span>
          <span style="color:#0f766e;">${escapeHtml(formatInrCurrency(totalAmount))}</span>
        </div>
        ${
          giftCardApplied > 0
            ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#0f766e;font-size:12px;">
                <span>Gift Card${invoice.giftCardCode ? ` (${escapeHtml(invoice.giftCardCode)})` : ''}</span>
                <span style="font-weight:600;">-${escapeHtml(formatInrCurrency(giftCardApplied))}</span>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:baseline;padding:4px 0;font-size:13.5px;font-weight:700;color:#0f172a;">
                <span>${invoice.status === 'pending' ? 'Net Payable' : 'Net Settled'}</span>
                <span>${escapeHtml(formatInrCurrency(netPayableAfterGiftCard))}</span>
              </div>`
            : ''
        }
      </div>
    </div>

    <!-- Footer -->
    <div style="padding:14px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#64748b;">
      <div>Thank you for choosing <strong style="color:#0f172a;">${escapeHtml(salon.branchName)}</strong></div>
      <div>Computer-generated invoice · No physical signature required</div>
    </div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
  popup.document.close();
}

interface SalonTaxInvoiceDocumentProps {
  invoice: SalonInvoice;
  salonMeta?: Partial<SalonInvoiceSalonSnapshot> & { fallbackName?: string };
  compact?: boolean;
}

export const SalonTaxInvoiceDocument: React.FC<SalonTaxInvoiceDocumentProps> = ({
  invoice,
  salonMeta,
  compact = false,
}) => {
  const salon = resolveSalonDetailsForInvoice(invoice, salonMeta);
  const subtotal = Number(invoice.subtotal || 0);
  const discountAmount = Number(invoice.discountAmount || 0);
  const cgst = Number(invoice.cgstAmount || 0);
  const sgst = Number(invoice.sgstAmount || 0);
  const igst = Number(invoice.igstAmount || 0);
  const totalTax = Math.round((cgst + sgst + igst) * 100) / 100;
  const taxRate = Number(invoice.taxPercentage ?? (totalTax > 0 ? 18 : 0));
  const halfRate = taxRate / 2;
  const totalAmount = Number(invoice.totalAmount || 0);
  const giftCardApplied = Math.max(0, Number(invoice.giftCardAmount || 0));
  const netPayableAfterGiftCard = Math.max(0, Math.round((totalAmount - giftCardApplied) * 100) / 100);
  const netAfterDiscount = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
  const taxableValue =
    totalTax > 0 ? Math.max(0, Math.round((totalAmount - totalTax) * 100) / 100) : netAfterDiscount;
  const hsnSacCodes = Array.from(
    new Set(
      (invoice.lineItems || []).map((item) => {
        const isProd = item.itemType === 'product';
        return `${isProd ? 'HSN' : 'SAC'} ${item.hsnSac || (isProd ? '3305' : '999721')}`;
      })
    )
  );
  const hsnSacSummary = hsnSacCodes.length > 0 ? hsnSacCodes.join(', ') : 'SAC 999721';
  const isTaxInvoice = Boolean(salon.gstin) || totalTax > 0;
  const rawDate = invoice.paidAt || invoice.createdAt;
  const issueDate = rawDate ? new Date(rawDate) : null;
  const hasPackages = (invoice.lineItems || []).some((li) => li.itemType === 'package');

  const statusConfig =
    invoice.status === 'paid'
      ? {
          label: 'Paid',
          icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
          classes:
            'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
        }
      : invoice.status === 'pending'
        ? {
            label: 'Pending Online',
            icon: <Clock className="w-3 h-3 shrink-0" />,
            classes:
              'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
          }
        : {
            label: invoice.status === 'refunded' ? 'Refunded' : 'Draft',
            icon: <RotateCcw className="w-3 h-3 shrink-0" />,
            classes:
              'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
          };

  const padX = compact ? 'px-3.5' : 'px-5';
  const padY = compact ? 'py-3' : 'py-4';

  return (
    <div className="w-full max-w-[794px] mx-auto salon-print-sheet @container rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/90 dark:border-white/10 shadow-2xs overflow-hidden text-xs text-slate-800 dark:text-slate-200">
      {/* ── TOP LETTERHEAD BAND ── */}
      <div
        className={`${padX} ${padY} bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-start justify-between gap-3`}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h4 className={`${compact ? 'text-[14px]' : 'text-[16px]'} font-bold tracking-tight text-slate-950 dark:text-white whitespace-normal break-words leading-snug`}>
              {salon.branchName}
            </h4>
          </div>

          {salon.address && (
            <p className="text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-1.5 leading-snug">
              <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
              <span className="whitespace-normal break-words">{salon.address}</span>
            </p>
          )}

          {(salon.phone || salon.email) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
              {salon.phone && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Phone className="w-3 h-3 shrink-0 text-slate-400" />
                  <span>{salon.phone}</span>
                </span>
              )}
              {salon.email && (
                <span className="inline-flex items-center gap-1 break-all">
                  <Mail className="w-3 h-3 shrink-0 text-slate-400" />
                  <span>{salon.email}</span>
                </span>
              )}
            </div>
          )}

          {salon.gstin && (
            <div className="inline-flex items-center gap-1.5 pt-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>GSTIN: {salon.gstin}</span>
            </div>
          )}
        </div>

        <div className="text-left sm:text-right shrink-0 space-y-1 max-w-full">
          <div className="text-[10px] font-bold tracking-[0.12em] text-teal-700 dark:text-teal-400">
            {isTaxInvoice ? 'TAX INVOICE' : 'INVOICE'}
          </div>
          <div className="text-[13px] font-bold text-slate-950 dark:text-white tabular-nums">
            {invoice.invoiceId}
          </div>
          {issueDate && !Number.isNaN(issueDate.getTime()) && (
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
              {issueDate.toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}{' '}
              ·{' '}
              {issueDate.toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
          )}
          <div className="pt-0.5">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${statusConfig.classes}`}
            >
              {statusConfig.icon}
              <span>{statusConfig.label}</span>
            </span>
          </div>
        </div>
      </div>

      {/* ── BILLED TO & SETTLEMENT DETAILS ── */}
      <div
        className={`${padX} py-3 border-b border-slate-200/80 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11.5px]`}
      >
        <div className="space-y-0.5 min-w-0">
          <span className="block text-[10px] font-semibold text-slate-400 dark:text-slate-500">
            Billed To
          </span>
          <div className="mt-0.5">
            <SalonClientTierName
              name={invoice.clientName}
              tier={invoice.membershipTier}
              variant="card"
            />
          </div>
          <div className="text-slate-600 dark:text-slate-400 tabular-nums">
            {invoice.clientPhone}
          </div>
          {invoice.clientEmail && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 break-all">
              {invoice.clientEmail}
            </div>
          )}
          {invoice.clientGstin && (
            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums pt-0.5">
              Client GSTIN: {invoice.clientGstin}
            </div>
          )}
        </div>

        <div className="sm:text-right space-y-0.5 min-w-0">
          <span className="block text-[10px] font-semibold text-slate-400 dark:text-slate-500">
            Settlement &amp; Supply
          </span>
          <div className="font-bold text-teal-700 dark:text-teal-300">
            {formatPaymentMethodLabel(invoice.paymentMethod)}
          </div>
          {invoice.paymentMethod === 'split' && invoice.splitDetails && (
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
              {[
                invoice.splitDetails.cash ? `Cash ${formatInrCurrency(invoice.splitDetails.cash)}` : '',
                invoice.splitDetails.upi ? `UPI ${formatInrCurrency(invoice.splitDetails.upi)}` : '',
                invoice.splitDetails.card ? `Card ${formatInrCurrency(invoice.splitDetails.card)}` : '',
                invoice.splitDetails.wallet ? `Wallet ${formatInrCurrency(invoice.splitDetails.wallet)}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
          {invoice.paymentReference && (
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
              Ref: {invoice.paymentReference}
            </div>
          )}
          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
            {hsnSacSummary} · INR (₹)
          </div>
        </div>
      </div>

      {/* ── ITEMIZED LINE ITEMS: COMPACT PHONE CARDS (< 420px) + TABLE (>= 420px & PRINT) ── */}
      <div className="@[420px]:hidden print:hidden divide-y divide-slate-100 dark:divide-white/[0.06] border-b border-slate-200/80 dark:border-white/10">
        {(invoice.lineItems || []).map((item, idx) => {
          const qty = Math.max(1, Number(item.quantity) || 1);
          const isPkg = item.itemType === 'package';
          const isProd = item.itemType === 'product';
          const hsnSac = item.hsnSac || (isProd ? '3305' : '999721');

          return (
            <div key={`card_${item.id || `${item.itemId}_${idx}`}`} className={`${padX} py-2.5 space-y-1 text-[11px]`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-1.5 min-w-0 flex-1">
                  {isPkg ? (
                    <Gift className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  ) : isProd ? (
                    <Package className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  ) : (
                    <Scissors className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      {idx + 1}. {item.name}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug mt-0.5">
                      <span>{isPkg ? 'Package' : isProd ? 'Retail' : 'Service'}</span>
                      {isPkg && item.sessionsCount ? (
                        <span className="tabular-nums">
                          {' '}
                          · {item.sessionsCount * qty} sessions · {item.validityDays || 90}d validity
                        </span>
                      ) : null}
                      {item.staffName ? <span> · {item.staffName}</span> : null}
                      <span className="tabular-nums"> · {isProd ? 'HSN' : 'SAC'} {hsnSac}</span>
                    </div>
                  </div>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {formatInrCurrency(Number(item.totalPrice || 0))}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {qty} × {formatInrCurrency(Number(item.unitPrice || 0))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── ITEMIZED LINE ITEMS TABLE ── */}
      <div className="hidden @[420px]:block print:block overflow-x-auto border-b border-slate-200/80 dark:border-white/10">
        <table className="no-grid-lines salon-no-hover-table w-full text-left border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-50/80 dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
              <th className="py-2 pl-3.5 pr-1.5 font-semibold text-center w-7">#</th>
              <th className="py-2 px-2 font-semibold text-left">Item &amp; Particulars</th>
              <th className="py-2 px-1.5 font-semibold text-center w-9">Qty</th>
              <th className="py-2 px-2 font-semibold text-right whitespace-nowrap">Rate</th>
              <th className="py-2 pl-2 pr-3.5 font-semibold text-right whitespace-nowrap">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {(invoice.lineItems || []).map((item, idx) => {
              const qty = Math.max(1, Number(item.quantity) || 1);
              const isPkg = item.itemType === 'package';
              const isProd = item.itemType === 'product';
              const hsnSac = item.hsnSac || (isProd ? '3305' : '999721');

              return (
                <tr key={item.id || `${item.itemId}_${idx}`} className="align-top">
                  <td className="py-2.5 pl-3.5 pr-1.5 text-center text-slate-400 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-2 min-w-[130px]">
                    <div className="flex items-start gap-1.5">
                      {isPkg ? (
                        <Gift className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      ) : isProd ? (
                        <Package className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                      ) : (
                        <Scissors className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {item.name}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug mt-0.5">
                          <span>{isPkg ? 'Package' : isProd ? 'Retail' : 'Service'}</span>
                          {isPkg && item.sessionsCount ? (
                            <span className="tabular-nums">
                              {' '}
                              · {item.sessionsCount * qty} sessions · {item.validityDays || 90}d validity
                            </span>
                          ) : null}
                          {item.staffName ? <span> · {item.staffName}</span> : null}
                          <span className="tabular-nums"> · {isProd ? 'HSN' : 'SAC'} {hsnSac}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-1.5 text-center tabular-nums text-slate-700 dark:text-slate-300">
                    {qty}
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatInrCurrency(Number(item.unitPrice || 0))}
                  </td>
                  <td className="py-2.5 pl-2 pr-3.5 text-right tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {formatInrCurrency(Number(item.totalPrice || 0))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ── FINANCIAL & TAX BREAKUP ── */}
      <div className={`${padX} ${padY} space-y-2.5`}>
        <div className="space-y-1.5 text-[11.5px] tabular-nums">
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
            <span>Gross Subtotal</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {formatInrCurrency(subtotal)}
            </span>
          </div>

          {discountAmount > 0 && (
            <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 font-medium">
              <span>Discount{invoice.couponCode ? ` (${invoice.couponCode})` : ''}</span>
              <span>-{formatInrCurrency(discountAmount)}</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-dashed border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 font-medium">
            <span>Taxable Value</span>
            <span>{formatInrCurrency(taxableValue)}</span>
          </div>

          {totalTax > 0 ? (
            <>
              {igst > 0 && (
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>IGST ({taxRate}%)</span>
                  <span>{formatInrCurrency(igst)}</span>
                </div>
              )}
              {(cgst > 0 || sgst > 0 || igst === 0) && (
                <>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>CGST ({halfRate}%)</span>
                    <span>{formatInrCurrency(cgst)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>SGST ({halfRate}%)</span>
                    <span>{formatInrCurrency(sgst)}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                <span>Total GST ({taxRate}%)</span>
                <span className="font-semibold">{formatInrCurrency(totalTax)}</span>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>GST (0% · Exempt / Non-GST)</span>
              <span>₹0</span>
            </div>
          )}

          <div className="flex items-baseline justify-between pt-2.5 mt-1 border-t border-slate-200 dark:border-white/15">
            <span className="text-xs font-bold text-slate-950 dark:text-white">
              {invoice.status === 'pending' && giftCardApplied === 0 ? 'Total Payable' : 'Grand Total'}
            </span>
            <span className="text-[16px] font-extrabold text-teal-700 dark:text-teal-300 tabular-nums">
              {formatInrCurrency(totalAmount)}
            </span>
          </div>

          {giftCardApplied > 0 && (
            <>
              <div className="flex items-center justify-between text-[11px] text-teal-700 dark:text-teal-300 font-medium">
                <span>Gift Card{invoice.giftCardCode ? ` (${invoice.giftCardCode})` : ''}</span>
                <span>-{formatInrCurrency(giftCardApplied)}</span>
              </div>
              <div className="flex items-baseline justify-between text-xs font-bold text-slate-900 dark:text-white">
                <span>{invoice.status === 'pending' ? 'Net Payable' : 'Net Settled'}</span>
                <span className="tabular-nums">{formatInrCurrency(netPayableAfterGiftCard)}</span>
              </div>
            </>
          )}
        </div>

        {/* Amount in Words */}
        <div className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
          <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
            Amount in Words
          </div>
          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-normal break-words leading-snug mt-0.5">
            {formatInrAmountInWords(totalAmount)}
          </div>
        </div>

        {/* Package Activation Callout */}
        {hasPackages && (
          <div className="px-3 py-2 rounded-xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200/70 dark:border-teal-800/60 text-[11px] text-teal-800 dark:text-teal-200 leading-snug">
            <span className="font-semibold">Prepaid Package: </span>
            {invoice.status === 'paid'
              ? 'Package pass is active on the client profile and ready for redemption.'
              : 'Package pass activates automatically on the client profile once online payment completes.'}
          </div>
        )}

        {invoice.notes && (
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Note: </span>
            {invoice.notes}
          </p>
        )}
      </div>

      {/* ── STUDIO FOOTER ── */}
      <div
        className={`${padX} py-2.5 bg-slate-50/80 dark:bg-white/[0.03] border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400`}
      >
        <span>Thank you for choosing {salon.branchName}</span>
        <span>Computer-generated invoice</span>
      </div>
    </div>
  );
};
