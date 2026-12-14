const FORMULA_PREFIX_RE = /^[\s\u00A0]*[=+\-@]/;

/**
 * Escapes a single CSV cell for RFC-4180 compliance and neutralizes spreadsheet formula
 * injection prefixes (`=`, `+`, `-`, `@`) by prepending an apostrophe inside quotes.
 */
export function escapeCsvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return '""';
  const str = String(raw);
  const safe =
    typeof raw === 'number'
      ? str
      : FORMULA_PREFIX_RE.test(str)
        ? `'${str}`
        : str;
  return `"${safe.replace(/"/g, '""')}"`;
}
