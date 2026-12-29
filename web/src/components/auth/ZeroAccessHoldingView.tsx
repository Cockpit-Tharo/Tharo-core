'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Check,
  Copy,
  ExternalLink,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { apiClient, clearStoredAuth, storeAuthSession } from '@/lib/api';

export interface PendingInviteSummary {
  id: string;
  tenantId: string;
  workspaceName: string;
  vertical: string;
  role: string;
  expiresAt: string;
  hostUrl?: string;
}

const VERTICAL_LABELS: Record<string, string> = {
  salon: 'Salon & Spa OS',
  dental: 'Dental Clinic OS',
  clinic: 'Clinic OS',
  broker_os: 'Channel Partner OS',
  developer_os: 'Real Estate Developer OS',
  real_estate: 'Real Estate OS',
  wedding: 'Event & Wedding OS',
  general: 'Business Workspace',
};

const WEBSITE_PLAN_FINDER_URL =
  (process.env.NEXT_PUBLIC_WEBSITE_URL || 'https://tharo.tech').replace(/\/$/, '') +
  '/onboarding?vertical=salon&locked=1';

function formatFriendlyFirstName(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const firstWord = clean.split(/\s+/)[0] || clean;
  if (firstWord === firstWord.toUpperCase() || firstWord === firstWord.toLowerCase()) {
    return firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
  }
  return firstWord;
}

export function ZeroAccessHoldingView({
  userEmail,
  userName,
  pendingInvites,
  onWorkspaceActivated,
}: {
  userEmail: string;
  userName?: string;
  pendingInvites: PendingInviteSummary[];
  onWorkspaceActivated: () => Promise<void> | void;
}) {
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [checkingInvites, setCheckingInvites] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const friendlyName = formatFriendlyFirstName(userName);

  const handleAcceptInvite = async (inv: PendingInviteSummary) => {
    setErrorMsg(null);
    setAcceptingId(inv.id);
    try {
      const res = await apiClient(
        `/api/invites/${encodeURIComponent(inv.id)}/accept-authenticated`,
        {
          method: 'POST',
        }
      );
      if (res?.accessToken) {
        storeAuthSession({
          accessToken: res.accessToken,
          user: res.user || null,
          tenant: res.workspace ? { id: res.workspace.tenantId } : null,
        });
      }
      await onWorkspaceActivated();
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to accept invitation.');
    } finally {
      setAcceptingId(null);
    }
  };

  const handleRefreshInvites = async () => {
    if (checkingInvites) return;
    setErrorMsg(null);
    setCheckingInvites(true);
    try {
      await onWorkspaceActivated();
    } catch {
      setErrorMsg('Unable to check for invitations right now.');
    } finally {
      setCheckingInvites(false);
    }
  };

  const handleCopyEmail = async () => {
    if (!userEmail || typeof navigator === 'undefined') return;
    try {
      await navigator.clipboard.writeText(userEmail);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } catch {
      // ignore
    }
    clearStoredAuth();
    if (typeof window !== 'undefined') {
      window.location.replace('/login');
    }
  };

  return (
    <main className="fixed inset-0 h-[100dvh] w-full overflow-y-auto bg-[#f7f6ec] dark:bg-[#0b0d10] text-[#161616] dark:text-[#f4f5f7]">
      <div className="min-h-full w-full flex flex-col items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-[580px] space-y-5">
          {/* Quiet Brand & Account Bar */}
          <div className="flex items-center justify-between gap-3 px-1">
            <span className="text-[14px] font-semibold tracking-tight text-[#0d3b2e] dark:text-[#e2d8ff]">
              Tharo.tech
            </span>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-[12px] text-[#6b7280] dark:text-[#9ca3af] truncate max-w-[240px]">
                {userEmail}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="h-8 px-3 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.04] text-[12px] font-medium text-[#464642] dark:text-[#d1d5db] hover:bg-white dark:hover:bg-white/[0.08] inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </div>

          {/* Main Card */}
          <div className="rounded-[22px] border border-black/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#13161c] shadow-[0_20px_56px_rgba(0,0,0,0.05)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)] p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0d3b2e] dark:text-emerald-400">
                Account Ready
              </p>
              <h1 className="text-[26px] font-semibold tracking-[-0.025em] leading-tight">
                {friendlyName ? `Welcome, ${friendlyName}.` : 'Welcome to Tharo.'}
              </h1>
              <p className="text-[13.5px] text-[#5a5a58] dark:text-[#9ca3af] leading-relaxed">
                Signed in as <span className="font-medium text-[#161616] dark:text-white">{userEmail}</span>. Launch a new workspace or join your team below.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-amber-500/30 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2.5 text-[13px] text-amber-900 dark:text-amber-200 flex items-center gap-2"
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Pending Invitations (if matched automatically) */}
            {pendingInvites.length > 0 && (
              <div className="rounded-2xl border border-[#0d3b2e]/25 dark:border-emerald-400/25 bg-[#f3f7f4] dark:bg-emerald-950/25 p-4 space-y-3">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0d3b2e] dark:text-emerald-300">
                  <Sparkles className="w-4 h-4" />
                  <span>Pending team invitation</span>
                </div>
                <div className="space-y-2.5">
                  {pendingInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="rounded-xl bg-white dark:bg-[#191d25] border border-black/[0.08] dark:border-white/[0.08] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold truncate">
                          {inv.workspaceName}
                        </div>
                        <div className="text-[12px] text-[#5a5a58] dark:text-[#9ca3af] mt-0.5">
                          {VERTICAL_LABELS[inv.vertical] || 'Workspace'} · {inv.role.replace(/_/g, ' ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={acceptingId === inv.id}
                        onClick={() => handleAcceptInvite(inv)}
                        className="h-9 px-4 rounded-xl bg-[#0d3b2e] dark:bg-white text-[#f7f6ec] dark:text-[#111827] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition cursor-pointer shrink-0"
                      >
                        {acceptingId === inv.id ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5" />
                        )}
                        <span>Accept &amp; Join</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Primary Option: Start a New Workspace */}
            <div className="rounded-2xl border border-[#0d3b2e]/20 dark:border-white/[0.12] bg-[#faf9f3] dark:bg-[#181c24] p-5 space-y-4">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0d3b2e] dark:bg-white text-[#f7f6ec] dark:text-[#111827]">
                  <Building2 className="w-4 h-4" />
                </span>
                <div className="space-y-1">
                  <h2 className="text-[15px] font-semibold leading-snug">
                    Launch your business workspace
                  </h2>
                  <p className="text-[12.5px] text-[#5a5a58] dark:text-[#9ca3af] leading-relaxed">
                    Start with Salon &amp; Spa OS (from ₹2,499/mo, 0% Meta message markup) and connect your WhatsApp Business number in minutes.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/onboarding"
                  className="h-10 px-4 rounded-xl bg-[#0d3b2e] hover:bg-[#082920] dark:bg-white dark:hover:bg-[#e5e7eb] text-[#f7f6ec] dark:text-[#111827] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition"
                >
                  <span>Choose plan &amp; launch</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href={WEBSITE_PLAN_FINDER_URL}
                  className="h-10 px-3.5 rounded-xl border border-black/[0.12] dark:border-white/[0.14] text-[12.5px] font-medium text-[#2b2b29] dark:text-[#d1d5db] hover:bg-black/[0.03] dark:hover:bg-white/[0.05] inline-flex items-center gap-1.5 transition"
                >
                  <span>Help me choose a plan</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Secondary Option: Joining an Existing Team */}
            <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#151820] p-5 space-y-3">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-black/[0.09] dark:border-white/[0.1] bg-[#faf9f3] dark:bg-white/[0.04] text-[#464642] dark:text-[#d1d5db]">
                  <Mail className="w-4 h-4" />
                </span>
                <div className="space-y-1">
                  <h2 className="text-[14.5px] font-semibold leading-snug">
                    Joining an existing team?
                  </h2>
                  <p className="text-[12.5px] text-[#5a5a58] dark:text-[#9ca3af] leading-relaxed">
                    Share your email with your workspace owner so they can invite you from Team Settings with zero extra billing.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="h-9 px-3.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-medium text-[#161616] dark:text-zinc-200 hover:bg-black/[0.03] dark:hover:bg-white/[0.05] inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  {copiedEmail ? (
                    <Check className="w-3.5 h-3.5 text-[#0d3b2e] dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedEmail ? 'Copied' : `Copy ${userEmail}`}</span>
                </button>

                <button
                  type="button"
                  disabled={checkingInvites}
                  onClick={() => void handleRefreshInvites()}
                  className="h-9 px-3.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-medium text-[#464642] dark:text-[#d1d5db] hover:bg-black/[0.03] dark:hover:bg-white/[0.05] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingInvites ? 'animate-spin' : ''}`} />
                  <span>{checkingInvites ? 'Checking...' : 'Check for invites'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
