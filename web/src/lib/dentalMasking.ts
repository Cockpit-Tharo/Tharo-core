/**
 * Role-based PII masking helper for Dental Clinic OS.
 * Masks middle digits of patient phone numbers for non-privileged roles
 * (e.g. receptionists and junior clinical staff without Export Patient Data rights).
 */
export function shouldMaskPatientPii(userRole?: string, additionalPrivileges?: string[]): boolean {
  if (!userRole) return false;
  const upper = userRole.toUpperCase();
  if (upper === 'SUPER_ADMIN' || upper === 'TENANT_ADMIN' || upper === 'CLINIC_ADMIN') {
    return false;
  }
  if (Array.isArray(additionalPrivileges) && additionalPrivileges.includes('Export Patient Data')) {
    return false;
  }
  return true;
}

export function formatPatientPhone(
  phone?: string,
  maskPii = false
): string {
  if (!phone) return 'No phone recorded';
  if (!maskPii) return phone;

  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7) return '••••••';

  const prefix = trimmed.startsWith('+') ? `+${digits.slice(0, Math.max(2, digits.length - 10))} ` : '';
  const local = digits.slice(-10);
  if (local.length === 10) {
    return `${prefix}${local.slice(0, 3)}•• ••${local.slice(-3)}`.trim();
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-2)}`;
}
