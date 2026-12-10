'use client';

import React, { useEffect, useState } from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';
import { apiClient, clearStoredAuth } from '@/lib/api';

export const JIT_SUPPORT_STORAGE_KEY = 'tharo_jit_support_session';

export interface ActiveJitSupportSession {
  supportSessionId: string;
  mode: 'READ_ONLY' | 'WRITE_APPROVED';
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  expiresAt: string;
}

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function SupportImpersonationBanner() {
  const [session, setSession] = useState<ActiveJitSupportSession | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.sessionStorage.getItem(JIT_SUPPORT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as ActiveJitSupportSession;
      if (!parsed?.supportSessionId || !parsed?.expiresAt) return;
      const diff = new Date(parsed.expiresAt).getTime() - Date.now();
      if (diff <= 0) {
        window.sessionStorage.removeItem(JIT_SUPPORT_STORAGE_KEY);
        return;
      }
      setSession(parsed);
      setRemainingMs(diff);
    } catch {
      // Ignore malformed storage
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => {
      const diff = new Date(session.expiresAt).getTime() - Date.now();
      if (diff <= 0) {
        window.sessionStorage.removeItem(JIT_SUPPORT_STORAGE_KEY);
        clearStoredAuth();
        setSession(null);
        window.location.href = '/hq';
        return;
      }
      setRemainingMs(diff);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session]);

  if (!session) return null;

  const handleExitSession = async () => {
    if (exiting) return;
    setExiting(true);
    try {
      await apiClient('/api/admin/support/exit', { method: 'POST' }).catch(() => null);
    } finally {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(JIT_SUPPORT_STORAGE_KEY);
      }
      clearStoredAuth();
      window.location.href = '/hq';
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-0 left-0 right-0 z-[500] h-9 px-3 bg-[#b91c1c] text-white flex items-center justify-between gap-3 text-[12px] font-medium shadow-sm"
    >
      <div className="flex items-center gap-2 min-w-0">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        <span className="font-semibold truncate">
          JIT Support Session · {session.tenantName} ({session.tenantSlug})
        </span>
        <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md bg-black/25 text-[11px] font-semibold">
          {session.mode === 'WRITE_APPROVED' ? 'Write Approved' : 'Read-Only'}
        </span>
        <span className="hidden md:inline text-white/90 text-[11px]">
          PII Masked · Secrets Stripped
        </span>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <span className="tabular-nums font-semibold text-[12px]">
          {formatCountdown(remainingMs)}
        </span>
        <button
          type="button"
          onClick={() => handleExitSession()}
          disabled={exiting}
          className="h-6 px-2.5 rounded-lg bg-white text-[#991b1b] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-white/90 disabled:opacity-60"
        >
          <LogOut className="h-3 w-3" />
          <span>{exiting ? 'Exiting' : 'Exit Session'}</span>
        </button>
      </div>
    </div>
  );
}
