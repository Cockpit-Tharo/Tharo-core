/**
 * Pure TypeScript India-first deterministic formatters & parsers.
 * ZERO LLM arithmetic or date invention — all currency, dates, phones, and masking happen here.
 */

export function formatINR(amount: number | string | null | undefined): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₹0';
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1_00_00_000) {
    const cr = abs / 1_00_00_000;
    return `${sign}₹${cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(2)} Cr`;
  }
  if (abs >= 1_00_000) {
    const lakh = abs / 1_00_000;
    return `${sign}₹${lakh % 1 === 0 ? lakh.toFixed(0) : lakh.toFixed(2)} L`;
  }
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

export function formatINRExact(amount: number | string | null | undefined): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₹0';
  const sign = num < 0 ? '-' : '';
  return `${sign}₹${Math.round(Math.abs(num)).toLocaleString('en-IN')}`;
}

/**
 * Parses Indian currency expressions like "2.5 Cr", "85 Lakhs", "45L", "₹1,20,000", "50k"
 * into exact INR rupees. Returns null if unparseable (never hallucinates).
 */
export function parseIndianCurrency(input: unknown): number | null {
  if (typeof input === 'number' && Number.isFinite(input) && input >= 0) return input;
  if (typeof input !== 'string') return null;
  const cleaned = input.trim().toLowerCase().replace(/[₹,\s]/g, '');
  if (!cleaned) return null;

  const crMatch = cleaned.match(/^(\d+(?:\.\d+)?)(cr|crore|crores)$/);
  if (crMatch) return Math.round(parseFloat(crMatch[1]) * 1_00_00_000);

  const lakhMatch = cleaned.match(/^(\d+(?:\.\d+)?)(l|lac|lacs|lakh|lakhs)$/);
  if (lakhMatch) return Math.round(parseFloat(lakhMatch[1]) * 1_00_000);

  const kMatch = cleaned.match(/^(\d+(?:\.\d+)?)(k|thousand)$/);
  if (kMatch) return Math.round(parseFloat(kMatch[1]) * 1_000);

  const plainNum = Number(cleaned);
  if (Number.isFinite(plainNum) && plainNum >= 0) return Math.round(plainNum);
  return null;
}

const PLACEHOLDER_PHONE_PATTERNS = [
  /x{3,}/i,
  /\*{3,}/,
  /not[_\s-]?provided/i,
  /unknown/i,
  /dummy/i,
  /placeholder/i,
  /tbd/i,
  /n\/?a/i
];

/**
 * Checks whether raw input contains a genuine, non-placeholder 10-digit phone number.
 * Strictly rejects masked placeholders like "98XXXXXXXX", "0000000000", "9999999999", "1234567890".
 */
export function isValidIndianPhoneInput(raw: unknown): boolean {
  if (!raw) return false;
  const s = String(raw).trim();
  if (!s) return false;
  if (PLACEHOLDER_PHONE_PATTERNS.some((rx) => rx.test(s))) return false;
  if (/[a-zA-Z]/.test(s.replace(/^tel:/i, ''))) return false;
  const digits = s.replace(/\D/g, '');
  let local10 = '';
  if (digits.length === 10) {
    local10 = digits;
  } else if (digits.length === 12 && digits.startsWith('91')) {
    local10 = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    local10 = digits.slice(1);
  } else {
    return false;
  }
  if (!/^[6-9]\d{9}$/.test(local10)) return false;
  // Reject repeated single digits (e.g. 9999999999, 8888888888) and trivial sequences
  if (/^(\d)\1{9}$/.test(local10)) return false;
  if (local10 === '9876543210' || local10 === '1234567890' || local10 === '9800000000') return false;
  return true;
}

/**
 * Normalizes Indian phone numbers to +91XXXXXXXXXX when 10 valid digits are present.
 * Returns empty string for masked/placeholder inputs like "98XXXXXXXX" or "NOT_PROVIDED".
 */
export function normalizeIndianPhone(raw: unknown): string {
  if (!raw) return '';
  const s = String(raw).trim();
  if (PLACEHOLDER_PHONE_PATTERNS.some((rx) => rx.test(s))) return '';
  const digits = s.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return isValidIndianPhoneInput(digits) ? `+91${digits}` : '';
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) {
    return isValidIndianPhoneInput(digits) ? `+${digits}` : '';
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) {
    return isValidIndianPhoneInput(digits) ? `+91${digits.slice(1)}` : '';
  }
  if (/^0{6,}$/.test(digits)) return '';
  return digits.length >= 10 && !/[a-zA-Z]/.test(s) ? s : '';
}

export function maskPhone(phone: string | undefined | null): string {
  if (!phone) return 'Masked';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `+91 ••••••${digits.slice(-4)}`;
}

export function maskIdentifier(val: string | undefined | null): string {
  if (!val) return 'Not provided';
  const s = String(val).trim();
  if (s.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, s.length - 4))}${s.slice(-4)}`;
}

/**
 * Formats a Date into DD-MM-YYYY in Asia/Kolkata timezone.
 */
export function formatIndianDate(dateInput: Date | string | number | undefined | null): string {
  if (!dateInput) return 'Not set';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return 'Not set';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).formatToParts(d);
  const dd = parts.find((p) => p.type === 'day')?.value || '01';
  const mm = parts.find((p) => p.type === 'month')?.value || '01';
  const yyyy = parts.find((p) => p.type === 'year')?.value || '2026';
  return `${dd}-${mm}-${yyyy}`;
}

export function formatIndianDateTime(dateInput: Date | string | number | undefined | null): string {
  if (!dateInput) return 'Not set';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return 'Not set';
  const dateStr = formatIndianDate(d);
  const timeStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(d);
  return `${dateStr}, ${timeStr}`;
}

/**
 * Resolves ISO date strings or natural IST phrases ("today", "tomorrow", "kal", "parso", "day after tomorrow",
 * "next monday") + optional time ("4 pm", "16:30", "11:15 am") into a clean Date.
 */
export function parseIndianDateTime(dateText?: string | null, timeText?: string | null): Date | null {
  const now = new Date();
  let base: Date | null = null;

  const rawDate = String(dateText || '').trim().toLowerCase();
  const rawTime = String(timeText || '').trim().toLowerCase();

  if (!rawDate && !rawTime) return null;

  if (!rawDate || rawDate === 'today' || rawDate === 'aaj') {
    base = new Date(now);
  } else if (rawDate === 'tomorrow' || rawDate === 'kal' || rawDate === 'tmrw') {
    base = new Date(now);
    base.setDate(base.getDate() + 1);
  } else if (rawDate === 'parso' || rawDate === 'day after tomorrow') {
    base = new Date(now);
    base.setDate(base.getDate() + 2);
  } else if (/^\d{2}-\d{2}-\d{4}$/.test(rawDate)) {
    const [dd, mm, yyyy] = rawDate.split('-').map(Number);
    base = new Date(Date.UTC(yyyy, mm - 1, dd, 5, 30, 0)); // 11:00 IST default
  } else {
    const parsed = new Date(dateText!);
    if (!Number.isNaN(parsed.getTime())) {
      base = parsed;
    } else {
      // Check weekday ("monday", "next friday", etc.)
      const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      const dayIdx = weekdays.findIndex((w) => rawDate.includes(w));
      if (dayIdx >= 0) {
        base = new Date(now);
        let diff = (dayIdx - base.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        base.setDate(base.getDate() + diff);
      }
    }
  }

  if (!base) return null;

  if (rawTime) {
    const match12 = rawTime.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|baje)?/i);
    if (match12) {
      let hours = parseInt(match12[1], 10);
      const mins = match12[2] ? parseInt(match12[2], 10) : 0;
      const meridiem = (match12[3] || '').toLowerCase();
      if (meridiem === 'pm' && hours < 12) hours += 12;
      if (meridiem === 'am' && hours === 12) hours = 0;
      // Compute IST offset (+05:30) safely from the target calendar date
      const istParts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(base);
      const hh = String(Math.min(23, Math.max(0, hours))).padStart(2, '0');
      const mm = String(Math.min(59, Math.max(0, mins))).padStart(2, '0');
      const isoWithIst = `${istParts}T${hh}:${mm}:00+05:30`;
      const exact = new Date(isoWithIst);
      if (!Number.isNaN(exact.getTime())) return exact;
    }
  }

  return base;
}

export function getTodayIstIsoDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

/**
 * Pure-TS deterministic Indian brokerage split + GST + TDS calculator.
 */
export function calculateBrokerageBreakdown(params: {
  dealValueInr: number;
  brokeragePct: number;
  subBrokerSharePct?: number;
  gstPct?: number;
  tdsPct?: number;
}) {
  const dealValue = Math.max(0, Number(params.dealValueInr) || 0);
  const brokeragePct = Math.max(0, Math.min(25, Number(params.brokeragePct) || 0));
  const subBrokerSharePct = Math.max(0, Math.min(100, Number(params.subBrokerSharePct) || 0));
  const gstPct = params.gstPct !== undefined ? Math.max(0, Math.min(28, Number(params.gstPct))) : 18;
  const tdsPct = params.tdsPct !== undefined ? Math.max(0, Math.min(20, Number(params.tdsPct))) : 5;

  const grossBrokerage = Math.round((dealValue * brokeragePct) / 100);
  const gstAmount = Math.round((grossBrokerage * gstPct) / 100);
  const invoiceTotalWithGst = grossBrokerage + gstAmount;
  const tdsAmount = Math.round((grossBrokerage * tdsPct) / 100);
  const netReceivableFromDeveloper = invoiceTotalWithGst - tdsAmount;
  const subBrokerPayout = Math.round((grossBrokerage * subBrokerSharePct) / 100);
  const agencyRetainedBeforeTax = grossBrokerage - subBrokerPayout;

  return {
    dealValueInr: dealValue,
    brokeragePct,
    grossBrokerage,
    gstPct,
    gstAmount,
    invoiceTotalWithGst,
    tdsPct,
    tdsAmount,
    netReceivableFromDeveloper,
    subBrokerSharePct,
    subBrokerPayout,
    agencyRetainedBeforeTax
  };
}
