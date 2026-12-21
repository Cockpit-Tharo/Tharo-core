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
