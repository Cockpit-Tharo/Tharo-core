'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Check,
  Copy,
  LogOut,
  Mail,
  Plus,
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleAcceptInvite = async (inv: PendingInviteSummary) => {
    setErrorMsg(null);
    setAcceptingId(inv.id);
    try {
      const res = await apiClient(`/api/invites/${encodeURIComponent(inv.id)}/accept-authenticated`, {
        method: 'POST',
      });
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
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-10 bg-[#f6f7f9] dark:bg-[#0b0c0e] text-[#111827] dark:text-[#f4f5f7]">
      <div className="w-full max-w-[540px] rounded-[24px] border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 shadow-[0_18px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)] p-7 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-sm font-semibold mb-4">
              T
            </div>
            <h1 className="text-[22px] font-semibold tracking-[-0.02em] leading-snug">
              {userName ? `Welcome, ${userName}` : 'No active workspace yet'}
            </h1>
            <p className="mt-1.5 text-[13px] text-[#5c6670] dark:text-[#9ca3af] leading-relaxed">
              Your account ({userEmail}) does not belong to an active workspace yet. Choose how you would like to get started.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="h-8 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.12] text-[12px] font-medium text-[#5c6670] dark:text-[#9ca3af] hover:text-[#111827] dark:hover:text-white inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 bg-amber-50/90 dark:bg-amber-950/35 px-3.5 py-2.5 text-[13px] text-amber-900 dark:text-amber-200 flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Smart Matching Banner for Pending Team Invitations */}
        {pendingInvites.length > 0 && (
          <div className="rounded-2xl border border-[#25D366]/35 bg-[#25D366]/[0.06] dark:bg-[#25D366]/[0.08] p-4 space-y-3">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#111827] dark:text-white">
              <Sparkles className="w-4 h-4 text-[#16a34a] dark:text-[#25D366]" />
              <span>Team invitation ready to accept</span>
            </div>
            <div className="space-y-2.5">
              {pendingInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="rounded-xl bg-white dark:bg-[#1b1e26] border border-black/[0.06] dark:border-white/[0.08] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-[#111827] dark:text-white truncate">
                      {inv.workspaceName}
                    </div>
                    <div className="text-[12px] text-[#5c6670] dark:text-[#9ca3af] mt-0.5">
                      {VERTICAL_LABELS[inv.vertical] || 'Workspace'} · Role: {inv.role.replace(/_/g, ' ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={acceptingId === inv.id}
                    onClick={() => handleAcceptInvite(inv)}
                    className="h-9 px-4 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition cursor-pointer shrink-0"
                  >
                    {acceptingId === inv.id ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5" />
                    )}
                    <span>Accept &amp; Join {inv.workspaceName}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Option 1: Start own business & choose a plan */}
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-[#f8f9fb] dark:bg-[#1a1d24] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[14px] font-semibold">
              <Building2 className="w-4 h-4 text-[#111827] dark:text-white" />
              <span>Start your own business &amp; choose a plan</span>
            </div>
            <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af] leading-relaxed">
              Create a workspace for your salon, dental clinic, real estate team, or event studio and connect WhatsApp Coexistence.
            </p>
          </div>
          <Link
            href="/onboarding"
            className="h-9 px-4 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Choose Plan</span>
          </Link>
        </div>

        {/* Option 2: Joining an existing team */}
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#171920] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-[14px] font-semibold">
            <Mail className="w-4 h-4 text-[#5c6670] dark:text-[#9ca3af]" />
            <span>Joining an existing team?</span>
          </div>
          <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af] leading-relaxed">
            Ask your Admin to invite <span className="font-semibold text-[#111827] dark:text-white">{userEmail}</span> from Team Settings. As soon as they send the invite, reload this page to accept without payment.
          </p>
          <button
            type="button"
            onClick={handleCopyEmail}
            className="h-8 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.12] text-[12px] font-medium text-[#111827] dark:text-zinc-200 hover:bg-black/[0.03] dark:hover:bg-white/[0.05] inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            {copiedEmail ? <Check className="w-3.5 h-3.5 text-[#16a34a]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedEmail ? 'Email copied' : `Copy ${userEmail}`}</span>
          </button>
        </div>
      </div>
    </main>
  );
}
