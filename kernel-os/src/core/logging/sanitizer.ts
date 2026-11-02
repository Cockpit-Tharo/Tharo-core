/**
 * Sanitizer & PII Redaction Engine
 * 
 * Provides automated source-level redaction for sensitive credentials,
 * authentication tokens, and personally identifiable information (PII).
 * Ensures that logs sent to stdout (Render logs) or developer terminals
 * never leak confidential clinic or patient details.
 */

const SECRET_KEY_PATTERNS = [
  /password/i,
  /secret/i,
  /token/i,
  /authorization/i,
  /bearer/i,
  /apikey/i,
  /api_key/i,
  /privatekey/i,
  /private_key/i,
  /accesstoken/i,
  /access_token/i,
  /refreshtoken/i,
  /refresh_token/i,
  /cvv/i,
  /cardnumber/i,
  /card_number/i,
  /webhookverifytoken/i,
  /webhook_verify_token/i
];

/**
 * Masks an Indian or international phone number.
 * Example: "+919876543210" -> "+91 98765 ***10"
 * Example: "9876543210" -> "98765 ***10"
 */
export function maskPhoneNumber(phone?: string | null): string {
  if (!phone || typeof phone !== 'string') return '';
  const clean = phone.trim().replace(/[\s\-]/g, '');
  if (clean.length < 8) return '***';

  if (clean.startsWith('+91') && clean.length >= 12) {
    return `+91 ${clean.slice(3, 7)} ***${clean.slice(-2)}`;
  }

  if (clean.length === 10) {
    return `${clean.slice(0, 4)} ***${clean.slice(-2)}`;
  }

  const visibleHead = clean.slice(0, Math.min(4, Math.floor(clean.length / 2)));
  const visibleTail = clean.slice(-2);
  return `${visibleHead}***${visibleTail}`;
}

/**
 * Masks a person's full name.
 * Example: "Ramesh Kumar" -> "R**** K****"
 */
export function maskName(name?: string | null): string {
  if (!name || typeof name !== 'string') return '';
  const parts = name.trim().split(/\s+/);
  return parts
    .map((part) => {
      if (part.length <= 1) return part;
      return `${part[0]}****`;
    })
    .join(' ');
}

/**
 * Recursively redacts sensitive keys and values from an object, array, or primitive.
 * Safe against circular references.
 */
export function redactSensitiveData(data: any, depth = 0, seen = new WeakSet()): any {
  if (depth > 6) return '[MAX_DEPTH_REACHED]';
  if (data === null || data === undefined) return data;

  if (typeof data === 'string') {
    // Check if string looks like an authorization header or bearer token
    if (/bearer\s+[a-z0-9_\-\.]{10,}/i.test(data)) {
      return data.replace(/bearer\s+[a-z0-9_\-\.]+/gi, 'Bearer ***');
    }
    // Check if string looks like an Indian mobile number
    if (/^(\+91[\-\s]?)?[6-9]\d{9}$/.test(data.replace(/[\s\-]/g, ''))) {
      return maskPhoneNumber(data);
    }
    return data;
  }

  if (typeof data !== 'object') {
    return data;
  }

  if (seen.has(data)) {
    return '[CIRCULAR]';
  }
  seen.add(data);

  if (Array.isArray(data)) {
    return data.map((item) => redactSensitiveData(item, depth + 1, seen));
  }

  const sanitized: Record<string, any> = {};
  for (const key of Object.keys(data)) {
    const isSecretKey = SECRET_KEY_PATTERNS.some((pattern) => pattern.test(key));
    if (isSecretKey) {
      sanitized[key] = '***';
    } else if (key.toLowerCase().includes('phone')) {
      sanitized[key] = maskPhoneNumber(data[key]);
    } else if (key.toLowerCase() === 'customername' || key.toLowerCase() === 'patientname') {
      sanitized[key] = maskName(data[key]);
    } else {
      sanitized[key] = redactSensitiveData(data[key], depth + 1, seen);
    }
  }

  return sanitized;
}
