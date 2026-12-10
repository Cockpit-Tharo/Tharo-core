'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { hqFetch, setHqSessionToken } from '@/lib/hqApi';

export default function HqLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requireTotp, setRequireTotp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [meRes, cfgRes] = await Promise.all([
          hqFetch('/auth/me'),
          hqFetch<{ requireTotp?: boolean }>('/auth/config'),
        ]);
        if (!active) return;
        if (typeof cfgRes.data?.requireTotp === 'boolean') {
          setRequireTotp(cfgRes.data.requireTotp);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password || (requireTotp && totpCode.trim().length !== 6) || isSubmitting) return;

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
            : 'Invalid owner credentials or authenticator code'
        );
        return;
      }

      setHqSessionToken(res.data.accessToken);
      router.replace('/hq');
    } catch {
      setErrorMessage('Unable to reach HQ authentication service');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-10 bg-[#f6f7f9] dark:bg-[#0b0c0e] text-[#111827] dark:text-[#f4f5f7]">
      <div className="w-full max-w-[420px] rounded-[24px] border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 shadow-[0_18px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)] p-7 sm:p-8">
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
            {requireTotp
              ? 'Isolated founder sign-in with mandatory 2FA verification'
              : 'Isolated founder sign-in'}
          </p>
        </div>

        {isCheckingSession ? (
          <div className="flex items-center justify-center py-10 text-[13px] text-[#5c6670] dark:text-[#9ca3af] gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Verifying HQ session</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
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

            {requireTotp && (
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
                    maxLength={6}
                    required={requireTotp}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full h-10 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.04] pl-9 pr-3 text-[14px] font-medium tracking-[0.22em] tabular-nums outline-none focus:border-black/30 dark:focus:border-white/30"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || (requireTotp && totpCode.trim().length !== 6)}
              className="w-full h-10 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying credentials</span>
                </>
              ) : (
                <>
                  <span>Enter Owner HQ</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
