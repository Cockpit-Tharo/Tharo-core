'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarHeart, Loader2, ShieldCheck, ArrowRight, RotateCcw } from 'lucide-react';
import { weddingApiFetch, WeddingApiError } from '@/weds/lib/apiClient';

interface WeddingAuthGateProps {
  isDarkMode: boolean;
  initialError?: string | null;
  onAuthenticated: () => void;
}

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', 'weds.localhost']);

function isLocalDevBootstrapAllowed(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  if (typeof window === 'undefined') return false;
  return LOCAL_HOSTNAMES.has(window.location.hostname.toLowerCase());
}

function mapWeddingAuthErrorMessage(err: unknown, fallback: string): string {
  const code = err instanceof WeddingApiError ? err.code : undefined;
  switch (code) {
    case 'PLANNER_NOT_FOUND':
      return 'This email or phone is not registered with an Event Planner Studio. Ask your Agency Founder to invite you.';
    case 'PLANNER_INACTIVE':
    case 'ACCOUNT_INACTIVE':
      return 'Your Event Planner Studio account is currently inactive. Contact your Agency Founder.';
    case 'HOST_PORTAL_DISABLED':
      return 'Host Portal access is currently turned off for this wedding.';
    case 'OTP_RATE_LIMITED':
      return 'Too many OTP attempts. Please wait a few minutes and try again.';
    case 'OTP_INVALID':
    case 'INVALID_OTP':
      return 'That verification code is invalid or expired. Please try again.';
    default:
      return err instanceof Error && err.message ? err.message : fallback;
  }
}

export function clearWeddingLocalSessionStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    Object.keys(window.localStorage).forEach((key) => {
      if (
        key.startsWith('tharo_wedding_') ||
        key === 'wed_active_id' ||
        key === 'tharo_widgets_v3_wedding_os'
      ) {
        window.localStorage.removeItem(key);
      }
    });
  } catch {
    // Non-fatal in private browsing
  }
}

export async function performWeddingSignOut(): Promise<void> {
  try {
    await fetch('/api/wedding/auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Always clear client state even if network fails
  } finally {
    clearWeddingLocalSessionStorage();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tharo:wedding-auth-required'));
    }
  }
}

export const WeddingAuthGate: React.FC<WeddingAuthGateProps> = ({
  isDarkMode,
  initialError = null,
  onAuthenticated,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [step, setStep] = useState<'identifier' | 'otp'>('identifier');
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [devBootstrapping, setDevBootstrapping] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [showDevButton, setShowDevButton] = useState(false);

  useEffect(() => {
    setShowDevButton(isLocalDevBootstrapAllowed());
  }, []);

  useEffect(() => {
    if (initialError) setError(initialError);
  }, [initialError]);

  const handleRequestOtp = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = identifier.trim();
      if (!trimmed) {
        setError('Enter your registered studio email or mobile number.');
        return;
      }
      setSubmitting(true);
      setError(null);
      setDevPreviewCode(null);
      try {
        const isEmail = trimmed.includes('@');
        const res = await weddingApiFetch<{ challengeId?: string; devPreviewCode?: string }>(
          '/auth/otp/request',
          {
            method: 'POST',
            body: JSON.stringify({
              identifier: trimmed,
              identifierType: isEmail ? 'email' : 'phone',
              purpose: 'planner_auth',
            }),
          }
        );
        setChallengeId(String(res?.challengeId || ''));
        if (res?.devPreviewCode && process.env.NODE_ENV !== 'production') {
          setDevPreviewCode(String(res.devPreviewCode));
        }
        setStep('otp');
      } catch (err) {
        setError(mapWeddingAuthErrorMessage(err, 'Could not send verification code.'));
      } finally {
        setSubmitting(false);
      }
    },
    [identifier]
  );

  const handleVerifyOtp = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmedCode = otpCode.trim();
      if (!challengeId) {
        setError('Please request a verification code first.');
        return;
      }
      if (trimmedCode.length !== 6) {
        setError('Enter the 6-digit verification code sent to your studio contact.');
        return;
      }
      setSubmitting(true);
      setError(null);
      try {
        await weddingApiFetch('/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify({
            role: 'planner',
            challengeId,
            code: trimmedCode,
          }),
        });
        onAuthenticated();
      } catch (err) {
        setError(mapWeddingAuthErrorMessage(err, 'Verification failed. Please check the code.'));
      } finally {
        setSubmitting(false);
      }
    },
    [challengeId, otpCode, onAuthenticated]
  );

  const handleDevBootstrap = useCallback(async () => {
    if (!isLocalDevBootstrapAllowed()) return;
    setDevBootstrapping(true);
    setError(null);
    try {
      await weddingApiFetch('/auth/dev-bootstrap', { method: 'POST' });
      onAuthenticated();
    } catch (err) {
      setError(mapWeddingAuthErrorMessage(err, 'Local dev studio bootstrap failed.'));
    } finally {
      setDevBootstrapping(false);
    }
  }, [onAuthenticated]);

  return (
    <div
      id="wedding-shell-root"
      data-wedding-os-shell="true"
      data-wedding-surface="true"
      data-tharo-workspace="true"
      data-salon-mint-selects="true"
      className={`min-h-[100dvh] w-full flex items-center justify-center p-4 sm:p-6 ${
        isDarkMode ? 'dark bg-[#0a0a0c] text-zinc-100' : 'bg-[#f8fafc] text-[#111b21]'
      } font-sans antialiased`}
    >
      <div className="w-full max-w-[410px] rounded-2xl border border-slate-200/80 dark:border-white/[0.09] bg-white dark:bg-[#14151a] shadow-[0_24px_60px_-24px_rgba(15,23,42,0.18)] dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)] p-6 sm:p-7 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-700/10 dark:bg-teal-500/15 border border-teal-700/20 dark:border-teal-400/25 flex items-center justify-center shrink-0">
            <CalendarHeart className="w-5 h-5 text-teal-700 dark:text-teal-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
              Event Planner Studio
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
              Sign in with your invited planner email or WhatsApp mobile number.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200/90 dark:border-rose-500/30 bg-rose-50/90 dark:bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200 leading-relaxed"
          >
            {error}
          </div>
        )}

        {step === 'identifier' ? (
          <form onSubmit={handleRequestOtp} className="space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="wedding-auth-identifier"
                className="block text-xs font-medium text-slate-700 dark:text-zinc-300"
              >
                Registered Email or Mobile Number
              </label>
              <input
                id="wedding-auth-identifier"
                type="text"
                autoComplete="username"
                placeholder="planner@studio.com or +919820111222"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                disabled={submitting || devBootstrapping}
                className="w-full h-11 md:h-10 px-3.5 rounded-xl border border-slate-200/90 dark:border-white/[0.1] bg-slate-50/80 dark:bg-[#17181b] text-base md:text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || devBootstrapping}
              className="tahoe-touch-target w-full h-11 md:h-10 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending Code...</span>
                </>
              ) : (
                <>
                  <span>Send Verification Code</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3.5">
            <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#17181b] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Code sent to</div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {identifier}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('identifier');
                  setChallengeId('');
                  setOtpCode('');
                  setDevPreviewCode(null);
                  setError(null);
                }}
                className="tahoe-touch-target px-2.5 h-8 rounded-lg text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-500/10 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                Change
              </button>
            </div>

            {devPreviewCode && process.env.NODE_ENV !== 'production' && (
              <div className="rounded-xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-950/30 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between">
                <span>Local dev OTP code:</span>
                <button
                  type="button"
                  onClick={() => setOtpCode(devPreviewCode)}
                  className="font-mono font-bold tracking-widest underline cursor-pointer"
                >
                  {devPreviewCode}
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="wedding-auth-otp"
                className="block text-xs font-medium text-slate-700 dark:text-zinc-300"
              >
                6-Digit Verification Code
              </label>
              <input
                id="wedding-auth-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="Enter 6-digit code"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                disabled={submitting}
                className="w-full h-11 md:h-10 px-3.5 rounded-xl border border-slate-200/90 dark:border-white/[0.1] bg-slate-50/80 dark:bg-[#17181b] text-base md:text-sm font-mono tracking-[0.22em] text-center text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="tahoe-touch-target w-full h-11 md:h-10 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Sign In to Studio</span>
                </>
              )}
            </button>
          </form>
        )}

        {showDevButton && (
          <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2">
            <button
              type="button"
              onClick={handleDevBootstrap}
              disabled={submitting || devBootstrapping}
              className="tahoe-touch-target w-full h-10 rounded-xl border border-slate-200/90 dark:border-white/[0.12] bg-slate-50 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#1e2026] text-slate-700 dark:text-zinc-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {devBootstrapping ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Opening Local Dev Studio...</span>
                </>
              ) : (
                <span>Open Dev Studio (Local Only)</span>
              )}
            </button>
            <p className="text-[11px] text-center text-slate-500 dark:text-zinc-500">
              Available strictly on localhost in development mode.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
