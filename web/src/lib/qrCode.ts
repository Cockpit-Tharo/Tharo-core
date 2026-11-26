/**
 * Shared NPCI UPI deep-link URI builder and ISO/IEC 18004 QR Code matrix export.
 * Zero intermediary commission when collecting directly via merchant/personal VPA.
 */
import { generateQrMatrix } from './qrMatrix';

export { generateQrMatrix };

export function generateUpiUri(params: {
  pa: string;        // VPA address (e.g. merchant@okaxis)
  pn: string;        // Payee name (e.g. Tharo Salon & Spa)
  am?: number;       // Amount (omitted when <= 0 so UPI apps allow custom entry)
  tn?: string;       // Transaction note / Invoice #
  tr?: string;       // Unique transaction reference
  cu?: string;       // Currency (default INR)
}): string {
  const currency = params.cu || 'INR';
  const parts = [
    `pa=${encodeURIComponent(params.pa.trim())}`,
    `pn=${encodeURIComponent(params.pn.trim() || 'Merchant')}`,
  ];
  if (typeof params.am === 'number' && Number.isFinite(params.am) && params.am > 0) {
    parts.push(`am=${params.am.toFixed(2)}`);
  }
  parts.push(`cu=${encodeURIComponent(currency)}`);
  if (params.tn?.trim()) {
    parts.push(`tn=${encodeURIComponent(params.tn.trim())}`);
  }
  if (params.tr?.trim()) {
    parts.push(`tr=${encodeURIComponent(params.tr.trim())}`);
  }
  return `upi://pay?${parts.join('&')}`;
}
