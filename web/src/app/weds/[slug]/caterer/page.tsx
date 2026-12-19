'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Clock, RefreshCw, ShieldCheck, UtensilsCrossed } from 'lucide-react';

interface CatererCeremonyRow {
  ceremonyId: string;
  title: string;
  startTime: string;
  delayMinutes: number;
  state: string;
  venueName: string;
  usingBackupVenue: boolean;
  attendingCount: number;
  maybeCount: number;
  vegCount: number;
  jainCount: number;
  nonVegCount: number;
  chauviharCount: number;
  kidsCount: number;
  barCount: number;
}

interface CatererPayload {
  weddingTitle: string;
  coupleNames?: string;
  venueCity?: string;
  venueTimezone: string;
  generatedAt: string;
  summary: {
    totalAttendingPax: number;
    totalMaybePax: number;
    vegCount: number;
    jainCount: number;
    nonVegCount: number;
    kidsCount: number;
    barGuestsCount: number;
    chauviharCount: number;
    dietaryTotals: Record<string, number>;
    perCeremony: CatererCeremonyRow[];
  };
}

export default function LiveCatererSheetPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = String(params?.slug || '');
  const token = searchParams.get('t') || '';

  const [data, setData] = useState<CatererPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSheet = useCallback(async () => {
    if (!slug || !token) {
      setError('Invalid or missing caterer link token.');
      setLoading(false);
      return;
    }
    try {
      const apiBase =
        typeof window !== 'undefined'
          ? process.env.NEXT_PUBLIC_API_URL || `${window.location.protocol}//${window.location.hostname}:3001`
          : '';
      const res = await fetch(
        `${apiBase}/api/wedding/${encodeURIComponent(slug)}/caterer?t=${encodeURIComponent(token)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.error || 'This live caterer sheet is paused or invalid.');
        setData(null);
      } else {
        const json = (await res.json()) as CatererPayload;
        setData(json);
        setError(null);
      }
    } catch {
      setError('Unable to reach server. Retrying shortly...');
    } finally {
      setLoading(false);
    }
  }, [slug, token]);

  useEffect(() => {
    void fetchSheet();
    const id = setInterval(() => void fetchSheet(), 30_000);
    return () => clearInterval(id);
  }, [fetchSheet]);

  const formatTime = (iso: string, tz: string, delayMins = 0) => {
    try {
      const dt = new Date(new Date(iso).getTime() + delayMins * 60000);
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: tz || 'Asia/Kolkata',
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(dt);
    } catch {
      return new Date(iso).toLocaleString('en-IN');
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 px-4 py-6 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-400">
              <UtensilsCrossed className="w-3.5 h-3.5" />
              Live Caterer Meal Sheet (Read-Only)
            </div>
            <h1 className="text-2xl font-bold text-white">
              {data?.weddingTitle || 'Wedding Hospitality Sheet'}
            </h1>
            {data && (
              <p className="text-xs text-slate-400 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Zero private guest contact info shared · Auto-refreshes every 30s · {data.venueTimezone}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void fetchSheet()}
            className="h-10 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Counts
          </button>
        </header>

        {loading && !data ? (
          <div className="rounded-2xl bg-slate-900 border border-white/10 p-8 text-center text-sm text-slate-400">
            Loading live catering totals...
          </div>
        ) : error ? (
          <div className="rounded-2xl bg-rose-950/50 border border-rose-500/30 p-6 text-center text-sm text-rose-200">
            {error}
          </div>
        ) : data ? (
          <>
            <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 tabular-nums">
              {[
                { label: 'Confirmed', value: data.summary.totalAttendingPax, cls: 'text-teal-300' },
                { label: 'Maybe', value: data.summary.totalMaybePax, cls: 'text-amber-300' },
                { label: 'Pure Veg', value: data.summary.vegCount, cls: 'text-emerald-300' },
                { label: 'Jain', value: data.summary.jainCount, cls: 'text-lime-300' },
                { label: 'Chauvihar', value: data.summary.chauviharCount, cls: 'text-yellow-300' },
                { label: 'Non-Veg', value: data.summary.nonVegCount, cls: 'text-rose-300' },
                { label: 'Kids / Bar', value: `${data.summary.kidsCount} / ${data.summary.barGuestsCount}`, cls: 'text-sky-300' },
              ].map((stat) => (
                <div key={stat.label} className="rounded-2xl bg-slate-900 border border-white/10 p-3.5">
                  <div className="text-[11px] text-slate-400 font-medium">{stat.label}</div>
                  <div className={`text-xl font-bold mt-0.5 ${stat.cls}`}>{stat.value}</div>
                </div>
              ))}
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-white">Per-Ceremony Kitchen Breakdown</h2>
              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900">
                <table className="w-full text-left text-xs tabular-nums min-w-[680px]">
                  <thead className="bg-slate-800/80 text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Event &amp; Venue</th>
                      <th className="px-3 py-3 font-semibold">Confirmed</th>
                      <th className="px-3 py-3 font-semibold">Maybe</th>
                      <th className="px-3 py-3 font-semibold">Veg</th>
                      <th className="px-3 py-3 font-semibold">Jain</th>
                      <th className="px-3 py-3 font-semibold">Chauvihar</th>
                      <th className="px-3 py-3 font-semibold">Non-Veg</th>
                      <th className="px-3 py-3 font-semibold">Kids</th>
                      <th className="px-3 py-3 font-semibold">Bar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {data.summary.perCeremony.map((row) => (
                      <tr key={row.ceremonyId} className="hover:bg-white/[0.03]">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-white">{row.title}</div>
                          <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span>{row.venueName}{row.usingBackupVenue ? ' (Backup)' : ''}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatTime(row.startTime, data.venueTimezone, row.delayMinutes)}
                            </span>
                            {row.delayMinutes > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                                +{row.delayMinutes}m delay
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-bold text-teal-300">{row.attendingCount}</td>
                        <td className="px-3 py-3 text-amber-300">{row.maybeCount}</td>
                        <td className="px-3 py-3">{row.vegCount}</td>
                        <td className="px-3 py-3">{row.jainCount}</td>
                        <td className="px-3 py-3">{row.chauviharCount}</td>
                        <td className="px-3 py-3">{row.nonVegCount}</td>
                        <td className="px-3 py-3">{row.kidsCount}</td>
                        <td className="px-3 py-3">{row.barCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-slate-500 text-right tabular-nums">
                Last updated: {new Date(data.generatedAt).toLocaleTimeString('en-IN')}
              </p>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
