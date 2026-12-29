'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { hqFetch, setHqSessionToken } from '@/lib/hqApi';
import {
  isWebAuthnSupported,
  verifyBrowserPasskey,
  type HqPasskeyRequestOptionsJSON,
} from '@/lib/hqPasskeyClient';

type LoginStep = 'credentials' | 'passkey' | 'totp';

interface PasskeyChallengeState {
  challengeToken: string;
  options: HqPasskeyRequestOptionsJSON;
  hasTotpFallback: boolean;
  deviceCount: number;
}

export default function HqLoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<LoginStep>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requireTotp, setRequireTotp] = useState(false);
  const [sessionHours, setSessionHours] = useState(12);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [passkeyChallenge, setPasskeyChallenge] = useState<PasskeyChallengeState | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [meRes, cfgRes] = await Promise.all([
          hqFetch('/auth/me'),
          hqFetch<{ requireTotp?: boolean; sessionHours?: number }>('/auth/config'),
        ]);
        if (!active) return;
        if (typeof cfgRes.data?.requireTotp === 'boolean') {
          setRequireTotp(cfgRes.data.requireTotp);
        }
        if (typeof cfgRes.data?.sessionHours === 'number') {
          setSessionHours(cfgRes.data.sessionHours);
        }
        if (meRes.ok) {
          router.replace('/hq');
          return;
        }
      } finally {
        if (active) setIsCheckingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [router]);

  const runPasskeyVerification = useCallback(
    async (challengeState: PasskeyChallengeState) => {
      if (!isWebAuthnSupported()) {
        setErrorMessage(
          challengeState.hasTotpFallback
            ? 'This browser does not support Passkeys. Use your 6-digit authenticator code instead.'
            : 'This browser does not support Passkeys. Open HQ over HTTPS in Chrome, Safari, or Edge.'
        );
        return;
      }

      setErrorMessage('');
      setIsSubmitting(true);
      try {
        const credential = await verifyBrowserPasskey(challengeState.options);
        const verifyRes = await hqFetch<{ accessToken?: string; error?: string; code?: string }>(
          '/auth/passkey/verify',
          {
            method: 'POST',
            body: JSON.stringify({
              passkeyChallengeToken: challengeState.challengeToken,
              credential,
            }),
          }
        );

        if (!verifyRes.ok || !verifyRes.data?.accessToken) {
          setErrorMessage(
            verifyRes.data?.error || 'Passkey verification failed. Try again or use authenticator code.'
          );
          if (verifyRes.data?.code === 'HQ_PASSKEY_CHALLENGE_EXPIRED') {
            setPasskeyChallenge(null);
            setStep('credentials');
          }
          return;
        }

        setHqSessionToken(verifyRes.data.accessToken);
        router.replace('/hq');
      } catch (err: any) {
        const msg = err instanceof Error ? err.message : 'Passkey prompt cancelled.';
        setErrorMessage(msg);
      } finally {
        setIsSubmitting(false);
      }
    },
    [router]
  );

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password || isSubmitting) return;

    setErrorMessage('');
    setInfoMessage('');
    setIsSubmitting(true);

    try {
      const res = await hqFetch<{
        accessToken?: string;
        requiresPasskey?: boolean;
        requiresTotp?: boolean;
        passkeyChallengeToken?: string;
        options?: HqPasskeyRequestOptionsJSON;
        hasTotpFallback?: boolean;
        deviceCount?: number;
        error?: string;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      if (res.ok && res.data?.requiresPasskey && res.data.passkeyChallengeToken && res.data.options) {
        const nextChallenge: PasskeyChallengeState = {
          challengeToken: res.data.passkeyChallengeToken,
          options: res.data.options,
          hasTotpFallback: Boolean(res.data.hasTotpFallback),
          deviceCount: Number(res.data.deviceCount || 1),
        };
        setPasskeyChallenge(nextChallenge);
        setStep('passkey');
        setIsSubmitting(false);
        void runPasskeyVerification(nextChallenge);
        return;
      }

      if (res.data?.requiresTotp) {
        setInfoMessage(
          'Enter your 6-digit authenticator code to finish signing in. You can bind Touch ID or Face ID inside HQ right after.'
        );
        setStep('totp');
        return;
      }

      if (!res.ok || !res.data?.accessToken) {
        setErrorMessage(
          typeof res.data?.error === 'string' && res.data.error.trim()
            ? res.data.error
            : 'Invalid owner credentials.'
        );
        return;
      }

      setHqSessionToken(res.data.accessToken);
      router.replace('/hq');
    } catch {
      setErrorMessage('Unable to reach HQ authentication service.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTotpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password || totpCode.trim().length !== 6 || isSubmitting) return;

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const res = await hqFetch<{ accessToken?: string; error?: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password,
          totpCode: totpCode.trim(),
        }),
      });

      if (!res.ok || !res.data?.accessToken) {
        setErrorMessage(
          typeof res.data?.error === 'string' && res.data.error.trim()
            ? res.data.error
            : 'Invalid or expired 6-digit authenticator code.'
        );
        return;
      }

      setHqSessionToken(res.data.accessToken);
      router.replace('/hq');
    } catch {
      setErrorMessage('Unable to reach HQ authentication service.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetToCredentials = () => {
    setStep('credentials');
    setPasskeyChallenge(null);
    setTotpCode('');
    setErrorMessage('');
    setInfoMessage('');
  };

  return (
    <main className="fixed inset-0 h-[100dvh] w-full overflow-y-auto bg-[#f6f7f9] dark:bg-[#0b0c0e] text-[#111827] dark:text-[#f4f5f7]">
      <div className="min-h-full w-full flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[428px] rounded-[24px] border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 shadow-[0_18px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)] p-7 sm:p-8">
          <div className="mb-6">
            <div className="flex items-center justify-between mb-4">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#111827] dark:bg-white text-white dark:text-[#111827]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <button
                type="button"
                onClick={() => router.push('/')}
                className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.04] text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.08]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Workspace</span>
              </button>
            </div>
            <h1 className="text-[22px] font-semibold tracking-[-0.02em] leading-snug">
              Tharo Owner Control Plane
            </h1>
            <p className="mt-1.5 text-[13px] text-[#5c6670] dark:text-[#9ca3af] leading-relaxed">
              {step === 'passkey'
                ? 'Confirm with your registered Touch ID, Face ID, or device passkey.'
                : step === 'totp'
                  ? 'Verify with your 6-digit authenticator code.'
                  : requireTotp
                    ? `Isolated founder sign-in with Passkey or authenticator verification (${sessionHours}h session).`
                    : `Isolated founder sign-in (${sessionHours}h session).`}
            </p>
          </div>

          {isCheckingSession ? (
            <div className="flex items-center justify-center py-10 text-[13px] text-[#5c6670] dark:text-[#9ca3af] gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Verifying HQ session</span>
            </div>
          ) : step === 'passkey' && passkeyChallenge ? (
            <div className="space-y-4">
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-500/30 bg-amber-50/90 dark:bg-amber-950/35 px-3.5 py-2.5 text-[13px] text-amber-900 dark:text-amber-200 leading-snug"
                >
                  {errorMessage}
                </div>
              )}

              <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[#f7f8fa] dark:bg-white/[0.03] p-5 text-center space-y-3">
                <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111827] dark:bg-white text-white dark:text-[#111827]">
                  <Fingerprint className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-[14px] font-semibold">Biometric confirmation required</p>
                  <p className="mt-1 text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
                    Signing in as <span className="font-medium text-[#111827] dark:text-white">{email.trim()}</span> ({passkeyChallenge.deviceCount} registered {passkeyChallenge.deviceCount === 1 ? 'device' : 'devices'}).
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void runPasskeyVerification(passkeyChallenge)}
                className="w-full h-10 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Waiting for Touch ID / Passkey</span>
                  </>
                ) : (
                  <>
                    <Fingerprint className="h-4 w-4" />
                    <span>Verify with Fingerprint / Passkey</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between pt-1 text-[12px]">
                <button
                  type="button"
                  onClick={handleResetToCredentials}
                  className="text-[#5c6670] dark:text-[#9ca3af] hover:text-[#111827] dark:hover:text-white font-medium"
                >
                  Change account
                </button>
                {passkeyChallenge.hasTotpFallback && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage('');
                      setInfoMessage('Enter your 6-digit authenticator backup code.');
                      setStep('totp');
                    }}
                    className="text-[#111827] dark:text-white font-semibold hover:underline"
                  >
                    Use authenticator code instead
                  </button>
                )}
              </div>
            </div>
          ) : step === 'totp' ? (
            <form onSubmit={handleTotpSubmit} className="space-y-4">
              {infoMessage && !errorMessage && (
                <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#f7f8fa] dark:bg-white/[0.04] px-3.5 py-2.5 text-[12px] text-[#374151] dark:text-[#d1d5db] leading-snug">
                  {infoMessage}
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-500/30 bg-amber-50/90 dark:bg-amber-950/35 px-3.5 py-2.5 text-[13px] text-amber-900 dark:text-amber-200 leading-snug"
                >
                  {errorMessage}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="hq-totp"
                  className="block text-[12px] font-medium text-[#374151] dark:text-[#d1d5db]"
                >
                  6-digit authenticator code
                </label>
                <div className="relative flex items-center">
                  <KeyRound className="pointer-events-none absolute left-3 h-4 w-4 text-[#6b7280] dark:text-[#9ca3af]" />
                  <input
                    id="hq-totp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={6}
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full h-10 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.04] pl-9 pr-3 text-[14px] font-medium tracking-[0.22em] tabular-nums outline-none focus:border-black/30 dark:focus:border-white/30"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || totpCode.trim().length !== 6}
                className="w-full h-10 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Verifying code</span>
                  </>
                ) : (
                  <>
                    <span>Verify &amp; Enter HQ</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-between pt-1 text-[12px]">
                <button
                  type="button"
                  onClick={handleResetToCredentials}
                  className="text-[#5c6670] dark:text-[#9ca3af] hover:text-[#111827] dark:hover:text-white font-medium"
                >
                  Back to credentials
                </button>
                {passkeyChallenge && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage('');
                      setStep('passkey');
                    }}
                    className="text-[#111827] dark:text-white font-semibold hover:underline"
                  >
                    Use Passkey instead
                  </button>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={handleCredentialsSubmit} className="space-y-4">
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-500/30 bg-amber-50/90 dark:bg-amber-950/35 px-3.5 py-2.5 text-[13px] text-amber-900 dark:text-amber-200 leading-snug"
                >
                  {errorMessage}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="hq-email"
                  className="block text-[12px] font-medium text-[#374151] dark:text-[#d1d5db]"
                >
                  Founder email
                </label>
                <div className="relative flex items-center">
                  <Mail className="pointer-events-none absolute left-3 h-4 w-4 text-[#6b7280] dark:text-[#9ca3af]" />
                  <input
                    id="hq-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="founder@tharo.tech"
                    className="w-full h-10 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.04] pl-9 pr-3 text-[13px] outline-none focus:border-black/30 dark:focus:border-white/30"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="hq-password"
                  className="block text-[12px] font-medium text-[#374151] dark:text-[#d1d5db]"
                >
                  Password
                </label>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3 h-4 w-4 text-[#6b7280] dark:text-[#9ca3af]" />
                  <input
                    id="hq-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full h-10 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.04] pl-9 pr-10 text-[13px] outline-none focus:border-black/30 dark:focus:border-white/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#6b7280] hover:text-[#111827] dark:text-[#9ca3af] dark:hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !email.trim() || !password}
                className="w-full h-10 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Checking credentials</span>
                  </>
                ) : (
                  <>
                    <span>Continue to Owner HQ</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
