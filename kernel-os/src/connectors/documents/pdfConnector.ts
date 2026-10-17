import { uploadDirectBufferToR2 } from '../../core/media/r2StorageService';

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

/**
 * Minimalist, highly compatible PostScript/PDF buffer generator without heavy chromium/puppeteer dependencies.
 * Generates valid standard PDF 1.4 binary data containing document headers, tabular lines, and totals.
 */
function createSimplePdfBuffer(doc: IReceiptDocumentRequest): Buffer {
  const dateStr = doc.date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  
  // Clean ASCII sanitization for standard PDF text rendering
  const safeBusiness = doc.businessName.replace(/[^\x20-\x7E]/g, '');
  const safeTitle = doc.documentTitle.replace(/[^\x20-\x7E]/g, '');
  const safeCustomer = doc.customerName.replace(/[^\x20-\x7E]/g, '');
  const safeRef = doc.referenceNumber.replace(/[^\x20-\x7E]/g, '');

  let itemLines = '';
  let yPos = 520;
  for (const item of doc.items) {
    const safeItem = item.name.replace(/[^\x20-\x7E]/g, '');
    itemLines += `BT /F1 10 Tf 50 ${yPos} Td (${safeItem}) Tj ET\n`;
    itemLines += `BT /F1 10 Tf 350 ${yPos} Td (Qty: ${item.quantity || 1}) Tj ET\n`;
    itemLines += `BT /F1 10 Tf 480 ${yPos} Td (INR ${item.total.toFixed(2)}) Tj ET\n`;
    yPos -= 20;
  }

  const contentStream = `
BT /F2 18 Tf 50 720 Td (${safeBusiness}) Tj ET
BT /F1 12 Tf 50 690 Td (${safeTitle}) Tj ET
BT /F1 10 Tf 50 660 Td (Ref No: ${safeRef}  |  Date: ${dateStr}) Tj ET
BT /F1 10 Tf 50 640 Td (Customer: ${safeCustomer} (${doc.customerPhone})) Tj ET

0.5 0.5 0.5 RG 1 w 50 620 m 550 620 l S

BT /F2 10 Tf 50 600 Td (DESCRIPTION) Tj ET
BT /F2 10 Tf 350 600 Td (QTY) Tj ET
BT /F2 10 Tf 480 600 Td (AMOUNT) Tj ET

0.8 0.8 0.8 RG 1 w 50 580 m 550 580 l S

${itemLines}

0.5 0.5 0.5 RG 1 w 50 ${yPos - 10} m 550 ${yPos - 10} l S

BT /F2 12 Tf 350 ${yPos - 35} Td (Grand Total: INR ${doc.grandTotal.toFixed(2)}) Tj ET
BT /F1 9 Tf 50 ${yPos - 60} Td (${(doc.notes || 'Thank you for choosing us!').replace(/[^\x20-\x7E]/g, '')}) Tj ET
`;

  const streamLength = Buffer.byteLength(contentStream, 'utf-8');

  const pdfString = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources <<
  /Font <<
    /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
    /F2 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>
  >>
>> >>
endobj
4 0 obj
<< /Length ${streamLength} >>
stream
${contentStream}
endstream
endobj
xref
0 5
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000305 00000 n 
trailer
<< /Size 5 /Root 1 0 R >>
startxref
${305 + streamLength + 40}
%%EOF`;

  return Buffer.from(pdfString, 'utf-8');
}

/**
 * Generates a branded PDF receipt/voucher, stores it persistently in Cloudflare R2,
 * and returns ready-to-dispatch WhatsApp document payload metadata.
 */
export async function generateAndStorePdfDocument(
  doc: IReceiptDocumentRequest
): Promise<{ publicUrl: string; fileName: string; mimeType: string }> {
  const pdfBuffer = createSimplePdfBuffer(doc);
  const fileName = `${doc.referenceNumber.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}.pdf`;

  // Upload directly to Cloudflare R2
  const publicUrl = await uploadDirectBufferToR2(doc.tenantId, fileName, pdfBuffer, 'application/pdf');
  
  return {
    publicUrl,
    fileName,
    mimeType: 'application/pdf'
  };
}
