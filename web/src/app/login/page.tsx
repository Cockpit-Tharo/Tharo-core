'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, Lock, Mail, ArrowRight, User, KeyRound } from 'lucide-react';
import { clearStoredAuth, storeAuthSession, tryRefreshAccessToken, logoutAndRedirect } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [requiresTotp, setRequiresTotp] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  const navigateAfterAuth = () => {
    if (typeof window !== 'undefined') {
      const nextParam = new URLSearchParams(window.location.search).get('next');
      if (nextParam && /^\/(?![/\\])/.test(nextParam)) {
        router.replace(nextParam);
        return;
      }
    }
    router.replace('/');
  };

  useEffect(() => {
    let active = true;
    const isSwitchMode =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('switch') === '1';
    if (isSwitchMode) {
      setIsCheckingSession(false);
      return () => {
        active = false;
      };
    }
    (async () => {
      try {
        const refreshed = await tryRefreshAccessToken();
        if (active && refreshed) {
          navigateAfterAuth();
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
    if (!email.trim() || !password || isSubmitting) return;
    if (mode === 'register' && name.trim().length < 2) {
      setErrorMessage('Please enter your full name (minimum 2 characters).');
      return;
    }
    const cleanTotp = totpCode.replace(/\D/g, '').slice(0, 6);
    if (mode === 'login' && requiresTotp && cleanTotp.length !== 6) {
      setErrorMessage('Please enter the 6-digit authenticator code.');
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { name: name.trim(), email: email.trim(), password }
          : {
              email: email.trim(),
              password,
              ...(requiresTotp && cleanTotp ? { totpCode: cleanTotp } : {}),
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (
        mode === 'login' &&
        res.status === 401 &&
        (data?.requires2FA || data?.code === 'TOTP_REQUIRED')
      ) {
        setRequiresTotp(true);
        setTotpCode('');
        setErrorMessage('');
        return;
      }

      if (!res.ok || !data?.accessToken) {
        const errMsg =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : mode === 'register'
            ? 'Unable to create account'
            : 'Invalid email or password';
        setErrorMessage(errMsg);
        return;
      }

      clearStoredAuth();
      storeAuthSession({
        accessToken: data.accessToken,
        user: data.user || null,
      });
      navigateAfterAuth();
    } catch {
      setErrorMessage('Unable to reach authentication service. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-10 bg-[#f6f7f9] dark:bg-[#0b0c0e] text-[#111827] dark:text-[#f4f5f7]">
      <div className="w-full max-w-[400px] rounded-[24px] border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 shadow-[0_18px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)] p-7 sm:p-8">
        <div className="mb-5">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-sm font-semibold tracking-tight mb-4">
            T
          </div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] leading-snug">
            {mode === 'register' ? 'Create your Tharo account' : 'Sign in to Tharo OS'}
          </h1>
          <p className="mt-1.5 text-[13px] text-[#5c6670] dark:text-[#9ca3af] leading-relaxed">
            {mode === 'register'
              ? 'Sign up to start a workspace or accept a team invitation'
              : 'Enter your workspace credentials to continue'}
          </p>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMessage('');
            }}
            className={`h-8 rounded-lg text-[12px] font-semibold transition cursor-pointer ${
              mode === 'login'
                ? 'bg-white dark:bg-[#1f222b] text-[#111827] dark:text-white shadow-xs'
                : 'text-[#5c6670] dark:text-[#9ca3af]'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setRequiresTotp(false);
              setTotpCode('');
              setErrorMessage('');
            }}
            className={`h-8 rounded-lg text-[12px] font-semibold transition cursor-pointer ${
              mode === 'register'
                ? 'bg-white dark:bg-[#1f222b] text-[#111827] dark:text-white shadow-xs'
                : 'text-[#5c6670] dark:text-[#9ca3af]'
            }`}
          >
            Create account
          </button>
        </div>

        {isCheckingSession ? (
          <div className="flex items-center justify-center py-10 text-[13px] text-[#5c6670] dark:text-[#9ca3af] gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Checking active session</span>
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

            {mode === 'register' && (
              <div>
                <label
                  htmlFor="login-name"
                  className="block text-[12px] font-medium text-[#374151] dark:text-[#d1d5db] mb-1.5"
                >
                  Full name
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-[#9ca3af] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Sharma"
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-black/[0.1] dark:border-white/[0.14] bg-white/85 dark:bg-[#1b1e26] text-[13px] text-[#111827] dark:text-white placeholder:text-[#9ca3af] focus:outline-none focus:border-black/35 dark:focus:border-white/35 transition"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-[12px] font-medium text-[#374151] dark:text-[#d1d5db]"
              >
                Work email
              </label>
              <div className="relative flex items-center">
                <Mail className="pointer-events-none absolute left-3 h-4 w-4 text-[#6b7280] dark:text-[#9ca3af]" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  readOnly={requiresTotp && mode === 'login'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="h-10 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-black/30 pl-9 pr-3 text-[14px] text-[#111827] dark:text-white placeholder:text-[#9ca3af] focus:outline-none focus:border-black/35 dark:focus:border-white/35 transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-[12px] font-medium text-[#374151] dark:text-[#d1d5db]"
              >
                Password
              </label>
              <div className="relative flex items-center">
                <Lock className="pointer-events-none absolute left-3 h-4 w-4 text-[#6b7280] dark:text-[#9ca3af]" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  readOnly={requiresTotp && mode === 'login'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="h-10 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-black/30 pl-9 pr-10 text-[14px] text-[#111827] dark:text-white placeholder:text-[#9ca3af] focus:outline-none focus:border-black/35 dark:focus:border-white/35 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-lg text-[#6b7280] hover:text-[#111827] dark:text-[#9ca3af] dark:hover:text-white transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === 'login' && requiresTotp && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-totp"
                    className="block text-[12px] font-medium text-[#374151] dark:text-[#d1d5db]"
                  >
                    Authenticator code (6 digits)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setRequiresTotp(false);
                      setTotpCode('');
                      setErrorMessage('');
                    }}
                    className="text-[12px] font-medium text-[#5c6670] hover:text-[#111827] dark:text-[#9ca3af] dark:hover:text-white transition-colors cursor-pointer"
                  >
                    Back / Change account
                  </button>
                </div>
                <div className="relative flex items-center">
                  <KeyRound className="pointer-events-none absolute left-3 h-4 w-4 text-[#6b7280] dark:text-[#9ca3af]" />
                  <input
                    id="login-totp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    autoFocus
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="h-10 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-black/30 pl-9 pr-3 text-[14px] font-mono tracking-[0.2em] tabular-nums text-[#111827] dark:text-white placeholder:text-[#9ca3af] focus:outline-none focus:border-black/35 dark:focus:border-white/35 transition-colors"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={
                isSubmitting ||
                !email.trim() ||
                !password ||
                (mode === 'login' && requiresTotp && totpCode.replace(/\D/g, '').length !== 6)
              }
              className="mt-2 h-10 w-full rounded-xl bg-[#111827] hover:bg-[#1f2937] dark:bg-white dark:hover:bg-[#e5e7eb] text-white dark:text-[#111827] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Signing in</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}

        {process.env.NODE_ENV !== 'production' && !isCheckingSession && (
          <div className="mt-5 pt-4 border-t border-black/[0.08] dark:border-white/[0.08] space-y-2">
            <p className="text-[11px] font-semibold text-[#5c6670] dark:text-[#9ca3af]">
              Development Account Switcher
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {[
                {
                  label: 'Himank L · Central Salon Thane (Large)',
                  sub: 'himanklalani@gmail.com · 3 Branches',
                  email: 'himanklalani@gmail.com',
                },
                {
                  label: 'Ronak R · Santosh Salon (Small-Medium)',
                  sub: 'rathodronak006@gmail.com · Naupada Branch',
                  email: 'rathodronak006@gmail.com',
                },
              ].map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  disabled={isSubmitting}
                  onClick={async () => {
                    setErrorMessage('');
                    setIsSubmitting(true);
                    try {
                      const res = await fetch('/api/auth/login', {
                        method: 'POST',
                        credentials: 'include',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          email: acct.email,
                          password: 'TharoLaunch@2026!',
                        }),
                      });
                      const data = await res.json().catch(() => ({}));
                      if (!res.ok || !data?.accessToken) {
                        setEmail(acct.email);
                        setErrorMessage(
                          data?.error ||
                            'Account not found yet — ensure kernel-os backend is running in dev mode.'
                        );
                        return;
                      }
                      clearStoredAuth();
                      storeAuthSession({
                        accessToken: data.accessToken,
                        user: data.user || null,
                      });
                      navigateAfterAuth();
                    } catch {
                      setErrorMessage('Could not reach backend auth endpoint.');
                    } finally {
                      setIsSubmitting(false);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.02] dark:bg-white/[0.03] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-left transition cursor-pointer"
                >
                  <div className="text-[12px] font-semibold text-[#111827] dark:text-white">
                    {acct.label}
                  </div>
                  <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">{acct.sub}</div>
                </button>
              ))}
              <button
                type="button"
                onClick={() => void logoutAndRedirect('/')}
                className="w-full py-2 px-3 rounded-xl text-[12px] font-medium text-[#5c6670] dark:text-[#9ca3af] hover:text-[#111827] dark:hover:text-white hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition cursor-pointer"
              >
                Use Empty System (Signed Out · 0 Data)
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
