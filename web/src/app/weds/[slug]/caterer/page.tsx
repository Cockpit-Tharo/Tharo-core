'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Clock, Moon, Printer, RefreshCw, ShieldCheck, Sun, UtensilsCrossed } from 'lucide-react';
import { WEDDING_API_BASE } from '@/weds/lib/apiClient';
import { useWeddingLocale } from '@/components/weds/WeddingLocaleProvider';
import { LocalePillSwitcher } from '@/components/weds/LocalePillSwitcher';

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
  coupleNames?: string | { partner1?: string; partner2?: string };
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
    totalVipPax?: number;
    totalVvipPax?: number;
    dietaryTotals?: Record<string, number>;
    beverageTotals?: Record<string, number>;
    perCeremony: CatererCeremonyRow[];
  };
}

type ServingFormatMode = 'individual' | 'communal' | 'timed';

function formatCoupleHeadline(
  coupleNames?: string | { partner1?: string; partner2?: string },
  fallbackTitle?: string
): string {
  if (typeof coupleNames === 'string' && coupleNames.trim()) return coupleNames.trim();
  if (coupleNames && typeof coupleNames === 'object') {
    const joined = [coupleNames.partner1, coupleNames.partner2].filter(Boolean).join(' & ').trim();
    if (joined) return joined;
  }
  return fallbackTitle || 'Wedding Hospitality Sheet';
}

function pctShare(part: number, total: number): string {
  if (!total || total <= 0 || !part || part <= 0) return '0%';
  return `${Math.round((part / total) * 100)}%`;
}

export default function LiveCatererSheetPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = String(params?.slug || '');
  const token = searchParams.get('t') || '';
  const { t } = useWeddingLocale();

  const [data, setData] = useState<CatererPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [servingFormat, setServingFormat] = useState<ServingFormatMode>('individual');
  const [platterDivisor, setPlatterDivisor] = useState<number>(6);

  const fetchSheet = useCallback(async (isManualRefresh = false) => {
    if (!slug || !token) {
      setError('Invalid or missing caterer link token.');
      setLoading(false);
      return;
    }
    if (isManualRefresh) setRefreshing(true);
    try {
      const res = await fetch(
        `${WEDDING_API_BASE}/${encodeURIComponent(slug)}/caterer?t=${encodeURIComponent(token)}`,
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
      setError('Unable to reach server. Retrying shortly.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [slug, token]);

  useEffect(() => {
    void fetchSheet(false);
    const id = setInterval(() => void fetchSheet(false), 30_000);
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

  const formatUpdatedClock = (iso: string, tz: string) => {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: tz || 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }).format(new Date(iso));
    } catch {
      return new Date(iso).toLocaleTimeString('en-IN');
    }
  };

  const headline = formatCoupleHeadline(data?.coupleNames, data?.weddingTitle);
  const confirmedTotal = data?.summary?.totalAttendingPax || 0;
  const maxCeilingTotal = confirmedTotal + (data?.summary?.totalMaybePax || 0);
  const safeDivisor = servingFormat === 'individual' ? 1 : Math.max(1, Math.min(20, platterDivisor));
  const totalPortionsNeeded = Math.ceil(confirmedTotal / safeDivisor);
  const extraDietEntries = Object.entries(data?.summary?.dietaryTotals || {}).filter(([, count]) => Number(count) > 0);
  const extraBevEntries = Object.entries(data?.summary?.beverageTotals || {}).filter(([, count]) => Number(count) > 0);

  const pageBgCls = nightMode
    ? 'bg-[#131316] text-zinc-100 print:bg-white print:text-slate-950'
    : 'bg-slate-50 text-slate-900 print:bg-white print:text-slate-950';
  const cardCls = nightMode
    ? 'bg-[#14151a] border-white/10 text-zinc-100 print:bg-white print:border-slate-300 print:text-slate-950'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs print:shadow-none print:border-slate-300';
  const mutedTextCls = nightMode ? 'text-zinc-400 print:text-slate-600' : 'text-slate-600';

  return (
    <main className={`min-h-[100dvh] px-4 py-6 sm:px-8 transition-colors ${pageBgCls}`}>
      <div className="max-w-5xl mx-auto space-y-6">
        <header
          className={`flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b pb-4 ${
            nightMode ? 'border-white/10 print:border-slate-300' : 'border-slate-200'
          }`}
        >
          <div className="space-y-1 min-w-0">
            <div
              className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${
                nightMode ? 'text-[#80ef80] print:text-teal-800' : 'text-teal-700'
              }`}
            >
              <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />
              <span>{t('title_caterer_sheet')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {headline}
              {data?.weddingTitle && data.weddingTitle !== headline ? ` · ${data.weddingTitle}` : ''}
            </h1>
            {data && (
              <p className={`text-xs inline-flex flex-wrap items-center gap-1.5 ${mutedTextCls}`}>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>
                  {t('msg_caterer_privacy_bar')} · 30s auto-sync · {data.venueTimezone}
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
            <LocalePillSwitcher />
            <button
              type="button"
              onClick={() => setNightMode((v) => !v)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                nightMode
                  ? 'bg-[#17181b] hover:bg-[#202227] border-white/15 text-zinc-100'
                  : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
              }`}
            >
              {nightMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{nightMode ? t('label_light_view') : t('label_dark_view')}</span>
            </button>
            <button
              type="button"
              onClick={() => typeof window !== 'undefined' && window.print()}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                nightMode
                  ? 'bg-[#17181b] hover:bg-[#202227] border-white/15 text-zinc-100'
                  : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t('cta_print_sheet')}</span>
            </button>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void fetchSheet(true)}
              className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? t('label_refreshing') : t('cta_refresh')}</span>
            </button>
          </div>
        </header>

        {loading && !data ? (
          <div className={`rounded-2xl border p-8 text-center text-sm ${cardCls} ${mutedTextCls}`}>
            {t('msg_loading_caterer')}
          </div>
        ) : error ? (
          <div
            className={`rounded-2xl border p-6 text-center text-sm font-medium ${
              nightMode
                ? 'bg-rose-950/60 border-rose-500/35 text-rose-200'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            {error}
          </div>
        ) : data ? (
          <>
            {/* Tier 1: Core Kitchen Plates (Confirmed, Max Ceiling, Pure Veg %, Jain %, Non-Veg %) */}
            <section className="space-y-2.5">
              <h2 className={`text-xs font-bold uppercase tracking-wider ${mutedTextCls}`}>
                {t('label_tier1_totals')}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 tabular-nums">
                {[
                  {
                    label: t('label_rsvp_confirmed'),
                    value: confirmedTotal,
                    sub: t('label_confirmed_baseline'),
                    accent: nightMode ? 'text-[#80ef80]' : 'text-teal-700',
                  },
                  {
                    label: t('label_max_ceiling'),
                    value: maxCeilingTotal,
                    sub: `+${data.summary.totalMaybePax || 0} ${t('pill_maybe_short')}`,
                    accent: nightMode ? 'text-amber-300' : 'text-amber-700',
                  },
                  {
                    label: t('label_diet_veg'),
                    value: data.summary.vegCount,
                    sub: `${pctShare(data.summary.vegCount, confirmedTotal)} ${t('label_share')}`,
                    accent: nightMode ? 'text-emerald-300' : 'text-emerald-700',
                  },
                  {
                    label: t('label_diet_jain'),
                    value: data.summary.jainCount,
                    sub: `${pctShare(data.summary.jainCount, confirmedTotal)} ${t('label_share')}`,
                    accent: nightMode ? 'text-lime-300' : 'text-lime-700',
                  },
                  {
                    label: t('label_diet_nonveg'),
                    value: data.summary.nonVegCount,
                    sub: `${pctShare(data.summary.nonVegCount, confirmedTotal)} ${t('label_share')}`,
                    accent: nightMode ? 'text-rose-300' : 'text-rose-700',
                  },
                ].map((stat) => (
                  <div key={stat.label} className={`rounded-2xl border p-4 ${cardCls}`}>
                    <div className={`text-xs font-semibold ${mutedTextCls}`}>{stat.label}</div>
                    <div className={`text-2xl font-bold mt-1 ${stat.accent} print:text-slate-950`}>
                      {stat.value}
                    </div>
                    <div className={`text-[11px] font-medium mt-0.5 ${mutedTextCls}`}>{stat.sub}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* Serving Format Calculator (Strictly Confirmed Attending PAX) */}
            <section className={`rounded-2xl border p-4 space-y-3 print:hidden ${cardCls}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className={`text-xs font-bold uppercase tracking-wider ${mutedTextCls}`}>
                  {t('label_serving_format')}
                </span>
                <span className="text-xs font-bold tabular-nums">
                  {t('label_platters_needed')}:{' '}
                  <span className={nightMode ? 'text-[#80ef80]' : 'text-teal-700'}>
                    {totalPortionsNeeded}
                  </span>{' '}
                  <span className={`font-normal ${mutedTextCls}`}>
                    ({confirmedTotal} confirmed ÷ {safeDivisor})
                  </span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: 'individual', label: t('serving_individual_plates') },
                    { key: 'communal', label: t('serving_communal_platter') },
                    { key: 'timed', label: t('serving_timed_sittings') },
                  ] as const
                ).map((mode) => {
                  const active = servingFormat === mode.key;
                  return (
                    <button
                      key={mode.key}
                      type="button"
                      onClick={() => setServingFormat(mode.key)}
                      className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? nightMode
                            ? 'bg-[#80ef80]/15 border-[#80ef80]/60 text-[#80ef80]'
                            : 'bg-teal-700 border-teal-700 text-white'
                          : nightMode
                          ? 'bg-[#17181b] hover:bg-[#202227] border-white/15 text-zinc-200'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-800'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}

                {servingFormat !== 'individual' && (
                  <label className="inline-flex items-center gap-2 ml-auto text-xs font-semibold">
                    <span className={mutedTextCls}>{t('label_platter_size')}:</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={platterDivisor}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setPlatterDivisor(Number.isFinite(val) ? Math.max(1, Math.min(20, val)) : 1);
                      }}
                      className={`w-16 min-h-[44px] px-2.5 rounded-xl border text-center text-base md:text-xs font-bold tabular-nums ${
                        nightMode
                          ? 'bg-[#17181b] border-white/15 text-zinc-100'
                          : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    />
                  </label>
                )}
              </div>
            </section>

            {/* Tier 2: Special Diets, Counters, VIP/VVIP Aggregates & Beverage Matrix */}
            <section className="space-y-2.5">
              <h2 className={`text-xs font-bold uppercase tracking-wider ${mutedTextCls}`}>
                {t('label_tier2_specials')}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 tabular-nums">
                {[
                  { label: t('label_chauvihar'), value: data.summary.chauviharCount },
                  { label: t('label_diet_kids'), value: data.summary.kidsCount },
                  { label: t('label_diet_bar'), value: data.summary.barGuestsCount },
                  { label: t('label_vip_pax'), value: data.summary.totalVipPax ?? 0 },
                  { label: t('label_vvip_pax'), value: data.summary.totalVvipPax ?? 0 },
                ].map((stat) => (
                  <div key={stat.label} className={`rounded-2xl border p-3.5 ${cardCls}`}>
                    <div className={`text-xs font-semibold ${mutedTextCls}`}>{stat.label}</div>
                    <div className="text-xl font-bold mt-0.5">{stat.value}</div>
                  </div>
                ))}
              </div>

              {(extraDietEntries.length > 0 || extraBevEntries.length > 0) && (
                <div className={`rounded-2xl border p-3.5 flex flex-wrap gap-2 text-xs tabular-nums ${cardCls}`}>
                  {extraDietEntries.map(([k, v]) => (
                    <span
                      key={`diet-${k}`}
                      className={`px-2.5 py-1 rounded-full font-semibold ${
                        nightMode ? 'bg-[#1c1c22] text-zinc-200 border border-white/10' : 'bg-slate-100 text-slate-800'
                      }`}
                    >
                      {k}: {v}
                    </span>
                  ))}
                  {extraBevEntries.map(([k, v]) => (
                    <span
                      key={`bev-${k}`}
                      className={`px-2.5 py-1 rounded-full font-semibold ${
                        nightMode ? 'bg-teal-950/70 text-[#80ef80] border border-[#80ef80]/25' : 'bg-teal-50 text-teal-800'
                      }`}
                    >
                      {k}: {v}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Per-Ceremony Kitchen Breakdown (Mobile Cards < lg + Desktop Table lg+) */}
            <section className="space-y-3">
              <h2 className="text-sm font-bold">{t('label_per_ceremony_kitchen')}</h2>

              {/* Mobile & Tablet Kitchen Cards (< lg) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden print:hidden tabular-nums">
                {data.summary.perCeremony.map((row) => {
                  const rowPortions = Math.ceil(row.attendingCount / safeDivisor);
                  return (
                    <article key={row.ceremonyId} className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold leading-snug">{row.title}</h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                              nightMode ? 'bg-[#80ef80]/15 text-[#80ef80]' : 'bg-teal-50 text-teal-800'
                            }`}
                          >
                            {row.attendingCount} {t('label_rsvp_confirmed')}
                          </span>
                        </div>
                        {servingFormat !== 'individual' && (
                          <p className={`text-xs font-semibold ${nightMode ? 'text-[#80ef80]' : 'text-teal-700'}`}>
                            {t('label_platters_needed')}: {rowPortions} (÷{safeDivisor})
                          </p>
                        )}
                        <p className={`text-xs flex flex-wrap items-center gap-1.5 ${mutedTextCls}`}>
                          <span>
                            {row.venueName}
                            {row.usingBackupVenue ? ` ${t('label_backup_short')}` : ''}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 shrink-0" />
                            {formatTime(row.startTime, data.venueTimezone, row.delayMinutes)}
                          </span>
                          {row.delayMinutes > 0 && (
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold ${
                                nightMode ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-500/20 text-amber-800'
                              }`}
                            >
                              +{row.delayMinutes}m
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="grid grid-cols-4 gap-2 text-center text-xs">
                        {[
                          { l: t('label_diet_veg'), v: row.vegCount },
                          { l: t('label_diet_jain'), v: row.jainCount },
                          { l: t('label_chauvihar'), v: row.chauviharCount },
                          { l: t('label_diet_nonveg'), v: row.nonVegCount },
                          { l: t('label_diet_kids'), v: row.kidsCount },
                          { l: t('label_diet_bar'), v: row.barCount },
                          { l: t('pill_maybe_short'), v: row.maybeCount },
                          { l: t('label_max_ceiling'), v: row.attendingCount + row.maybeCount },
                        ].map((cell) => (
                          <div
                            key={cell.l}
                            className={`rounded-xl p-2 ${nightMode ? 'bg-[#1c1c22]' : 'bg-slate-50'}`}
                          >
                            <div className={`text-[10.5px] truncate ${mutedTextCls}`}>{cell.l}</div>
                            <div className="text-sm font-bold mt-0.5">{cell.v}</div>
                          </div>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Desktop Kitchen Table (lg+ and Print) */}
              <div className={`hidden lg:block print:block overflow-x-auto rounded-2xl border ${cardCls}`}>
                <table className="w-full text-left text-xs tabular-nums min-w-[760px]">
                  <thead
                    className={
                      nightMode
                        ? 'bg-[#17181b] text-zinc-200 print:bg-slate-100 print:text-slate-900'
                        : 'bg-slate-100 text-slate-700'
                    }
                  >
                    <tr>
                      <th className="px-4 py-3 font-semibold">{t('label_event_venue')}</th>
                      <th className="px-3 py-3 font-semibold text-right">{t('label_rsvp_confirmed')}</th>
                      {servingFormat !== 'individual' && (
                        <th className="px-3 py-3 font-semibold text-right">
                          {t('label_platters_needed')} (÷{safeDivisor})
                        </th>
                      )}
                      <th className="px-3 py-3 font-semibold text-right">{t('pill_maybe_short')}</th>
                      <th className="px-3 py-3 font-semibold text-right">{t('label_max_ceiling')}</th>
                      <th className="px-3 py-3 font-semibold text-right">{t('label_diet_veg')}</th>
                      <th className="px-3 py-3 font-semibold text-right">{t('label_diet_jain')}</th>
                      <th className="px-3 py-3 font-semibold text-right">{t('label_chauvihar')}</th>
                      <th className="px-3 py-3 font-semibold text-right">{t('label_diet_nonveg')}</th>
                      <th className="px-3 py-3 font-semibold text-right">{t('label_diet_kids')}</th>
                      <th className="px-3 py-3 font-semibold text-right">{t('label_diet_bar')}</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${nightMode ? 'divide-white/10 print:divide-slate-200' : 'divide-slate-200'}`}>
                    {data.summary.perCeremony.map((row) => (
                      <tr
                        key={row.ceremonyId}
                        className={nightMode ? 'hover:bg-[#1c1c22]' : 'hover:bg-slate-50/70'}
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold">{row.title}</div>
                          <div className={`text-[11px] flex flex-wrap items-center gap-1.5 mt-0.5 ${mutedTextCls}`}>
                            <span>
                              {row.venueName}
                              {row.usingBackupVenue ? ` ${t('label_backup_short')}` : ''}
                            </span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatTime(row.startTime, data.venueTimezone, row.delayMinutes)}
                            </span>
                            {row.delayMinutes > 0 && (
                              <span
                                className={`px-1.5 py-0.5 rounded font-semibold ${
                                  nightMode ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-500/20 text-amber-800'
                                }`}
                              >
                                +{row.delayMinutes}m {t('label_delay_short')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className={`px-3 py-3 text-right font-bold ${nightMode ? 'text-[#80ef80]' : 'text-teal-700'} print:text-slate-950`}>
                          {row.attendingCount}
                        </td>
                        {servingFormat !== 'individual' && (
                          <td className={`px-3 py-3 text-right font-bold ${nightMode ? 'text-[#80ef80]' : 'text-teal-700'} print:text-slate-950`}>
                            {Math.ceil(row.attendingCount / safeDivisor)}
                          </td>
                        )}
                        <td className={`px-3 py-3 text-right ${nightMode ? 'text-amber-300' : 'text-amber-700'} print:text-slate-950`}>
                          {row.maybeCount}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold">
                          {row.attendingCount + row.maybeCount}
                        </td>
                        <td className="px-3 py-3 text-right">{row.vegCount}</td>
                        <td className="px-3 py-3 text-right">{row.jainCount}</td>
                        <td className="px-3 py-3 text-right">{row.chauviharCount}</td>
                        <td className="px-3 py-3 text-right">{row.nonVegCount}</td>
                        <td className="px-3 py-3 text-right">{row.kidsCount}</td>
                        <td className="px-3 py-3 text-right">{row.barCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className={`text-[11px] text-right tabular-nums ${mutedTextCls}`}>
                {t('label_last_updated')}: {formatUpdatedClock(data.generatedAt, data.venueTimezone)} ({data.venueTimezone})
              </p>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
