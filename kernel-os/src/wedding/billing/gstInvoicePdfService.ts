import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getStorageAdapter } from '../adapters';
import { assertValidWeddingStorageKey } from '../adapters/storage/PrivateR2WeddingAdapter';
import type { IWeddingPaymentOrder } from '../models/WeddingPaymentOrder';
import { formatPaiseToInrAmount, paiseToIndianWords } from './gstCalculator';

function winAnsiSafe(raw: unknown, fallback = '-'): string {
  const s = String(raw ?? '')
    .replace(/[\u20B9]/g, 'INR ')
    .replace(/[\u2014\u2013\u2212]/g, '-')
    .replace(/[\u2022\u00B7]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s || fallback;
}

function wrapText(text: string, maxChars = 48): string[] {
  const words = winAnsiSafe(text, '').split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur = `${cur} ${w}`;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Generates an Apple-inspired minimal A4 Indian GST Tax Invoice PDF for a Wedding OS order.
 */
export async function buildWeddingGstInvoicePdfBuffer(
  order: Pick<
    IWeddingPaymentOrder,
    | 'orderId'
    | 'invoiceNumber'
    | 'skuTitle'
    | 'quantity'
    | 'unitPricePaise'
    | 'subtotalPaise'
    | 'cgstPaise'
    | 'sgstPaise'
    | 'igstPaise'
    | 'totalPaise'
    | 'cfPaymentId'
    | 'fulfilledAt'
    | 'createdAt'
    | 'status'
    | 'gstMeta'
  >,
  opts?: { weddingTitle?: string }
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const inkDark = rgb(0.08, 0.1, 0.13);
  const inkMuted = rgb(0.39, 0.44, 0.51);
  const accentTeal = rgb(0.05, 0.45, 0.42);
  const borderGray = rgb(0.86, 0.89, 0.92);
  const cardBg = rgb(0.97, 0.98, 0.99);

  const margin = 48;
  const contentWidth = 595.28 - margin * 2;
  const gm = order.gstMeta;
  const invoiceDate = (order.fulfilledAt || order.createdAt || new Date()).toLocaleDateString(
    'en-IN',
    { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }
  );

  // Header band
  let y = 785;
  page.drawText('TAX INVOICE', {
    x: margin,
    y,
    size: 20,
    font: fontBold,
    color: inkDark,
  });
  page.drawText(winAnsiSafe(gm.sellerLegalName, 'Tharo Technologies LLP'), {
    x: margin,
    y: y - 20,
    size: 11,
    font: fontBold,
    color: accentTeal,
  });
  page.drawText(`GSTIN: ${winAnsiSafe(gm.sellerGstin)} | State: ${winAnsiSafe(gm.sellerStateName)} (${winAnsiSafe(gm.sellerStateCode)})`, {
    x: margin,
    y: y - 35,
    size: 9,
    font: fontRegular,
    color: inkMuted,
  });
  page.drawText(winAnsiSafe(gm.sellerAddress), {
    x: margin,
    y: y - 48,
    size: 8.5,
    font: fontRegular,
    color: inkMuted,
  });

  // Right-aligned invoice meta
  const rightColX = 370;
  page.drawText(`Invoice No: ${winAnsiSafe(order.invoiceNumber || order.orderId)}`, {
    x: rightColX,
    y,
    size: 10,
    font: fontBold,
    color: inkDark,
  });
  page.drawText(`Invoice Date: ${winAnsiSafe(invoiceDate)}`, {
    x: rightColX,
    y: y - 16,
    size: 9,
    font: fontRegular,
    color: inkMuted,
  });
  page.drawText(`Status: ${winAnsiSafe(order.status)}`, {
    x: rightColX,
    y: y - 30,
    size: 9,
    font: fontBold,
    color: accentTeal,
  });
  page.drawText(`SAC Code: ${winAnsiSafe(gm.sacCode, '998314')}`, {
    x: rightColX,
    y: y - 44,
    size: 9,
    font: fontRegular,
    color: inkMuted,
  });

  y -= 68;
  page.drawLine({
    start: { x: margin, y },
    end: { x: margin + contentWidth, y },
    thickness: 1,
    color: borderGray,
  });

  // Bill To + Payment Reference cards
  y -= 20;
  page.drawRectangle({
    x: margin,
    y: y - 82,
    width: contentWidth,
    height: 82,
    color: cardBg,
    borderColor: borderGray,
    borderWidth: 1,
  });

  page.drawText('BILLED TO (RECIPIENT)', {
    x: margin + 14,
    y: y - 16,
    size: 8,
    font: fontBold,
    color: inkMuted,
  });
  page.drawText(winAnsiSafe(gm.buyerLegalName), {
    x: margin + 14,
    y: y - 31,
    size: 10.5,
    font: fontBold,
    color: inkDark,
  });
  page.drawText(`GSTIN: ${winAnsiSafe(gm.buyerGstin || 'Unregistered / Not Provided')}`, {
    x: margin + 14,
    y: y - 45,
    size: 8.5,
    font: fontRegular,
    color: inkMuted,
  });
  page.drawText(`Place of Supply: ${winAnsiSafe(gm.placeOfSupply)}`, {
    x: margin + 14,
    y: y - 58,
    size: 8.5,
    font: fontRegular,
    color: inkMuted,
  });
  const addrLines = wrapText(gm.buyerAddress || '', 44);
  if (addrLines[0]) {
    page.drawText(addrLines[0], {
      x: margin + 14,
      y: y - 71,
      size: 8,
      font: fontRegular,
      color: inkMuted,
    });
  }

  page.drawText('PAYMENT REFERENCE', {
    x: margin + 295,
    y: y - 16,
    size: 8,
    font: fontBold,
    color: inkMuted,
  });
  page.drawText(`Order ID: ${winAnsiSafe(order.orderId)}`, {
    x: margin + 295,
    y: y - 31,
    size: 8.5,
    font: fontRegular,
    color: inkDark,
  });
  page.drawText(`Cashfree Ref: ${winAnsiSafe(order.cfPaymentId || 'Verified')}`, {
    x: margin + 295,
    y: y - 45,
    size: 8.5,
    font: fontRegular,
    color: inkDark,
  });
  page.drawText(`Currency: INR`, {
    x: margin + 295,
    y: y - 59,
    size: 8.5,
    font: fontRegular,
    color: inkMuted,
  });

  // Line items table header
  y -= 110;
  page.drawRectangle({
    x: margin,
    y: y - 24,
    width: contentWidth,
    height: 24,
    color: rgb(0.93, 0.95, 0.96),
  });

  page.drawText('Description & SKU', { x: margin + 10, y: y - 16, size: 8.5, font: fontBold, color: inkDark });
  page.drawText('SAC', { x: margin + 255, y: y - 16, size: 8.5, font: fontBold, color: inkDark });
  page.drawText('Qty', { x: margin + 310, y: y - 16, size: 8.5, font: fontBold, color: inkDark });
  page.drawText('Unit (INR)', { x: margin + 355, y: y - 16, size: 8.5, font: fontBold, color: inkDark });
  page.drawText('Taxable (INR)', { x: margin + 430, y: y - 16, size: 8.5, font: fontBold, color: inkDark });

  // Item row
  y -= 24;
  const itemDesc = opts?.weddingTitle
    ? `${winAnsiSafe(order.skuTitle)} (${winAnsiSafe(opts.weddingTitle)})`
    : winAnsiSafe(order.skuTitle);
  const descLines = wrapText(itemDesc, 40).slice(0, 2);
  const rowHeight = Math.max(36, 20 + descLines.length * 13);

  page.drawRectangle({
    x: margin,
    y: y - rowHeight,
    width: contentWidth,
    height: rowHeight,
    borderColor: borderGray,
    borderWidth: 1,
  });

  descLines.forEach((line, idx) => {
    page.drawText(line, {
      x: margin + 10,
      y: y - 16 - idx * 12,
      size: 9,
      font: fontBold,
      color: inkDark,
    });
  });
  page.drawText(winAnsiSafe(gm.sacCode, '998314'), {
    x: margin + 255,
    y: y - 16,
    size: 9,
    font: fontRegular,
    color: inkMuted,
  });
  page.drawText(String(order.quantity), {
    x: margin + 315,
    y: y - 16,
    size: 9,
    font: fontRegular,
    color: inkDark,
  });
  page.drawText(formatPaiseToInrAmount(order.unitPricePaise), {
    x: margin + 355,
    y: y - 16,
    size: 9,
    font: fontRegular,
    color: inkDark,
  });
  page.drawText(formatPaiseToInrAmount(order.subtotalPaise), {
    x: margin + 430,
    y: y - 16,
    size: 9,
    font: fontBold,
    color: inkDark,
  });

  // Tax summary box
  y -= rowHeight + 24;
  const summaryX = margin + 250;
  const summaryW = contentWidth - 250;
  const drawSummaryRow = (label: string, valText: string, bold = false, highlight = false) => {
    page.drawText(label, {
      x: summaryX,
      y,
      size: bold ? 10 : 9,
      font: bold ? fontBold : fontRegular,
      color: highlight ? accentTeal : bold ? inkDark : inkMuted,
    });
    page.drawText(valText, {
      x: summaryX + summaryW - 95,
      y,
      size: bold ? 10 : 9,
      font: bold ? fontBold : fontRegular,
      color: highlight ? accentTeal : inkDark,
    });
    y -= 18;
  };

  drawSummaryRow('Taxable Value', `INR ${formatPaiseToInrAmount(order.subtotalPaise)}`);
  if (gm.taxType === 'CGST_SGST') {
    drawSummaryRow(`CGST (${gm.cgstRatePct}%)`, `INR ${formatPaiseToInrAmount(order.cgstPaise)}`);
    drawSummaryRow(`SGST (${gm.sgstRatePct}%)`, `INR ${formatPaiseToInrAmount(order.sgstPaise)}`);
  } else {
    drawSummaryRow(`IGST (${gm.igstRatePct}%)`, `INR ${formatPaiseToInrAmount(order.igstPaise)}`);
  }
  page.drawLine({
    start: { x: summaryX, y: y + 10 },
    end: { x: margin + contentWidth, y: y + 10 },
    thickness: 1,
    color: borderGray,
  });
  drawSummaryRow('Total Paid (INR)', `INR ${formatPaiseToInrAmount(order.totalPaise)}`, true, true);

  y -= 14;
  page.drawText('Amount Chargeable (in Words):', {
    x: margin,
    y,
    size: 8.5,
    font: fontBold,
    color: inkMuted,
  });
  const wordsLines = wrapText(paiseToIndianWords(order.totalPaise), 78);
  wordsLines.forEach((line, idx) => {
    page.drawText(line, {
      x: margin,
      y: y - 14 - idx * 12,
      size: 9,
      font: fontBold,
      color: inkDark,
    });
  });

  // Footer
  page.drawLine({
    start: { x: margin, y: 92 },
    end: { x: margin + contentWidth, y: 92 },
    thickness: 1,
    color: borderGray,
  });
  page.drawText(
    'This is a computer-generated GST tax invoice issued by Tharo Technologies LLP and requires no physical signature.',
    { x: margin, y: 72, size: 8, font: fontRegular, color: inkMuted }
  );
  page.drawText(
    winAnsiSafe(
      `Tharo Wedding OS SaaS Platform - SAC ${gm.sacCode || '998314'} - Thank you for celebrating with us.`
    ),
    { x: margin, y: 58, size: 8, font: fontRegular, color: inkMuted }
  );

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

/**
 * Renders and persists a Wedding OS GST Tax Invoice PDF to Private R2 (`wedding/{agencyId}/invoices/{invoiceNumber}.pdf`).
 */
export async function generateAndStoreWeddingGstInvoicePdf(params: {
  agencyId: string;
  order: IWeddingPaymentOrder;
  weddingTitle?: string;
}): Promise<string> {
  const safeInv = String(params.order.invoiceNumber || params.order.orderId).replace(
    /[^A-Za-z0-9_-]/g,
    '_'
  );
  const storageKey = assertValidWeddingStorageKey(
    `wedding/${String(params.agencyId)}/invoices/${safeInv}.pdf`,
    { agencyId: String(params.agencyId) }
  );
  const buffer = await buildWeddingGstInvoicePdfBuffer(params.order, {
    weddingTitle: params.weddingTitle,
  });
  await getStorageAdapter().putBuffer(storageKey, buffer, 'application/pdf');
  return storageKey;
}
