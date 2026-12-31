import rateLimit from 'express-rate-limit';

function resolveOtpRateMax(prodDefault: number, nonProdDefault = 500): number {
  const override = Number(process.env.WEDDING_OTP_RATE_LIMIT_MAX || '');
  if (Number.isFinite(override) && override > 0) {
    return Math.floor(override);
  }
  return process.env.NODE_ENV === 'production' ? prodDefault : nonProdDefault;
}

export const weddingOtpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => resolveOtpRateMax(15, 500),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many OTP requests from this IP. Please wait 15 minutes and try again.',
    code: 'OTP_RATE_LIMITED',
  },
});

export const weddingOtpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => resolveOtpRateMax(25, 500),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many OTP verification attempts. Please try again later.',
    code: 'OTP_VERIFY_RATE_LIMITED',
  },
});

export const weddingSlotClaimLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => resolveOtpRateMax(25, 500),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many slot claim attempts. Please try again later.',
    code: 'SLOT_CLAIM_RATE_LIMITED',
  },
});

export const weddingPendingZeroOtpRsvpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => resolveOtpRateMax(15, 500),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many RSVP submission attempts. Please wait a few minutes and try again.',
    code: 'PENDING_RSVP_RATE_LIMITED',
  },
});

export const weddingPendingIdUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => resolveOtpRateMax(6, 200),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many document upload attempts. Please wait a few minutes and try again.',
    code: 'PENDING_ID_UPLOAD_RATE_LIMITED',
  },
});

export const weddingPinVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => resolveOtpRateMax(10, 500),
  keyGenerator: (req) => {
    const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
    const slug = String(req.params?.slug || '').toLowerCase();
    const token = String(req.query?.t || req.headers['x-hotel-token'] || req.params?.passToken || '').slice(0, 24);
    return `pin:${ip}:${slug}:${token}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many PIN verification attempts. Please wait 15 minutes and try again.',
    code: 'PIN_RATE_LIMITED',
  },
});

export const weddingPublicPortalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: () => resolveOtpRateMax(120, 1000),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests. Please slow down and try again shortly.',
    code: 'PORTAL_RATE_LIMITED',
  },
});

export const weddingChatAiDraftLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: () => resolveOtpRateMax(20, 300),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many AI draft requests. Please wait a minute before retrying.',
    code: 'WEDDING_AI_DRAFT_RATE_LIMITED',
  },
});
