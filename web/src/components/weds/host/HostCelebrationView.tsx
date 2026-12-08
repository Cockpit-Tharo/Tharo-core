'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  Users,
  Palette,
  BedDouble,
  CheckCircle2,
  Heart,
  Car,
  Upload,
  Send,
  Eye,
  KeyRound,
  Copy,
  Check,
  ShieldCheck,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import {
  CeremonyPhaseKey,
  normalizeThemeKey,
  VENUE_SETTING_OPTIONS,
  WEDDING_THEME_CATALOG,
  WeddingVenueSetting,
} from '@/weds/lib/themeEngine';
import { useWeddingTheme } from '../WeddingThemeProvider';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { DestinationHorizonAccent } from '../themes/DestinationHorizonAccent';
import { ThemeMobilePreviewFrame } from '../themes/ThemeMobilePreviewFrame';

type HostTab = 'snapshot' | 'guests' | 'arrivals' | 'design' | 'rooms' | 'approvals';

interface HostCelebrationViewProps {
  slug: string;
  host: string;
}

export function HostCelebrationView({ slug, host }: HostCelebrationViewProps) {
  const { setThemeTokens } = useWeddingTheme();
  const [activeTab, setActiveTab] = useState<HostTab>('snapshot');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [weddingId, setWeddingId] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Host Theme & Design request state
  const [selectedTheme, setSelectedTheme] = useState<string>('royal_rajasthani');
  const [selectedCrest, setSelectedCrest] = useState<string>('');
  const [selectedSetting, setSelectedSetting] = useState<WeddingVenueSetting>('palace_fort');
  const [designNote, setDesignNote] = useState<string>('');
  const [previewPhase, setPreviewPhase] = useState<CeremonyPhaseKey>('pre_wedding');

  // Room note drafts
  const [roomNotes, setRoomNotes] = useState<Record<string, string>>({});

  // Family helper generator
  const [helperLabel, setHelperLabel] = useState('Mama Ji — Arrival Helper');
  const [helperPin, setHelperPin] = useState('2468');
  const [issuedHelper, setIssuedHelper] = useState<{ passToken: string; pin: string; label: string } | null>(null);
  const [copiedHelper, setCopiedHelper] = useState(false);

  // Host live ceremony adjustment / contingency state
  const [editingLiveCeremonyId, setEditingLiveCeremonyId] = useState<string | null>(null);
  const [hostLiveReason, setHostLiveReason] = useState('');
  const [hostLiveVenue, setHostLiveVenue] = useState('');
  const [hostLiveDelay, setHostLiveDelay] = useState(0);
  const [hostNotifyWhatsApp, setHostNotifyWhatsApp] = useState(true);
  const [hostIncludePendingVenue, setHostIncludePendingVenue] = useState(false);

  const loadHostDashboard = useCallback(async () => {
    try {
      const lookup = await weddingApiFetch(`/host/weddings/by-slug/${encodeURIComponent(slug)}`);
      const wid = lookup.weddingId;
      setWeddingId(wid);

      const data = await weddingApiFetch(`/host/weddings/${encodeURIComponent(wid)}/dashboard`);
      setDashboard(data);
      if (data?.wedding?.baseThemeTokens) {
        setThemeTokens(data.wedding.baseThemeTokens, data.wedding.themePresetKey);
      }
      if (data?.wedding) {
        setSelectedTheme(normalizeThemeKey(data.wedding.hostDesignRequest?.themeKey || data.wedding.themePresetKey));
        setSelectedCrest(
          data.wedding.hostDesignRequest?.sacredCrest ??
            data.wedding.sacredCrest ??
            data.wedding.toneCopy?.default?.blessingHeader ??
            ''
        );
        setSelectedSetting(
          data.wedding.hostDesignRequest?.venueSetting || data.wedding.venueSetting || 'city_banquet'
        );
      }
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Family Host Celebration View.');
    } finally {
      setLoading(false);
    }
  }, [slug, setThemeTokens]);

  useEffect(() => {
    loadHostDashboard();
  }, [loadHostDashboard]);

  // Live SSE updates for family joins & arrival check-ins
  useEffect(() => {
    if (!weddingId || typeof EventSource === 'undefined') return;
    const es = new EventSource(
      `/api/wedding/host/weddings/${encodeURIComponent(weddingId)}/events/stream`,
      { withCredentials: true }
    );
    const refresh = () => loadHostDashboard();
    es.addEventListener('family_member_joined', refresh);
    es.addEventListener('ceremony.status_changed', refresh);
    es.addEventListener('wedding.theme_published', refresh);
    es.addEventListener('rsvp.updated', refresh);
    es.addEventListener('room.published', refresh);
    return () => es.close();
  }, [weddingId, loadHostDashboard]);

  const handleSubmitDesignRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weddingId) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/host/weddings/${encodeURIComponent(weddingId)}/design-request`, {
        method: 'POST',
        body: JSON.stringify({
          themeKey: selectedTheme,
          sacredCrest: selectedCrest,
          venueSetting: selectedSetting,
          note: designNote.trim() || undefined,
        }),
      });
      setNotice('Your design preference has been sent to your Wedding Planner for 1-click publishing!');
      setDesignNote('');
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to send design request.');
    } finally {
      setBusy(false);
    }
  };

  const handleDraftInviteUpload = async (file: File) => {
    if (!weddingId) return;
    setBusy(true);
    setNotice(null);
    try {
      const signed = await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(weddingId)}/invite-draft/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || 'application/pdf',
          }),
        }
      );

      if (signed.uploadUrl && signed.uploadUrl.startsWith('http')) {
        await fetch(signed.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        }).catch(() => {});
      }

      const mediaType = file.type.startsWith('image/')
        ? 'image'
        : file.type.startsWith('video/')
        ? 'video'
        : 'pdf';

      await weddingApiFetch(`/host/weddings/${encodeURIComponent(weddingId)}/invite-draft`, {
        method: 'POST',
        body: JSON.stringify({
          storageKey: signed.storageKey,
          url: signed.publicUrl || undefined,
          mediaType,
        }),
      });
      setNotice(
        'Custom invite uploaded safely as a Host Draft! Your planner will review & publish it to guests.'
      );
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Invite upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRoomNote = async (roomId: string) => {
    if (!weddingId) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(weddingId)}/rooms/${encodeURIComponent(roomId)}/note`,
        {
          method: 'POST',
          body: JSON.stringify({ note: roomNotes[roomId] || '' }),
        }
      );
      setNotice('Room preference note saved for your planner.');
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Could not save room note.');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveESign = async () => {
    if (!weddingId) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/host/weddings/${encodeURIComponent(weddingId)}/approve-proof`, {
        method: 'POST',
      });
      setNotice('Pre-Broadcast E-Sign Proof approved! Your planner can now dispatch invitations.');
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'E-Sign approval failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFamilyHelper = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weddingId) return;
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(`/host/weddings/${encodeURIComponent(weddingId)}/family-helpers`, {
        method: 'POST',
        body: JSON.stringify({
          label: helperLabel.trim() || 'Family Helper',
          pin: helperPin.trim() || '2468',
          pinRequired: true,
        }),
      });
      const token = out.pass?.passToken || out.passToken;
      if (token) {
        setIssuedHelper({
          passToken: token,
          pin: out.plainPin || helperPin || '2468',
          label: out.pass?.label || helperLabel,
        });
      }
      setNotice('72-hour Family Helper link generated!');
    } catch (err: any) {
      setNotice(err?.message || 'Could not create family helper link.');
    } finally {
      setBusy(false);
    }
  };

  const handleHostCeremonyOverride = async (
    ceremonyId: string,
    payload: {
      action: 'delay' | 'contingency' | 'restore_primary';
      delayMinutes?: number;
      contingencyPlanId?: string;
      customVenueName?: string;
      customReason?: string;
      notifyAttendingGuests?: boolean;
      includePendingForVenueAlert?: boolean;
    }
  ) => {
    if (!weddingId) return;
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(weddingId)}/ceremonies/override`,
        {
          method: 'POST',
          body: JSON.stringify({ ceremonyId, ...payload }),
        }
      );
      const alertInfo =
        out?.queuedAlerts > 0
          ? ` Notified ${out.queuedAlerts} attending household(s) on WhatsApp.`
          : '';
      setNotice(`Live ceremony schedule updated for guests.${alertInfo}`);
      setEditingLiveCeremonyId(null);
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update ceremony schedule.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="weds-ornamental-card rounded-3xl px-6 py-4 text-sm text-[color:var(--wed-muted-ink)]">
          Preparing your Family Host celebration view...
        </div>
      </div>
    );
  }

  if (error || !dashboard?.wedding) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="weds-ornamental-card max-w-md rounded-3xl p-6 text-center space-y-3">
          <p className="text-sm font-semibold">{error || 'Unable to load Host view.'}</p>
          <Link
            href={buildWeddingHref(host, slug)}
            className="inline-flex min-h-[42px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold items-center"
          >
            Return to Invitation Cover
          </Link>
        </div>
      </div>
    );
  }

  const wedding = dashboard.wedding;
  const catering = dashboard.catering || {};
  const ceremonies: any[] = dashboard.ceremonies || [];
  const householdsList: any[] = dashboard.households || [];
  const rooms: any[] = dashboard.roomsOverview || [];
  const pickups: any[] = dashboard.pickupTracker || [];
  const familyJoins: any[] = dashboard.familyCodeJoins || [];
  const liveFeed: any[] = dashboard.liveFeed || [];
  const blessings: any[] = dashboard.blessingsFeed || [];
  const vvipArrivals: any[] = dashboard.vvipAndElderArrivals || [];

  const guestPreviewHref = buildWeddingHref(host, slug, 'timetable');

  const tabs: Array<{ key: HostTab; label: string; icon: any }> = [
    { key: 'snapshot', label: 'Celebration Snapshot', icon: Sparkles },
    { key: 'guests', label: 'Guest Split', icon: Users },
    { key: 'arrivals', label: 'Family & Arrivals', icon: Car },
    { key: 'design', label: 'Theme & Design', icon: Palette },
    { key: 'rooms', label: 'Rooms & Notes', icon: BedDouble },
    { key: 'approvals', label: 'Proof & Helpers', icon: ShieldCheck },
  ];

  return (
    <div
      className="min-h-[100dvh] w-full pb-12"
      style={{
        backgroundImage:
          'radial-gradient(circle at 18% 0%, color-mix(in srgb, var(--wed-accent) 13%, transparent), transparent 44%), radial-gradient(circle at 86% 100%, color-mix(in srgb, var(--wed-primary) 10%, transparent), transparent 46%)',
      }}
    >
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-5 space-y-5">
        {/* Celebratory Shaadi Host Header */}
        <header className="weds-ornamental-card rounded-[28px] p-5 sm:p-7 text-center space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-[color:var(--wed-primary)]">
                <Heart className="w-3.5 h-3.5" />
                Family Host Sanctuary
              </span>
              <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-muted-ink)]">
                {wedding.isDemo ? 'Demo Sandbox (Simulated)' : 'Live Cloud API'}
              </span>
            </div>
            <Link
              href={guestPreviewHref}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview as Guest
            </Link>
          </div>

          {(wedding.sacredCrest || wedding.toneCopy?.default?.blessingHeader) && (
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--wed-primary)]">
              {wedding.sacredCrest || wedding.toneCopy?.default?.blessingHeader}
            </p>
          )}

          <h1 className="weds-editorial-heading text-3xl sm:text-4xl font-semibold tracking-tight">
            {wedding.coupleNames?.partner1} <span className="italic text-[color:var(--wed-accent)]">&amp;</span>{' '}
            {wedding.coupleNames?.partner2}
          </h1>

          <DestinationHorizonAccent venueCity={wedding.venueCity} venueSetting={wedding.venueSetting} compact />

          {/* Celebratory Pill Tab Bar */}
          <nav className="pt-2 flex flex-wrap items-center justify-center gap-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`min-h-[40px] px-4 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] shadow-sm'
                      : 'bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/35 text-[color:var(--wed-ink)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        {notice && (
          <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/45 px-4 py-3 text-sm font-medium text-[color:var(--wed-ink)] text-center">
            {notice}
          </div>
        )}

        {/* TAB 1: Celebration Snapshot */}
        {activeTab === 'snapshot' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="weds-ornamental-card rounded-3xl p-4 text-center space-y-1">
                <p className="text-[11px] uppercase tracking-wider text-[color:var(--wed-muted-ink)] font-semibold">
                  Confirmed Guests
                </p>
                <p className="weds-editorial-heading text-3xl font-bold weds-tabular text-[color:var(--wed-primary)]">
                  {catering.totalAttendingPax ?? catering.totalConfirmedPax ?? 0}
                </p>
              </div>
              {Object.entries(catering.dietaryTotals || {}).slice(0, 2).map(([dietLabel, count]) => (
                <div key={dietLabel} className="weds-ornamental-card rounded-3xl p-4 text-center space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-[color:var(--wed-muted-ink)] font-semibold truncate">
                    {dietLabel}
                  </p>
                  <p className="weds-editorial-heading text-3xl font-bold weds-tabular text-[color:var(--wed-accent)]">
                    {Number(count || 0)}
                  </p>
                </div>
              ))}
              {Object.keys(catering.dietaryTotals || {}).length === 0 && (
                <div className="weds-ornamental-card rounded-3xl p-4 text-center space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-[color:var(--wed-muted-ink)] font-semibold">
                    Confirmed Families
                  </p>
                  <p className="weds-editorial-heading text-3xl font-bold weds-tabular text-[color:var(--wed-accent)]">
                    {catering.confirmedHouseholds ?? 0}
                  </p>
                </div>
              )}
              <div className="weds-ornamental-card rounded-3xl p-4 text-center space-y-1">
                <p className="text-[11px] uppercase tracking-wider text-[color:var(--wed-muted-ink)] font-semibold">
                  {catering.chauviharCount > 0 ? 'Chauvihar Early' : 'Kids / Elders'}
                </p>
                <p className="weds-editorial-heading text-3xl font-bold weds-tabular">
                  {catering.chauviharCount > 0
                    ? catering.chauviharCount
                    : (catering.ageTotals?.child || 0) + (catering.ageTotals?.elder || 0)}
                </p>
              </div>
            </div>

            {/* Per-Ceremony Confirmed Cards + Host Live Adjustments */}
            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="weds-editorial-heading text-xl font-semibold">
                    Ceremonies &amp; Live Adjustments
                  </h2>
                  {dashboard?.automationSummary && (
                    <p className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                      WhatsApp Automation: {dashboard.automationSummary.queuedPrep || 0} prep queued ·{' '}
                      {dashboard.automationSummary.queuedNudge || 0} pending RSVP nudges ·{' '}
                      {dashboard.automationSummary.completedCount || 0} sent/simulated
                      {dashboard.automationSummary.gateDiagnostics
                        ? ` · Skips G1:${dashboard.automationSummary.gateDiagnostics.gate1Skipped} G2:${dashboard.automationSummary.gateDiagnostics.gate2Skipped} G3:${dashboard.automationSummary.gateDiagnostics.gate3Suppressed}`
                        : ''}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--wed-ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hostNotifyWhatsApp}
                      onChange={(e) => setHostNotifyWhatsApp(e.target.checked)}
                    />
                    <span>Notify attending guests on WhatsApp</span>
                  </label>
                  {hostNotifyWhatsApp && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[color:var(--wed-muted-ink)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hostIncludePendingVenue}
                        onChange={(e) => setHostIncludePendingVenue(e.target.checked)}
                      />
                      <span>+ Pending RSVPs on venue change</span>
                    </label>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ceremonies.map((c) => {
                  const cid = String(c._id);
                  const counts =
                    (catering.perCeremony || []).find((pc: any) => String(pc.ceremonyId) === cid) || {};
                  const activeVenue =
                    c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName;
                  const isAdjusting = editingLiveCeremonyId === cid;

                  return (
                    <div
                      key={cid}
                      className="rounded-2xl bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/30 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-sm">{c.title}</p>
                        <span className="weds-tabular text-sm font-bold text-[color:var(--wed-primary)]">
                          {counts.attendingCount ?? counts.confirmedPax ?? 0} attending
                        </span>
                      </div>
                      <p className="text-xs text-[color:var(--wed-muted-ink)]">
                        {activeVenue}
                        {c.usingBackupVenue ? ` (${c.activeNoticeReason || 'Alternate Venue'})` : ''} · Dress:{' '}
                        {c.dressCode || 'Festive Traditional'}
                        {c.delayMinutes > 0 ? ` · +${c.delayMinutes}m delayed` : ''}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleHostCeremonyOverride(cid, {
                              action: 'delay',
                              delayMinutes: 15,
                              notifyAttendingGuests: hostNotifyWhatsApp,
                            })
                          }
                          className="px-2.5 py-1 rounded-full border border-[color:var(--wed-accent)]/40 text-[11px] font-semibold cursor-pointer"
                        >
                          +15m
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleHostCeremonyOverride(cid, {
                              action: 'delay',
                              delayMinutes: 30,
                              notifyAttendingGuests: hostNotifyWhatsApp,
                            })
                          }
                          className="px-2.5 py-1 rounded-full border border-[color:var(--wed-accent)]/40 text-[11px] font-semibold cursor-pointer"
                        >
                          +30m
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (isAdjusting) {
                              setEditingLiveCeremonyId(null);
                            } else {
                              setEditingLiveCeremonyId(cid);
                              setHostLiveReason(c.activeNoticeReason || '');
                              setHostLiveVenue(c.backupVenueName || '');
                              setHostLiveDelay(0);
                            }
                          }}
                          className="px-3 py-1 rounded-full bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] text-[11px] font-semibold cursor-pointer"
                        >
                          {isAdjusting ? 'Close' : 'Switch / Edit Live'}
                        </button>
                      </div>

                      {isAdjusting && (
                        <div className="pt-2 mt-2 border-t border-[color:var(--wed-accent)]/20 space-y-2">
                          {(c.contingencies || []).length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {(c.contingencies || []).map((plan: any) => (
                                <button
                                  key={plan.planId}
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleHostCeremonyOverride(cid, {
                                      action: 'contingency',
                                      contingencyPlanId: plan.planId,
                                      notifyAttendingGuests: hostNotifyWhatsApp,
                                      includePendingForVenueAlert: hostIncludePendingVenue,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-[10.5px] font-semibold cursor-pointer"
                                >
                                  Apply: {plan.label}
                                </button>
                              ))}
                            </div>
                          )}
                          <input
                            type="text"
                            value={hostLiveReason}
                            onChange={(e) => setHostLiveReason(e.target.value)}
                            placeholder="Custom reason (e.g. Moved indoors / Shifted +30m)"
                            className="w-full h-8 rounded-xl px-2.5 text-xs bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35"
                          />
                          <div className="grid grid-cols-3 gap-1.5">
                            <input
                              type="text"
                              value={hostLiveVenue}
                              onChange={(e) => setHostLiveVenue(e.target.value)}
                              placeholder="New venue (optional)"
                              className="col-span-2 h-8 rounded-xl px-2.5 text-xs bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35"
                            />
                            <input
                              type="number"
                              min={0}
                              value={hostLiveDelay}
                              onChange={(e) => setHostLiveDelay(Number(e.target.value || 0))}
                              placeholder="+Min"
                              className="h-8 rounded-xl px-2.5 text-xs bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 weds-tabular"
                            />
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleHostCeremonyOverride(cid, {
                                  action: 'contingency',
                                  customVenueName: hostLiveVenue.trim() || undefined,
                                  customReason: hostLiveReason.trim() || undefined,
                                  delayMinutes: hostLiveDelay > 0 ? hostLiveDelay : undefined,
                                  notifyAttendingGuests: hostNotifyWhatsApp,
                                  includePendingForVenueAlert: hostIncludePendingVenue,
                                })
                              }
                              className="px-3 py-1 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-[11px] font-semibold cursor-pointer"
                            >
                              Save Live Change
                            </button>
                            {c.usingBackupVenue && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleHostCeremonyOverride(cid, {
                                    action: 'restore_primary',
                                    notifyAttendingGuests: hostNotifyWhatsApp,
                                    includePendingForVenueAlert: hostIncludePendingVenue,
                                  })
                                }
                                className="px-3 py-1 rounded-full border border-[color:var(--wed-accent)]/40 text-[11px] font-semibold cursor-pointer"
                              >
                                Restore Primary Venue
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Warm Blessings from Relatives Unable to Attend */}
            {blessings.length > 0 && (
              <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3">
                <h2 className="weds-editorial-heading text-xl font-semibold">
                  Blessings Sent with Love
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {blessings.map((b) => (
                    <div
                      key={b.householdId}
                      className="rounded-2xl bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/25 p-4 space-y-1"
                    >
                      <p className="text-xs font-semibold text-[color:var(--wed-primary)]">
                        {b.householdName}
                      </p>
                      <p className="text-sm italic text-[color:var(--wed-ink)]/90">
                        &ldquo;{b.blessingNote}&rdquo;
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: Guest List & Ceremony Split (Read-Only Host View) */}
        {activeTab === 'guests' && (
          <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="weds-editorial-heading text-xl font-semibold">
                Invited Families &amp; Ceremony Split ({householdsList.length})
              </h2>
              <span className="text-xs font-medium text-[color:var(--wed-muted-ink)]">
                Seat caps and tiers configured by your Wedding Planner
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {householdsList.map((hh) => {
                const cap = hh.invitedSeatCap ?? hh.maxMembersCap ?? 6;
                const scopeLabel =
                  hh.inviteScope === 'individual'
                    ? 'Individual (1)'
                    : hh.inviteScope === 'couple'
                    ? 'Couple (2)'
                    : hh.inviteScope === 'named_only'
                    ? 'Named Only'
                    : 'Sahparivar';
                return (
                  <div
                    key={String(hh._id)}
                    className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                          {hh.salutation} {hh.householdName}
                        </p>
                        <p className="text-[11px] text-[color:var(--wed-muted-ink)] capitalize">
                          {hh.side} · {scopeLabel} · {(hh.members || []).length}/{cap} seats
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold capitalize text-[color:var(--wed-primary)]">
                        {hh.rsvpStatus}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 3: Live Family & Arrival Feed */}
        {activeTab === 'arrivals' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3">
              <h2 className="weds-editorial-heading text-xl font-semibold flex items-center gap-2">
                <Car className="w-5 h-5 text-[color:var(--wed-primary)]" />
                Live Airport Pickups &amp; VVIP Elders
              </h2>
              <div className="space-y-2.5">
                {pickups.map((p) => (
                  <div
                    key={String(p._id)}
                    className="rounded-2xl bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/25 p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{p.batchLabel}</p>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[color:var(--wed-surface)] text-[color:var(--wed-primary)] capitalize">
                        {p.status}
                      </span>
                    </div>
                    <p className="text-xs text-[color:var(--wed-muted-ink)]">
                      Driver: {p.driverName || 'Assigned'} ·{' '}
                      {(p.memberStops || []).map((s: any) => s.memberName || s.householdName).join(', ')}
                    </p>
                  </div>
                ))}
                {vvipArrivals.slice(0, 6).map((h) => (
                  <div
                    key={String(h._id)}
                    className="rounded-2xl bg-[color:var(--wed-bg)]/70 border border-[color:var(--wed-accent)]/20 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-semibold">
                      {h.salutation} {h.householdName}
                    </span>
                    <span className="uppercase font-semibold text-[color:var(--wed-accent)]">
                      {h.elderlyFlag ? 'Elder Care' : h.vipTier}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3">
              <h2 className="weds-editorial-heading text-xl font-semibold">
                Family Code Joins &amp; Live Updates
              </h2>
              {familyJoins.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--wed-accent)]">
                    Relatives Joined via Family Invite Code
                  </p>
                  {familyJoins.map((j, i) => (
                    <div
                      key={i}
                      className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 px-3.5 py-2.5 text-xs"
                    >
                      <strong>{j.memberName}</strong> joined <strong>{j.householdName}</strong> (
                      <span className="font-mono">{j.familyInviteCode}</span>)
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                {liveFeed.map((ev) => (
                  <div
                    key={String(ev._id)}
                    className="rounded-2xl bg-[color:var(--wed-bg)]/80 border border-[color:var(--wed-accent)]/20 p-3 text-xs space-y-0.5"
                  >
                    <p className="font-medium text-[color:var(--wed-ink)]">{ev.summary}</p>
                    <p className="text-[11px] text-[color:var(--wed-muted-ink)] weds-tabular">
                      {ev.actorName} · {new Date(ev.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                ))}
                {liveFeed.length === 0 && familyJoins.length === 0 && (
                  <p className="text-xs text-[color:var(--wed-muted-ink)]">
                    Live arrivals and family code joins will appear here automatically.
                  </p>
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: Dedicated Host Theme & Design Studio */}
        {activeTab === 'design' && (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
            <div className="space-y-4">
              <form
                onSubmit={handleSubmitDesignRequest}
                className="weds-ornamental-card rounded-[26px] p-5 space-y-4"
              >
                <div>
                  <h2 className="weds-editorial-heading text-2xl font-semibold">
                    Explore All 9 Shaadi Themes
                  </h2>
                  <p className="text-xs text-[color:var(--wed-muted-ink)] mt-1">
                    Preview every tradition theme &amp; sacred emblem on the live mobile frame, then send your favorite to your planner to publish.
                  </p>
                </div>

                {wedding.hostDesignRequest && (
                  <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/40 px-4 py-2.5 text-xs">
                    Last design request: <strong>{wedding.hostDesignRequest.themeKey}</strong> (
                    <span className="capitalize font-semibold text-[color:var(--wed-primary)]">
                      {wedding.hostDesignRequest.status}
                    </span>
                    )
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {WEDDING_THEME_CATALOG.map((item) => {
                    const skin = item.ceremonySkins.pre_wedding;
                    const active = selectedTheme === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setSelectedTheme(item.key);
                          if (!selectedCrest) setSelectedCrest(item.defaultSacredCrest);
                        }}
                        className={`text-left rounded-2xl p-3 border transition cursor-pointer space-y-1.5 ${
                          active
                            ? 'border-[color:var(--wed-primary)] ring-2 ring-[color:var(--wed-primary)]/25 bg-[color:var(--wed-bg)]'
                            : 'border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-bg)]/60'
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <span
                            className="w-4 h-4 rounded-full border border-black/10"
                            style={{ backgroundColor: skin.background }}
                          />
                          <span
                            className="w-4 h-4 rounded-full border border-black/10"
                            style={{ backgroundColor: skin.primary }}
                          />
                          <span
                            className="w-4 h-4 rounded-full border border-black/10"
                            style={{ backgroundColor: skin.accent }}
                          />
                        </div>
                        <p className="text-xs font-semibold">{item.name}</p>
                        <p className="text-[11px] text-[color:var(--wed-muted-ink)]">{item.tradition}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                      Sacred Header Crest
                    </span>
                    <input
                      type="text"
                      value={selectedCrest}
                      onChange={(e) => setSelectedCrest(e.target.value)}
                      placeholder="e.g. || Shree Ganeshay Namah ||"
                      className="w-full h-10 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-3.5 text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                      Destination Setting
                    </span>
                    <SalonSelect
                      value={selectedSetting}
                      onChange={(e) => setSelectedSetting(e.target.value as WeddingVenueSetting)}
                      className="w-full h-10 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-3 text-sm"
                    >
                      {VENUE_SETTING_OPTIONS.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </SalonSelect>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                    Note to Planner (Optional)
                  </span>
                  <input
                    type="text"
                    value={designNote}
                    onChange={(e) => setDesignNote(e.target.value)}
                    placeholder="e.g. Parents loved the pearl-ivory gold borders!"
                    className="w-full h-10 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-3.5 text-sm"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {busy ? 'Sending...' : 'Request / Approve Design'}
                </button>
              </form>

              {/* Custom Invite Draft Uploader */}
              <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="weds-editorial-heading text-lg font-semibold flex items-center gap-2">
                      <Upload className="w-4 h-4 text-[color:var(--wed-primary)]" />
                      Upload Family Custom Invite Card (Saved as Draft)
                    </h3>
                    <p className="text-xs text-[color:var(--wed-muted-ink)]">
                      Upload a custom PDF/image invite designed by your studio. It saves safely as a draft until your planner publishes it.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 capitalize">
                    {wedding.customInviteMedia?.status || 'none'}
                  </span>
                </div>
                <input
                  type="file"
                  accept="image/*,application/pdf,video/mp4"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleDraftInviteUpload(f);
                  }}
                  className="block w-full text-xs file:mr-3 file:h-9 file:px-4 file:rounded-full file:border-0 file:bg-[color:var(--wed-primary)] file:text-[color:var(--wed-bg)] file:text-xs file:font-semibold"
                />
              </section>
            </div>

            {/* Live Phone Preview */}
            <aside className="weds-ornamental-card rounded-[26px] p-4 space-y-3 lg:sticky lg:top-4">
              <div className="flex flex-wrap justify-center gap-1.5">
                {(['pre_wedding', 'haldi', 'mehendi', 'sangeet', 'pheras'] as CeremonyPhaseKey[]).map(
                  (ph) => (
                    <button
                      key={ph}
                      type="button"
                      onClick={() => setPreviewPhase(ph)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize cursor-pointer ${
                        previewPhase === ph
                          ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)]'
                          : 'bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30'
                      }`}
                    >
                      {ph.replace('_', ' ')}
                    </button>
                  )
                )}
              </div>
              <ThemeMobilePreviewFrame
                themeKey={selectedTheme}
                phase={previewPhase}
                partner1={wedding.coupleNames?.partner1 || 'Bride'}
                partner2={wedding.coupleNames?.partner2 || 'Groom'}
                venueCity={wedding.venueCity}
                venueSetting={selectedSetting}
                sacredCrest={selectedCrest}
              />
            </aside>
          </div>
        )}

        {/* TAB 4: Read-Only Rooms Overview + Preference Notes */}
        {activeTab === 'rooms' && (
          <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
            <div>
              <h2 className="weds-editorial-heading text-2xl font-semibold">
                Hotel Rooms Overview &amp; Family Notes
              </h2>
              <p className="text-xs text-[color:var(--wed-muted-ink)]">
                Read-only hospitality view. Add gentle preference notes for your planner (e.g., elders near lift, extra crib).
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {rooms.map((room) => (
                <div
                  key={String(room._id)}
                  className="rounded-2xl bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/30 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm weds-tabular">Room {room.roomNumber}</p>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[color:var(--wed-surface)] text-[color:var(--wed-primary)] capitalize">
                      {String(room.visibility || '').replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-[color:var(--wed-muted-ink)]">
                    {room.hotelName} · Floor {room.floor} · {room.wing} wing
                    {room.hamperPlaced ? ' · Welcome Hamper Placed' : ''}
                  </p>
                  {room.hostPreferenceNote && (
                    <p className="text-xs italic text-[color:var(--wed-primary)]">
                      Saved note: &ldquo;{room.hostPreferenceNote}&rdquo;
                    </p>
                  )}
                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      value={roomNotes[String(room._id)] ?? ''}
                      onChange={(e) =>
                        setRoomNotes((prev) => ({ ...prev, [String(room._id)]: e.target.value }))
                      }
                      placeholder="Add family preference note"
                      className="flex-1 h-9 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 px-2.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaveRoomNote(String(room._id))}
                      className="h-9 px-3 rounded-xl bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 5: Pre-Broadcast E-Sign Approval & 72h Family Helper Links */}
        {activeTab === 'approvals' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
              <h2 className="weds-editorial-heading text-2xl font-semibold">
                Pre-Broadcast E-Sign Proof Approval
              </h2>
              <p className="text-sm text-[color:var(--wed-muted-ink)] leading-relaxed">
                Confirm that couple names, dates, and hospitality greetings look right so your Wedding Planner can safely send WhatsApp invitations.
              </p>

              {wedding.eSignApproval?.approved ? (
                <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/40 p-4 flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-[color:var(--wed-primary)] shrink-0" />
                  <div className="text-xs space-y-0.5">
                    <p className="font-semibold text-sm">Proof Approved &amp; Locked</p>
                    <p className="text-[color:var(--wed-muted-ink)]">
                      Signed by {wedding.eSignApproval.approvedByName || 'Family Host'} on{' '}
                      {wedding.eSignApproval.approvedAt
                        ? new Date(wedding.eSignApproval.approvedAt).toLocaleDateString('en-IN')
                        : 'record'}
                    </p>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleApproveESign}
                  className="w-full min-h-[48px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  1-Tap Approve &amp; E-Sign Wedding Proof
                </button>
              )}
            </section>

            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
              <div>
                <h2 className="weds-editorial-heading text-2xl font-semibold flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[color:var(--wed-primary)]" />
                  72-Hour Family Helper Link
                </h2>
                <p className="text-xs text-[color:var(--wed-muted-ink)] mt-1">
                  Share a temporary mobile checklist with cousins or uncles helping at the airport or hotel desk.
                </p>
              </div>

              <form onSubmit={handleCreateFamilyHelper} className="space-y-3">
                <input
                  type="text"
                  required
                  value={helperLabel}
                  onChange={(e) => setHelperLabel(e.target.value)}
                  placeholder="Helper name / desk"
                  className="w-full h-10 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-3.5 text-sm"
                />
                <input
                  type="text"
                  maxLength={6}
                  value={helperPin}
                  onChange={(e) => setHelperPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="4-digit PIN (e.g. 2468)"
                  className="w-full h-10 rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-3.5 text-sm font-mono"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[44px] rounded-full bg-[color:var(--wed-ink)] text-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer"
                >
                  Generate 72h Helper Pass
                </button>
              </form>

              {issuedHelper && (
                <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/40 p-3.5 text-xs space-y-2">
                  <p className="font-semibold">
                    {issuedHelper.label} · PIN: <span className="font-mono">{issuedHelper.pin}</span>
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      const path = buildWeddingHref(
                        host,
                        slug,
                        `crew/${encodeURIComponent(issuedHelper.passToken)}`
                      );
                      const full =
                        typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
                      await navigator.clipboard.writeText(full).catch(() => {});
                      setCopiedHelper(true);
                      setTimeout(() => setCopiedHelper(false), 1800);
                    }}
                    className="min-h-[36px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedHelper ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedHelper ? 'Copied Link!' : 'Copy Helper Link'}
                  </button>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
