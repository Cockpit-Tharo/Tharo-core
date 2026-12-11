'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  Plus,
  RefreshCw,
  LogOut,
  ExternalLink,
  ShieldCheck,
  Calendar,
  MapPin,
  X,
  ArrowRight,
  KeyRound,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import {
  COMMUNITY_TONE_RECOMMENDATIONS,
  VENUE_SETTING_OPTIONS,
  WEDDING_THEME_CATALOG,
  WeddingVenueSetting,
} from '@/weds/lib/themeEngine';

interface PlannerAgencyHubProps {
  host: string;
}

export function PlannerAgencyHub({ host }: PlannerAgencyHubProps) {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [agency, setAgency] = useState<any | null>(null);
  const [user, setUser] = useState<any | null>(null);
  const [weddings, setWeddings] = useState<any[]>([]);
  const [demoVisibility, setDemoVisibility] = useState<any | null>(null);
  const [tonePacks, setTonePacks] = useState<any[]>([]);

  // Planner OTP Login state
  const [identifier, setIdentifier] = useState('');
  const [identifierType, setIdentifierType] = useState<'phone' | 'email'>('phone');
  const [agencyName, setAgencyName] = useState('');
  const [plannerName, setPlannerName] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // New Wedding right drawer state
  const [showCreateDrawer, setShowCreateDrawer] = useState(false);
  const [partner1, setPartner1] = useState('');
  const [partner2, setPartner2] = useState('');
  const [subdomainSlug, setSubdomainSlug] = useState('');
  const [venueCity, setVenueCity] = useState('Udaipur');
  const [venueSetting, setVenueSetting] = useState<WeddingVenueSetting>('palace_fort');
  const [tonePackKey, setTonePackKey] = useState('pack_marwari_roman');
  const [themePresetKey, setThemePresetKey] = useState('royal_rajasthani');
  const [sacredCrest, setSacredCrest] = useState('|| Shree Ganeshay Namah ||');
  const [startDate, setStartDate] = useState(() => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date(Date.now() + 16 * 86400000).toISOString().slice(0, 10));
  const [actionBusy, setActionBusy] = useState(false);
  const [hubNotice, setHubNotice] = useState<string | null>(null);

  const loadHub = useCallback(async () => {
    setLoading(true);
    try {
      const [agRes, wedRes, prRes] = await Promise.all([
        weddingApiFetch('/planner/agency'),
        weddingApiFetch('/planner/weddings'),
        weddingApiFetch('/planner/presets'),
      ]);
      setAgency(agRes.agency || null);
      setUser(agRes.user || null);
      setWeddings(wedRes.weddings || []);
      setDemoVisibility(wedRes.demoVisibility || agRes.demoVisibility || null);
      setTonePacks(prRes.tonePacks || []);
      setAuthenticated(true);
    } catch {
      setAuthenticated(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHub();
  }, [loadHub]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await weddingApiFetch('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({
          purpose: 'planner_auth',
          identifier: identifier.trim(),
          identifierType,
        }),
      });
      setChallengeId(res.challengeId);
      setDevPreviewCode(res.devPreviewCode || null);
    } catch (err: any) {
      setAuthError(err?.message || 'Could not send OTP.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await weddingApiFetch('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          role: 'planner',
          challengeId,
          code: otpCode.trim(),
          agencyName: agencyName.trim() || undefined,
          name: plannerName.trim() || undefined,
        }),
      });
      await loadHub();
    } catch (err: any) {
      setAuthError(err?.message || 'Invalid OTP.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await weddingApiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthenticated(false);
    setChallengeId(null);
    setOtpCode('');
  };

  const handleResetDemo = async () => {
    setActionBusy(true);
    setHubNotice(null);
    try {
      await weddingApiFetch('/planner/demo/reset', { method: 'POST' });
      setHubNotice('Interactive Demo Wedding reset with 40 synthetic households, 4 ceremonies & 15 rooms.');
      await loadHub();
    } catch (err: any) {
      setHubNotice(err?.message || 'Unable to reset demo wedding.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateWedding = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionBusy(true);
    setHubNotice(null);
    try {
      const res = await weddingApiFetch('/planner/weddings', {
        method: 'POST',
        body: JSON.stringify({
          partner1: partner1.trim(),
          partner2: partner2.trim(),
          title: `${partner1.trim()} & ${partner2.trim()} Wedding`,
          subdomainSlug: subdomainSlug.trim().toLowerCase(),
          startDate,
          endDate,
          venueCity: venueCity.trim(),
          venueSetting,
          tonePackKey,
          themePresetKey,
          sacredCrest,
        }),
      });
      setShowCreateDrawer(false);
      setPartner1('');
      setPartner2('');
      setSubdomainSlug('');
      setHubNotice(`Created wedding "${res.wedding?.title}"! Demo mode auto-hides while live.`);
      await loadHub();
    } catch (err: any) {
      setHubNotice(err?.message || 'Could not create wedding.');
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-6">
        <div className="rounded-2xl bg-white border border-slate-200 px-6 py-4 text-sm text-slate-600">
          Loading Wedding OS Planner Hub...
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200/90 shadow-lg p-6 sm:p-8 space-y-5">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Tharo Wedding OS · Planner Console
            </span>
            <h1 className="text-xl font-bold text-slate-900">Sign in to Your Wedding Agency</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              Manage multi-day Indian weddings, live ceremony delays, 9 bespoke Shaadi themes, room reveal locks, and offline crew desks.
            </p>
          </div>

          {!challengeId ? (
            <form onSubmit={handleRequestOtp} className="space-y-3">
              <div className="inline-flex p-1 rounded-xl bg-slate-100 w-full">
                {(['phone', 'email'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setIdentifierType(t)}
                    className={`flex-1 h-8 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      identifierType === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  {identifierType === 'phone' ? 'WhatsApp / Mobile Number' : 'Agency Email'}
                </span>
                <input
                  type={identifierType === 'phone' ? 'tel' : 'email'}
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={identifierType === 'phone' ? '+919820111222' : 'planner@studio.com'}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={plannerName}
                  onChange={(e) => setPlannerName(e.target.value)}
                  placeholder="Your name (new signup)"
                  className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
                />
                <input
                  type="text"
                  value={agencyName}
                  onChange={(e) => setAgencyName(e.target.value)}
                  placeholder="Agency name (optional)"
                  className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
                />
              </div>
              {authError && <p className="text-xs text-red-600">{authError}</p>}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                {authBusy ? 'Sending OTP...' : 'Continue with OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              {devPreviewCode && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                  Dev OTP Preview: <strong className="font-mono">{devPreviewCode}</strong>
                </div>
              )}
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">6-Digit OTP</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="w-full h-12 rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-lg font-mono tracking-[0.35em]"
                />
              </label>
              {authError && <p className="text-xs text-red-600">{authError}</p>}
              <button
                type="submit"
                disabled={authBusy || otpCode.length < 6}
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
              >
                {authBusy ? 'Verifying...' : 'Open Agency Hub'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setChallengeId(null);
                  setOtpCode('');
                }}
                className="w-full text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Change phone / email
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const demoWedding = weddings.find((w) => w.isDemo);
  const credits = agency?.entitlements?.eventCreditsRemaining ?? 0;

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-[54px] bg-white/90 backdrop-blur-md border-b border-slate-200/85 px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-xs">
            W
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900 leading-tight">
              {agency?.name || 'Wedding Agency Hub'}
            </p>
            <p className="text-[11px] text-slate-500">{user?.name || 'Planner'}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreateDrawer(true)}
            className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Wedding
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 pb-24 lg:pb-8 space-y-4">
        {/* Entitlement & Sandbox KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-white border border-slate-200/85 p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500">Wedding Credits Available</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{credits}</p>
            <p className="text-[11px] text-slate-500 capitalize">
              Plan: {String(agency?.entitlements?.planType || 'free_sandbox').replace(/_/g, ' ')}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200/85 p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500">Active Weddings</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {weddings.filter((w) => !w.isDemo).length}
            </p>
            <p className="text-[11px] text-slate-500">Isolated per-wedding Guest &amp; Host sessions</p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200/85 p-4 flex flex-col justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Interactive Demo Sandbox
              </p>
              <p className="text-xs text-slate-700 mt-1">
                {demoVisibility?.demoVisible
                  ? 'Demo ready (40 families, 15 rooms) — private to your agency.'
                  : 'Auto-hidden while a live real wedding is running.'}
              </p>
            </div>
            {demoVisibility?.demoVisible && (
              <div className="flex items-center gap-2">
                {demoWedding && (
                  <Link
                    href={buildWeddingHref(host, demoWedding.subdomainSlug, 'planner-live')}
                    className="h-8 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    Launch Demo
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleResetDemo}
                  className="h-8 px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Reset Demo
                </button>
              </div>
            )}
          </div>
        </div>

        {hubNotice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-900 flex items-center justify-between">
            <span>{hubNotice}</span>
            <button type="button" onClick={() => setHubNotice(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Multi-Wedding Cards */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-slate-900">Your Weddings</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {weddings.map((w) => (
              <article
                key={String(w._id)}
                className="rounded-2xl bg-white border border-slate-200/85 p-4 flex flex-col justify-between gap-4 hover:border-slate-300 transition"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900 leading-snug">
                      {w.coupleNames?.partner1} &amp; {w.coupleNames?.partner2}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                        w.isDemo
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {w.isDemo ? 'Demo' : w.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-mono">weds.tharo.tech/{w.subdomainSlug}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {w.venueCity}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {new Date(w.startDate).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <Link
                    href={buildWeddingHref(host, w.subdomainSlug, 'planner-live')}
                    className="w-full h-9 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Open Live Command Center</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <div className="grid grid-cols-2 gap-1.5">
                    <a
                      href={buildWeddingHref(host, w.subdomainSlug, 'timetable')}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 inline-flex items-center justify-center gap-1"
                    >
                      Guest Preview
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href={buildWeddingHref(host, w.subdomainSlug, 'host')}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 inline-flex items-center justify-center gap-1"
                    >
                      Host View
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* Slide-Over Cool-Slate Create Wedding Drawer */}
      {showCreateDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/20" onClick={() => setShowCreateDrawer(false)} />
          <form
            onSubmit={handleCreateWedding}
            className="relative z-10 w-full max-w-md h-full bg-[#EEF1F6]/98 border-l border-slate-200 shadow-2xl p-5 overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Create New Wedding</h3>
                <p className="text-xs text-slate-500">Uses 1 active wedding credit.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateDrawer(false)}
                className="w-8 h-8 rounded-xl hover:bg-slate-200/70 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-600" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-700">Partner 1</span>
                <input
                  type="text"
                  required
                  value={partner1}
                  onChange={(e) => setPartner1(e.target.value)}
                  placeholder="Priya"
                  className="w-full h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-700">Partner 2</span>
                <input
                  type="text"
                  required
                  value={partner2}
                  onChange={(e) => setPartner2(e.target.value)}
                  placeholder="Pravin"
                  className="w-full h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Wedding Link Slug</span>
              <input
                type="text"
                required
                value={subdomainSlug}
                onChange={(e) => setSubdomainSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                placeholder="priyawedspravin"
                className="w-full h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs font-mono"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-700">Start Date</span>
                <SalonDatePicker
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDate(nextStart);
                    if (endDate && endDate < nextStart) setEndDate(nextStart);
                  }}
                  className="w-full h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-700">End Date</span>
                <SalonDatePicker
                  value={endDate}
                  onChange={(e) => setEndDate(startDate && e.target.value < startDate ? startDate : e.target.value)}
                  className="w-full h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-700">Destination City</span>
                <input
                  type="text"
                  required
                  value={venueCity}
                  onChange={(e) => setVenueCity(e.target.value)}
                  className="w-full h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-700">Place Setting</span>
                <SalonSelect
                  value={venueSetting}
                  onChange={(e) => setVenueSetting(e.target.value as WeddingVenueSetting)}
                  className="w-full h-10 rounded-xl bg-white border border-slate-200 px-2.5 text-xs"
                >
                  {VENUE_SETTING_OPTIONS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </SalonSelect>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Religion / Tradition Tone Pack</span>
              <SalonSelect
                value={tonePackKey}
                onChange={(e) => {
                  const val = e.target.value;
                  setTonePackKey(val);
                  const rec = COMMUNITY_TONE_RECOMMENDATIONS[val];
                  if (rec) {
                    setThemePresetKey(rec.themeKey);
                    setSacredCrest(rec.sacredCrest);
                  }
                }}
                className="w-full h-10 rounded-xl bg-white border border-slate-200 px-2.5 text-xs"
              >
                {(tonePacks.length > 0
                  ? tonePacks
                  : Object.keys(COMMUNITY_TONE_RECOMMENDATIONS).map((k) => ({ packKey: k, name: k }))
                ).map((p: any) => (
                  <option key={p.packKey} value={p.packKey}>
                    {p.name}
                  </option>
                ))}
              </SalonSelect>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Initial Shaadi Theme (9 Themes)</span>
              <SalonSelect
                value={themePresetKey}
                onChange={(e) => setThemePresetKey(e.target.value)}
                className="w-full h-10 rounded-xl bg-white border border-slate-200 px-2.5 text-xs"
              >
                {WEDDING_THEME_CATALOG.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name} ({t.tradition})
                  </option>
                ))}
              </SalonSelect>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Sacred Crest Header</span>
              <input
                type="text"
                value={sacredCrest}
                onChange={(e) => setSacredCrest(e.target.value)}
                className="w-full h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs"
              />
            </label>

            <button
              type="submit"
              disabled={actionBusy}
              className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
            >
              {actionBusy ? 'Creating Wedding...' : 'Launch Wedding Workspace'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
