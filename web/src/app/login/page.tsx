'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, Lock, Mail, ArrowRight } from 'lucide-react';
import { storeAuthSession, tryRefreshAccessToken } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const refreshed = await tryRefreshAccessToken();
        if (active && refreshed) {
          router.replace('/');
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

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.accessToken) {
        setErrorMessage(
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : 'Invalid email or password'
        );
        return;
      }

      storeAuthSession({
        accessToken: data.accessToken,
        user: data.user || null,
      });
      router.replace('/');
    } catch {
      setErrorMessage('Unable to reach authentication service. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-10 bg-[#f6f7f9] dark:bg-[#0b0c0e] text-[#111827] dark:text-[#f4f5f7]">
      <div className="w-full max-w-[400px] rounded-[24px] border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 shadow-[0_18px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)] p-7 sm:p-8">
        <div className="mb-6">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-sm font-semibold tracking-tight mb-4">
            T
          </div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] leading-snug">
            Sign in to Tharo OS
          </h1>
          <p className="mt-1.5 text-[13px] text-[#5c6670] dark:text-[#9ca3af] leading-relaxed">
            Enter your workspace credentials to continue
          </p>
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

            <button
              type="submit"
              disabled={isSubmitting || !email.trim() || !password}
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
      </div>
    </main>
  );
}
