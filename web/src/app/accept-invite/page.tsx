'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  User,
  AlertCircle,
  ArrowRight
} from 'lucide-react';
import { fetchVerifiedUserRole, storeAuthSession, tryRefreshAccessToken } from '@/lib/api';
import { getConfiguredVerticalHostMap, normalizeFrontendVertical } from '@/lib/verticalHostConfig';

interface StaffInviteDetails {
  workspaceName: string;
  name: string;
  email: string;
  roleName: string;
  branchName: string;
  vertical?: string;
  existingUser?: boolean;
  bypassPayment?: boolean;
  hostUrl?: string;
  source: 'team' | 'dental';
  status?: string;
}

const VERTICAL_SUBTITLE_MAP: Record<string, string> = {
  salon: 'Salon & Spa Workspace',
  dental: 'Dental Clinic Workspace',
  clinic: 'Dental Clinic Workspace',
  broker_os: 'Real Estate Channel Partner Workspace',
  developer_os: 'Real Estate Developer Workspace',
  real_estate: 'Real Estate Workspace',
  wedding: 'Event & Wedding Workspace',
  wedding_os: 'Event & Wedding Workspace',
  general: 'Business Workspace',
};

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  super_admin: 'Super Admin',
  manager: 'Manager',
  sales_rep: 'Sales Rep',
  event_host: 'Event Host',
  agent: 'Team Member',
  viewer: 'Viewer',
};

function isTrustedSubdomainHost(targetHost: string, currentHost: string): boolean {
  const cleanTarget = targetHost.toLowerCase();
  const cleanCurrent = currentHost.toLowerCase();
  if (cleanTarget === cleanCurrent) return true;
  if (cleanCurrent === 'tharo.tech' || cleanCurrent.endsWith('.tharo.tech')) {
    if (cleanTarget === 'tharo.tech' || cleanTarget.endsWith('.tharo.tech')) return true;
  }
  const configuredHosts = Object.values(getConfiguredVerticalHostMap());
  return configuredHosts.includes(cleanTarget);
}

function buildWorkspaceDestination(
  pathWithQuery: string,
  hostUrl?: string,
  crossOriginSessionVerified = false
): string {
  const safePath = /^\/(?![/\\])/.test(pathWithQuery) ? pathWithQuery : '/';
  if (typeof window === 'undefined') return safePath;
  const host = window.location.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || !hostUrl) {
    return safePath;
  }
  try {
    const target = new URL(hostUrl);
    if (target.protocol !== 'https:' && target.protocol !== 'http:') {
      return safePath;
    }
    if (target.origin === window.location.origin) {
      return safePath;
    }
    if (!crossOriginSessionVerified || !isTrustedSubdomainHost(target.hostname, host)) {
      return safePath;
    }
    return new URL(safePath, target.origin).toString();
  } catch {
    return safePath;
  }
}

function AcceptInviteContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [fetchedForToken, setFetchedForToken] = useState<string | null>(null);
  const [invite, setInvite] = useState<StaffInviteDetails | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const missingTokenError = !token.trim()
    ? 'Invitation token is missing from this link. Please request a fresh invite from your workspace administrator.'
    : null;
  const loading = Boolean(token.trim()) && fetchedForToken !== token;
  const loadError = missingTokenError || fetchError;

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [hasActiveSession, setHasActiveSession] = useState(false);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [isCrossOriginSessionVerified, setIsCrossOriginSessionVerified] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      queueMicrotask(() => {
        setHasActiveSession(Boolean(localStorage.getItem('tharo_jwt_token')));
      });
    }
  }, []);

  useEffect(() => {
    const trimmedToken = token.trim();
    if (!trimmedToken) {
      return;
    }

    let cancelled = false;

    const loadInvite = async () => {
      try {
        const teamRes = await fetch(`/api/team/invites/token/${encodeURIComponent(trimmedToken)}`);
        if (teamRes.ok) {
          const data = await teamRes.json().catch(() => ({}));
          const info = data?.invite || data;
          if (!cancelled) {
            const resolved: StaffInviteDetails = {
              workspaceName: info?.workspaceName || 'Tharo Workspace',
              name: info?.name || '',
              email: info?.email || '',
              roleName: ROLE_LABELS[String(info?.role || '').toLowerCase()] || info?.role || 'Team Member',
              branchName: info?.branchId || 'Primary Workspace',
              vertical: info?.vertical || 'general',
              existingUser: Boolean(data?.existingUser),
              bypassPayment: data?.bypassPayment !== false,
              hostUrl: info?.hostUrl,
              source: 'team',
              status: info?.status,
            };
            setFetchError(null);
            setInvite(resolved);
            setName(resolved.name);
          }
          return;
        }

        // Legacy Dental staff invite fallback only when generalized token is 404
        if (teamRes.status === 404) {
          const dentalRes = await fetch(`/api/dental/public/staff-invite/${encodeURIComponent(trimmedToken)}`);
          const dentalData = await dentalRes.json().catch(() => ({}));
          if (!dentalRes.ok) {
            throw new Error(dentalData?.error || 'This invitation link is invalid or has expired.');
          }
          const info = dentalData?.invite || dentalData?.staff || dentalData;
          if (!cancelled) {
            const resolved: StaffInviteDetails = {
              workspaceName: info?.clinicName || dentalData?.clinicName || 'Dental Clinic',
              name: info?.name || info?.staffName || '',
              email: info?.email || '',
              roleName: info?.roleName || info?.role || 'Staff Member',
              branchName: info?.branchName || info?.branch || 'Primary Clinic',
              vertical: 'dental',
              existingUser: false,
              bypassPayment: true,
              source: 'dental',
              status: info?.invitationStatus || info?.status,
            };
            setFetchError(null);
            setInvite(resolved);
            setName(resolved.name);
          }
          return;
        }

        const errData = await teamRes.json().catch(() => ({}));
        throw new Error(errData?.error || 'This invitation link is invalid or has expired.');
      } catch (err: unknown) {
        if (!cancelled) {
          setInvite(null);
          setFetchError(
            err instanceof Error
              ? err.message
              : 'Could not verify this invitation link. Please check with your workspace administrator.'
          );
        }
      } finally {
        if (!cancelled) setFetchedForToken(token);
      }
    };

    void loadInvite();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const isExisting = Boolean(invite?.existingUser);
    const skipPasswordBecauseSignedIn = isExisting && hasActiveSession && !password;

    if (!isExisting && !name.trim()) {
      setSubmitError('Please enter your display name.');
      return;
    }
    if (!skipPasswordBecauseSignedIn) {
      if (password.length < 8) {
        setSubmitError(
          isExisting
            ? 'Please enter your existing account password (at least 8 characters).'
            : 'Password must be at least 8 characters.'
        );
        return;
      }
      if (!isExisting && password !== confirmPassword) {
        setSubmitError('Passwords do not match. Please re-enter to confirm.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const endpoint =
        invite?.source === 'dental'
          ? '/api/dental/public/staff-invite/accept'
          : '/api/team/invites/accept';
      const existingToken = typeof window !== 'undefined' ? localStorage.getItem('tharo_jwt_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (existingToken) {
        headers.Authorization = `Bearer ${existingToken}`;
      }

      const payloadBody: Record<string, unknown> = {
        token: token.trim(),
      };
      if (name.trim()) payloadBody.name = name.trim();
      if (password) payloadBody.password = password;

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(payloadBody),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const rawErr = data?.error;
        let errText = 'Could not activate your workspace account.';
        if (typeof rawErr === 'string' && rawErr) {
          errText = rawErr;
        } else if (rawErr && typeof rawErr === 'object') {
          const firstFieldErr = Object.values(rawErr as Record<string, unknown>)
            .flat()
            .find(v => typeof v === 'string');
          if (typeof firstFieldErr === 'string') errText = firstFieldErr;
        }
        throw new Error(errText);
      }

      const returnedToken = data?.accessToken || data?.token;
      const resolvedTenantId = data?.workspace?.tenantId || data?.tenantId || null;
      if (returnedToken && typeof window !== 'undefined') {
        storeAuthSession({
          accessToken: returnedToken,
          user: data?.user || null,
          tenant: resolvedTenantId ? { id: String(resolvedTenantId) } : null,
        });
      }
      if (typeof window !== 'undefined') {
        if (data?.staff?.branchId && data.staff.branchId !== 'all') {
          localStorage.setItem('tharo_active_branch_id', String(data.staff.branchId));
        }
        const resolvedVert = normalizeFrontendVertical(
          data?.workspace?.vertical || invite?.vertical
        );
        if (resolvedVert) {
          localStorage.setItem('tharo_active_vertical', resolvedVert);
        }
      }

      // Ensure active workspace cookie + verified session handoff succeeds cleanly before allowing subdomain redirect
      if (resolvedTenantId) {
        try {
          const swRes = await fetch('/api/auth/switch-workspace', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...(returnedToken ? { Authorization: `Bearer ${returnedToken}` } : {}),
            },
            body: JSON.stringify({ tenantId: String(resolvedTenantId) }),
          });
          if (swRes.ok) {
            const swData = await swRes.json().catch(() => null);
            if (swData?.accessToken) {
              storeAuthSession({
                accessToken: swData.accessToken,
                user: swData.user || data?.user || null,
                tenant: { id: String(resolvedTenantId) },
              });
            }
          }
        } catch {
          // Non-fatal: verify refresh cookie state below
        }
      }

      const refreshedCookieToken = await tryRefreshAccessToken().catch(() => '');
      if (refreshedCookieToken) {
        await fetchVerifiedUserRole(true).catch(() => 'VIEWER');
        setIsCrossOriginSessionVerified(true);
      } else {
        setIsCrossOriginSessionVerified(false);
      }

      setIsCompleted(true);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to complete invitation setup.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const verticalSubtitle =
    VERTICAL_SUBTITLE_MAP[String(invite?.vertical || 'general').toLowerCase()] || 'Business Workspace';
  const connectWhatsappHref = buildWorkspaceDestination(
    '/?openSettings=whatsapp',
    invite?.hostUrl,
    isCrossOriginSessionVerified
  );
  const launchWorkspaceHref = buildWorkspaceDestination(
    '/',
    invite?.hostUrl,
    isCrossOriginSessionVerified
  );

  return (
    <div className="public-scroll-page min-h-dvh bg-[#f5f6f8] dark:bg-[#121216] text-slate-900 dark:text-zinc-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white/90 dark:bg-[#1C1C22]/90 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.1] shadow-[0_24px_60px_-12px_rgba(15,23,42,0.12)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] p-6 sm:p-8 space-y-6">
        {/* Header Brand Anchor */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-semibold text-slate-900 dark:text-zinc-100 truncate">
              {invite?.workspaceName || 'Team Workspace Onboarding'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {verticalSubtitle}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-xs text-slate-500 dark:text-zinc-400">
            <RefreshCw className="w-5 h-5 animate-spin text-teal-600 dark:text-teal-400" />
            <span>Verifying invitation details</span>
          </div>
        ) : loadError ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{loadError}</span>
            </div>
            <Link
              href="/login"
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-xs font-semibold text-slate-700 dark:text-zinc-200 flex items-center justify-center gap-1.5 transition"
            >
              <span>Go to Sign In</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : isCompleted ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Workspace Access Activated</span>
              </div>
              <p className="text-xs text-emerald-800/90 dark:text-emerald-200/90 leading-relaxed">
                Welcome to {invite?.workspaceName}. Your {invite?.roleName} access is active with no billing required.
              </p>
            </div>

            <div className="space-y-2.5">
              <a
                href={connectWhatsappHref}
                className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Connect WhatsApp Number</span>
              </a>

              <a
                href={launchWorkspaceHref}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-800 dark:text-zinc-100 text-xs font-semibold flex items-center justify-center gap-2 transition"
              >
                <span>Launch Workspace Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        ) : (
          <>
            {/* Invitation Details Summary */}
            {invite && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#24242B] border border-slate-200/70 dark:border-white/[0.08] space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email</span>
                  </span>
                  <span className="font-medium text-slate-900 dark:text-zinc-100 truncate">
                    {invite.email}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Assigned Role</span>
                  </span>
                  <span className="font-semibold text-teal-700 dark:text-teal-300">
                    {invite.roleName}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Scope</span>
                  </span>
                  <span className="font-medium text-slate-900 dark:text-zinc-100">
                    {invite.branchName}
                  </span>
                </div>

                {invite.bypassPayment && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.06] text-[11px] text-emerald-700 dark:text-emerald-300">
                    Covered by your organization plan — no checkout required.
                  </div>
                )}
              </div>
            )}

            {/* Account Setup Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {submitError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {!invite?.existingUser && (
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Full Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={e => setName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
                    />
                  </div>
                </div>
              )}

              {(!invite?.existingUser || !hasActiveSession) && (
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    {invite?.existingUser ? 'Existing Account Password *' : 'Create Password *'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder={invite?.existingUser ? 'Enter your existing password' : 'Minimum 8 characters'}
                      className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(prev => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {!invite?.existingUser && (
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Confirm Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(prev => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer mt-2"
              >
                {isSubmitting ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {isSubmitting
                    ? 'Activating Access...'
                    : invite?.existingUser
                    ? 'Join Workspace'
                    : 'Accept Invite & Set Password'}
                </span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <div className="public-scroll-page min-h-dvh bg-[#f5f6f8] dark:bg-[#121216] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white/90 dark:bg-[#1C1C22]/90 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.1] p-8 flex items-center justify-center gap-2.5 text-xs text-slate-500 dark:text-zinc-400">
            <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
            <span>Loading invitation</span>
          </div>
        </div>
      }
    >
      <AcceptInviteContent />
    </Suspense>
  );
}
