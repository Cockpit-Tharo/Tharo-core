import type { IWeddingOrderGstMeta } from '../models/WeddingPaymentOrder';

export const INDIAN_GST_STATES: ReadonlyArray<{ code: string; name: string }> = [
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra & Nagar Haveli and Daman & Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman & Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
];

const STATE_BY_CODE = new Map(INDIAN_GST_STATES.map((s) => [s.code, s.name]));

export function getIndianGstStateName(code?: string): string | undefined {
  const norm = normalizeStateCode(code);
  return norm ? STATE_BY_CODE.get(norm) : undefined;
}

export function normalizeStateCode(raw?: string): string | undefined {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return undefined;
  const padded = digits.length === 1 ? `0${digits}` : digits.slice(0, 2);
  return STATE_BY_CODE.has(padded) ? padded : undefined;
}

export interface SellerGstConfig {
  legalName: string;
  gstin: string;
  stateCode: string;
  stateName: string;
  address: string;
  sacCode: string;
}

export function getSellerGstConfig(): SellerGstConfig {
  const stateCode =
    normalizeStateCode(process.env.THARO_SELLER_STATE_CODE || '27') || '27';
  return {
    legalName:
      (process.env.THARO_SELLER_LEGAL_NAME || 'Tharo Technologies LLP').trim() ||
      'Tharo Technologies LLP',
    gstin:
      (process.env.THARO_SELLER_GSTIN || '27AABCT0000A1Z5')
        .trim()
        .toUpperCase() || '27AABCT0000A1Z5',
    stateCode,
    stateName: getIndianGstStateName(stateCode) || 'Maharashtra',
    address:
      (
        process.env.THARO_SELLER_ADDRESS ||
        'Level 8, Trade Tower, BKC, Mumbai, Maharashtra 400051, India'
      ).trim() || 'Mumbai, Maharashtra 400051, India',
    sacCode: '998314',
  };
}

export interface BuyerGstProfileInput {
  legalName?: string;
  agencyName?: string;
  gstin?: string;
  billingStateCode?: string;
  billingStateName?: string;
  billingAddress?: string;
}

export function resolveBuyerGstState(buyer: BuyerGstProfileInput): {
  buyerGstin?: string;
  buyerStateCode?: string;
  buyerStateName?: string;
} {
  const cleanGstin = String(buyer.gstin || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 15);
  const gstinPrefix = cleanGstin.length >= 2 ? normalizeStateCode(cleanGstin.slice(0, 2)) : undefined;
  const explicitCode = normalizeStateCode(buyer.billingStateCode);
  const buyerStateCode = gstinPrefix || explicitCode;
  const buyerStateName =
    (buyerStateCode ? getIndianGstStateName(buyerStateCode) : undefined) ||
    (buyer.billingStateName ? String(buyer.billingStateName).trim() : undefined);

  return {
    buyerGstin: cleanGstin || undefined,
    buyerStateCode,
    buyerStateName,
  };
}

export interface GstCalculationResult {
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  totalPaise: number;
  taxType: 'CGST_SGST' | 'IGST';
  gstMeta: IWeddingOrderGstMeta;
}

/**
 * Computes exact integer-paise 18% GST:
 * - Same state as Seller (default Maharashtra `27`): CGST 9% + SGST 9%
 * - Different or unspecified state: IGST 18%
 */
export function calculateWeddingGstPaise(
  subtotalPaise: number,
  buyer: BuyerGstProfileInput
): GstCalculationResult {
  const safeSubtotal = Math.max(0, Math.round(Number(subtotalPaise || 0)));
  const seller = getSellerGstConfig();
  const { buyerGstin, buyerStateCode, buyerStateName } = resolveBuyerGstState(buyer);

  const isIntraState = Boolean(buyerStateCode && buyerStateCode === seller.stateCode);
  const cgstPaise = isIntraState ? Math.round((safeSubtotal * 9) / 100) : 0;
  const sgstPaise = isIntraState ? Math.round((safeSubtotal * 9) / 100) : 0;
  const igstPaise = isIntraState ? 0 : Math.round((safeSubtotal * 18) / 100);
  const totalTaxPaise = cgstPaise + sgstPaise + igstPaise;
  const totalPaise = safeSubtotal + totalTaxPaise;
  const taxType: 'CGST_SGST' | 'IGST' = isIntraState ? 'CGST_SGST' : 'IGST';

  const buyerLegalName =
    String(buyer.legalName || buyer.agencyName || 'Wedding Agency').trim() || 'Wedding Agency';
  const placeOfSupply = buyerStateCode
    ? `${buyerStateName || 'India'} (${buyerStateCode})`
    : buyerStateName || 'Inter-State (Outside Maharashtra)';

  return {
    subtotalPaise: safeSubtotal,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalTaxPaise,
    totalPaise,
    taxType,
    gstMeta: {
      sellerLegalName: seller.legalName,
      sellerGstin: seller.gstin,
      sellerStateCode: seller.stateCode,
      sellerStateName: seller.stateName,
      sellerAddress: seller.address,
      buyerLegalName,
      ...(buyerGstin ? { buyerGstin } : {}),
      ...(buyerStateCode ? { buyerStateCode } : {}),
      ...(buyerStateName ? { buyerStateName } : {}),
      ...(buyer.billingAddress?.trim() ? { buyerAddress: buyer.billingAddress.trim() } : {}),
      sacCode: seller.sacCode,
      placeOfSupply,
      taxType,
      cgstRatePct: isIntraState ? 9 : 0,
      sgstRatePct: isIntraState ? 9 : 0,
      igstRatePct: isIntraState ? 0 : 18,
    },
  };
}

export function formatPaiseToInrAmount(paise: number): string {
  const safe = Math.round(Number(paise || 0));
  const rupees = safe / 100;
  return rupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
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

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o ? ` ${ONES[o]}` : ''}`.trim();
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const remainder = num % 100;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (remainder > 0) parts.push(twoDigitsToWords(remainder));

  return parts.join(' ').trim();
}

export function paiseToIndianWords(paise: number): string {
  const safe = Math.max(0, Math.round(Number(paise || 0)));
  const rupees = Math.floor(safe / 100);
  const remPaise = safe % 100;
  const rupeePart = `Rupees ${integerToIndianWords(rupees)}`;
  if (remPaise > 0) {
    return `${rupeePart} and ${twoDigitsToWords(remPaise)} Paise Only`;
  }
  return `${rupeePart} Only`;
}
