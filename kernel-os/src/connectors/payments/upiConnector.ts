/**
 * Cross-Domain Connector: Dynamic UPI Payment Generation
 * Generates official NPCI UPI Intent Links and QR Codes.
 * Zero intermediary commission when using direct P2M / VPA transfers.
 */

export interface IUPIPaymentRequest {
  merchantVpa: string;      // e.g. "clinic@okicici" or "realty@hdfcbank"
  merchantName: string;     // e.g. "Dr Saachi Clinic" or "Sunrise Realty"
  amount: number;           // Amount in INR (e.g. 1500.00)
  transactionRef: string;   // Unique internal order / appointment ID
  note?: string;            // Transaction note visible in GPay/PhonePe
}

export interface IUPIPaymentResult {
  intentUrl: string;        // Deep link for mobile app: upi://pay?...
  gpayUrl: string;          // GPay direct intent
  phonepeUrl: string;       // PhonePe direct intent
  paytmUrl: string;         // Paytm direct intent
  qrImageUrl: string;       // Universal QR Code generator link
}

export function generateUPIPaymentLink(request: IUPIPaymentRequest): IUPIPaymentResult {
  const { merchantVpa, merchantName, amount, transactionRef, note = 'Service Payment' } = request;
  const trimmedVpa = String(merchantVpa || '').trim();
  if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9._-]{2,}$/.test(trimmedVpa)) {
    throw new Error('Invalid merchantVpa format for UPI payment link');
  }

  const encodedVpa = encodeURIComponent(trimmedVpa);
  const encodedName = encodeURIComponent(merchantName);
  const encodedNote = encodeURIComponent(note);
  const encodedRef = encodeURIComponent(String(transactionRef || '').trim());
  const formattedAmount = amount.toFixed(2);

  // Standard NPCI UPI URI Specification
  const baseUpiParams = `pa=${encodedVpa}&pn=${encodedName}&am=${formattedAmount}&cu=INR&tn=${encodedNote}&tr=${encodedRef}`;
  const intentUrl = `upi://pay?${baseUpiParams}`;

  // App-specific deep links
  const gpayUrl = `tez://upi/pay?${baseUpiParams}`;
  const phonepeUrl = `phonepe://pay?${baseUpiParams}`;
  const paytmUrl = `paytmmp://upi/pay?${baseUpiParams}`;

  // Generate dynamic QR code image via free public image API
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(intentUrl)}`;

  return {
    intentUrl,
    gpayUrl,
    phonepeUrl,
    paytmUrl,
    qrImageUrl
  };
}
