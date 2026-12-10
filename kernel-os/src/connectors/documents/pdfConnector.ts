import { uploadDirectBufferToR2WithKey } from '../../core/media/r2StorageService';

export interface IDocumentItem {
  name: string;
  quantity?: number;
  rate?: number;
  total: number;
}

export interface IReceiptDocumentRequest {
  tenantId: string;
  businessName: string;
  customerName: string;
  customerPhone: string;
  documentTitle: string; // e.g. "Payment Receipt" or "Booking Confirmation Voucher"
  referenceNumber: string; // e.g. "INV-2026-0042"
  date: Date;
  items: IDocumentItem[];
  subtotal: number;
  tax?: number;
  grandTotal: number;
  notes?: string;
}

function escapePdfText(raw: string): string {
  return String(raw || '')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Generates a spec-compliant PDF 1.4 buffer with exact byte-computed xref table
 * and `startxref` offset (no heavy Chromium/Puppeteer dependencies).
 */
export function createSimplePdfBuffer(doc: IReceiptDocumentRequest): Buffer {
  const dateStr = doc.date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const safeBusiness = escapePdfText(doc.businessName);
  const safeTitle = escapePdfText(doc.documentTitle);
  const safeCustomer = escapePdfText(doc.customerName);
  const safePhone = escapePdfText(doc.customerPhone);
  const safeRef = escapePdfText(doc.referenceNumber);
  const safeNotes = escapePdfText(doc.notes || 'Thank you for choosing us!');

  let itemLines = '';
  let yPos = 520;
  for (const item of doc.items) {
    const safeItem = escapePdfText(item.name);
    itemLines += `BT /F1 10 Tf 50 ${yPos} Td (${safeItem}) Tj ET\n`;
    itemLines += `BT /F1 10 Tf 350 ${yPos} Td (Qty: ${item.quantity || 1}) Tj ET\n`;
    itemLines += `BT /F1 10 Tf 480 ${yPos} Td (INR ${Number(item.total || 0).toFixed(2)}) Tj ET\n`;
    yPos -= 20;
  }

  const contentStream = [
    `BT /F2 18 Tf 50 720 Td (${safeBusiness}) Tj ET`,
    `BT /F1 12 Tf 50 690 Td (${safeTitle}) Tj ET`,
    `BT /F1 10 Tf 50 660 Td (Ref No: ${safeRef}  |  Date: ${dateStr}) Tj ET`,
    `BT /F1 10 Tf 50 640 Td (Customer: ${safeCustomer} (${safePhone})) Tj ET`,
    `0.5 0.5 0.5 RG 1 w 50 620 m 550 620 l S`,
    `BT /F2 10 Tf 50 600 Td (DESCRIPTION) Tj ET`,
    `BT /F2 10 Tf 350 600 Td (QTY) Tj ET`,
    `BT /F2 10 Tf 480 600 Td (AMOUNT) Tj ET`,
    `0.8 0.8 0.8 RG 1 w 50 580 m 550 580 l S`,
    itemLines.trimEnd(),
    `0.5 0.5 0.5 RG 1 w 50 ${yPos - 10} m 550 ${yPos - 10} l S`,
    `BT /F2 12 Tf 350 ${yPos - 35} Td (Grand Total: INR ${Number(doc.grandTotal || 0).toFixed(2)}) Tj ET`,
    `BT /F1 9 Tf 50 ${yPos - 60} Td (${safeNotes}) Tj ET`,
  ]
    .filter(Boolean)
    .join('\n') + '\n';

  const streamLength = Buffer.byteLength(contentStream, 'utf8');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> /F2 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamLength} >>\nstream\n${contentStream}endstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  let body = header;
  const offsets: number[] = [];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }

  const xrefOffset = Buffer.byteLength(body, 'utf8');
  let xref = `xref\n0 ${objects.length + 1}\n`;
  xref += '0000000000 65535 f \n';
  for (const off of offsets) {
    xref += `${String(off).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer, 'utf8');
}

/**
 * Generates a branded PDF receipt/voucher, stores it persistently in Cloudflare R2
 * under a unique UUID + tenantId prefix, and returns ready-to-dispatch metadata.
 */
export async function generateAndStorePdfDocument(
  doc: IReceiptDocumentRequest
): Promise<{ publicUrl: string; r2Key: string; fileName: string; mimeType: string }> {
  const pdfBuffer = createSimplePdfBuffer(doc);
  const fileName = `${doc.referenceNumber.toLowerCase().replace(/[^a-z0-9_-]/g, '_') || 'document'}.pdf`;

  const { publicUrl, r2Key } = await uploadDirectBufferToR2WithKey(
    doc.tenantId,
    fileName,
    pdfBuffer,
    'application/pdf',
    { r2Subdir: 'documents' }
  );

  return {
    publicUrl,
    r2Key,
    fileName,
    mimeType: 'application/pdf',
  };
}
