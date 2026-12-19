'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, Database, RefreshCw, Server, ShieldAlert } from 'lucide-react';

interface HealthPayload {
  status: 'online' | 'degraded' | 'shutting_down';
  version?: string;
  database?: string;
  redis?: string;
  uptimeSeconds?: number;
  environment?: string;
  timestamp?: string;
}

interface PlatformStatusPayload {
  mode?: string;
  downtime?: { active?: boolean; mode?: string; title?: string; etaText?: string };
}

export default function StatusHealthPage() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [platform, setPlatform] = useState<PlatformStatusPayload | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError('');
    const started = performance.now();
    try {
      const [hRes, pRes] = await Promise.all([
        fetch('/api/health', { cache: 'no-store' }),
        fetch('/api/platform/status', { cache: 'no-store' }),
      ]);
      setLatencyMs(Math.round(performance.now() - started));
      const hData = (await hRes.json().catch(() => ({}))) as HealthPayload;
      const pData = (await pRes.json().catch(() => ({}))) as PlatformStatusPayload;
      setHealth(hData);
      setPlatform(pData);
      if (!hRes.ok) {
        setError(`Backend returned HTTP ${hRes.status}`);
      }
    } catch {
      setError('Unable to reach backend health endpoint');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const started = performance.now();
    Promise.all([
      fetch('/api/health', { cache: 'no-store' }),
      fetch('/api/platform/status', { cache: 'no-store' }),
    ])
      .then(async ([hRes, pRes]) => {
        if (!active) return;
        setLatencyMs(Math.round(performance.now() - started));
        const hData = (await hRes.json().catch(() => ({}))) as HealthPayload;
        const pData = (await pRes.json().catch(() => ({}))) as PlatformStatusPayload;
        setHealth(hData);
        setPlatform(pData);
        if (!hRes.ok) setError(`Backend returned HTTP ${hRes.status}`);
      })
      .catch(() => {
        if (active) setError('Unable to reach backend health endpoint');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const isOnline = health?.status === 'online' && !error;

  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-10 bg-[#f6f7f9] dark:bg-[#0b0c0e] text-[#111827] dark:text-[#f4f5f7]">
      <div className="w-full max-w-[520px] rounded-[24px] border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-6 space-y-4 shadow-[0_18px_48px_rgba(0,0,0,0.08)]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl ${
                isOnline
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              }`}
            >
              {isOnline ? <CheckCircle2 className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />}
            </div>
            <div>
              <h1 className="text-[17px] font-semibold tracking-[-0.015em]">
                Tharo Platform Health
              </h1>
              <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                {isOnline
                  ? `Operational · ${latencyMs ?? '—'} ms`
                  : error || 'Checking service health'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void checkHealth()}
            disabled={loading}
            className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Ping</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-[12px]">
          <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] p-3">
            <div className="flex items-center gap-1.5 text-[#5c6670] dark:text-[#9ca3af]">
              <Server className="h-3.5 w-3.5" />
              <span>Kernel API</span>
            </div>
            <div className="mt-1 font-semibold capitalize">{health?.status || '—'}</div>
          </div>
          <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] p-3">
            <div className="flex items-center gap-1.5 text-[#5c6670] dark:text-[#9ca3af]">
              <Database className="h-3.5 w-3.5" />
              <span>MongoDB</span>
            </div>
            <div className="mt-1 font-semibold capitalize">{health?.database || '—'}</div>
          </div>
          <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] p-3">
            <div className="flex items-center gap-1.5 text-[#5c6670] dark:text-[#9ca3af]">
              <Activity className="h-3.5 w-3.5" />
              <span>Maintenance Mode</span>
            </div>
            <div className="mt-1 font-semibold capitalize">
              {(platform?.downtime?.mode || platform?.mode || 'operational').replace('_', ' ')}
            </div>
          </div>
          <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] p-3">
            <div className="text-[#5c6670] dark:text-[#9ca3af]">Uptime</div>
            <div className="mt-1 font-semibold tabular-nums">
              {typeof health?.uptimeSeconds === 'number'
                ? `${Math.floor(health.uptimeSeconds / 60)}m`
                : '—'}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
