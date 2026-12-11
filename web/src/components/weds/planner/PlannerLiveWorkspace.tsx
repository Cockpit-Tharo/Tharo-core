'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Palette,
  Users,
  MessageSquareWarning,
  Send,
  BedDouble,
  Car,
  Radio,
  Clock,
  CloudRain,
  Pin,
  Sparkles,
  ExternalLink,
  ArrowLeft,
  Menu,
  X,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref, getPlannerBasePath } from '@/weds/lib/routing';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { PlannerThemeDesignTab } from './PlannerThemeDesignTab';
import { PlannerHouseholdsTab } from './PlannerHouseholdsTab';
import { PlannerCommsAndTriageTab } from './PlannerCommsAndTriageTab';
import { PlannerLogisticsTab } from './PlannerLogisticsTab';

type PlannerTabKey =
  | 'overview'
  | 'theme'
  | 'households'
  | 'triage'
  | 'composer'
  | 'rooms'
  | 'pickups';

interface PlannerLiveWorkspaceProps {
  slug: string;
  host: string;
}

export function PlannerLiveWorkspace({ slug, host }: PlannerLiveWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<PlannerTabKey>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [weddingId, setWeddingId] = useState<string | null>(null);
  const [overview, setOverview] = useState<any | null>(null);
  const [presets, setPresets] = useState<{ themes: any[]; tonePacks: any[] }>({ themes: [], tonePacks: [] });
  const [households, setHouseholds] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [crewPasses, setCrewPasses] = useState<any[]>([]);
  const [triage, setTriage] = useState<any | null>(null);

  // Live Event Control Bar state
  const [selectedCeremonyId, setSelectedCeremonyId] = useState<string>('');
  const [cascadeDelay, setCascadeDelay] = useState<boolean>(true);
  const [notifyWhatsApp, setNotifyWhatsApp] = useState<boolean>(true);
  const [includePendingVenue, setIncludePendingVenue] = useState<boolean>(false);
  const [overrideBusy, setOverrideBusy] = useState(false);
  const [barNotice, setBarNotice] = useState<string | null>(null);

  // Split Retention state
  const [idRetDays, setIdRetDays] = useState<number>(10);
  const [galleryRetDays, setGalleryRetDays] = useState<number>(45);
  const [savingRetention, setSavingRetention] = useState(false);

  const loadWorkspace = useCallback(async () => {
    try {
      const lookup = await weddingApiFetch(`/planner/weddings/by-slug/${encodeURIComponent(slug)}`);
      const wid = lookup.weddingId;
      setWeddingId(wid);

      const [ov, pr, hh, rm, pk, gp, cp, tr] = await Promise.all([
        weddingApiFetch(`/planner/weddings/${encodeURIComponent(wid)}/overview`),
        weddingApiFetch('/planner/presets'),
        weddingApiFetch(`/planner/weddings/${encodeURIComponent(wid)}/households`),
        weddingApiFetch(`/planner/weddings/${encodeURIComponent(wid)}/rooms`),
        weddingApiFetch(`/planner/weddings/${encodeURIComponent(wid)}/pickups`),
        weddingApiFetch(`/planner/weddings/${encodeURIComponent(wid)}/groups`),
        weddingApiFetch(`/planner/weddings/${encodeURIComponent(wid)}/crew-passes`),
        weddingApiFetch(`/planner/weddings/${encodeURIComponent(wid)}/replies/triage`),
      ]);

      setOverview(ov);
      setPresets({ themes: pr.themes || [], tonePacks: pr.tonePacks || [] });
      setHouseholds(hh.households || []);
      setRooms(rm.rooms || []);
      setBatches(pk.batches || []);
      setGroups(gp.groups || []);
      setCrewPasses(cp.passes || []);
      setTriage(tr);

      if (ov?.wedding) {
        setIdRetDays(ov.wedding.idRetentionDays || 10);
        setGalleryRetDays(ov.wedding.galleryRetentionDays || 45);
      }
      if (!selectedCeremonyId && ov?.ceremonies?.length > 0) {
        setSelectedCeremonyId(String(ov.ceremonies[0]._id));
      }
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Planner Command Center.');
    } finally {
      setLoading(false);
    }
  }, [slug, selectedCeremonyId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Live SSE stream for instant updates from Hosts, Guests & Ground Crew
  useEffect(() => {
    if (!weddingId || typeof EventSource === 'undefined') return;
    const sseBase = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
    const es = new EventSource(
      `${sseBase}/api/wedding/planner/weddings/${encodeURIComponent(weddingId)}/events/stream`,
      { withCredentials: true }
    );
    const refresh = () => {
      loadWorkspace();
    };
    es.addEventListener('host.design_requested', refresh);
    es.addEventListener('host.esign_approved', refresh);
    es.addEventListener('family_member_joined', refresh);
    es.addEventListener('ceremony.status_changed', refresh);
    es.addEventListener('room.published', refresh);
    return () => es.close();
  }, [weddingId, loadWorkspace]);

  const runLiveOverride = async (
    action: 'auto' | 'pin' | 'delay' | 'live_now' | 'mark_ended' | 'rain_swap' | 'contingency' | 'restore_primary',
    delayMinutes?: number
  ) => {
    if (!weddingId) return;
    setOverrideBusy(true);
    setBarNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/ceremonies/override`,
        {
          method: 'POST',
          body: JSON.stringify({
            ceremonyId: action === 'auto' ? undefined : selectedCeremonyId || undefined,
            action,
            delayMinutes,
            cascade: action === 'delay' ? cascadeDelay : false,
            notifyAttendingGuests: notifyWhatsApp,
            includePendingForVenueAlert:
              action === 'contingency' || action === 'rain_swap' || action === 'restore_primary'
                ? includePendingVenue
                : false,
          }),
        }
      );
      const alertInfo =
        res?.queuedAlerts > 0 ? ` Queued WhatsApp alert for ${res.queuedAlerts} household(s).` : '';
      setBarNotice(
        action === 'delay'
          ? `Applied +${delayMinutes}m delay (${cascadeDelay ? 'Cascaded' : 'Isolated'}) — synced live.${alertInfo}`
          : action === 'rain_swap' || action === 'contingency'
          ? `Swapped to configured alternate venue — synced live.${alertInfo}`
          : `Live control updated (${action.replace('_', ' ')}).${alertInfo}`
      );
      await loadWorkspace();
    } catch (err: any) {
      setBarNotice(err?.message || 'Override failed.');
    } finally {
      setOverrideBusy(false);
    }
  };

  const handleSaveRetention = async () => {
    if (!weddingId) return;
    setSavingRetention(true);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/retention`, {
        method: 'PATCH',
        body: JSON.stringify({
          idRetentionDays: idRetDays,
          galleryRetentionDays: galleryRetDays,
        }),
      });
      setBarNotice(`Retention schedule updated (IDs: ${idRetDays}d, Gallery: ${galleryRetDays}d).`);
      await loadWorkspace();
    } catch (err: any) {
      setBarNotice(err?.message || 'Retention update failed.');
    } finally {
      setSavingRetention(false);
    }
  };

  const handlePublishInviteDraft = async () => {
    if (!weddingId) return;
    setOverrideBusy(true);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/invite-media/publish`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setBarNotice('Host draft invite card published live.');
      await loadWorkspace();
    } catch (err: any) {
      setBarNotice(err?.message || 'Failed to publish invite draft.');
    } finally {
      setOverrideBusy(false);
    }
  };

  const handlePublishMemories = async () => {
    if (!weddingId) return;
    setOverrideBusy(true);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/memories/publish`, {
        method: 'POST',
        body: JSON.stringify({ openHighlightsToAll: true, sendWhatsAppBroadcast: false }),
      });
      setBarNotice('Post-Wedding Memories Mode published live!');
      await loadWorkspace();
    } catch (err: any) {
      setBarNotice(err?.message || 'Failed to publish memories.');
    } finally {
      setOverrideBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-6">
        <div className="rounded-2xl bg-white border border-slate-200 px-6 py-4 text-sm text-slate-600 shadow-xs">
          Loading Wedding Planner Command Center...
        </div>
      </div>
    );
  }

  if (error || !overview?.wedding) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-6">
        <div className="max-w-md rounded-2xl bg-white border border-slate-200 p-6 space-y-3 text-center">
          <p className="text-sm font-semibold text-slate-900">{error || 'Wedding not found'}</p>
          <Link
            href={getPlannerBasePath(host)}
            className="inline-flex h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Agency Hub
          </Link>
        </div>
      </div>
    );
  }

  const wedding = overview.wedding;
  const ceremonies: any[] = overview.ceremonies || [];
  const catering = overview.catering || {};
  const radar = overview.readinessRadar || {};
  const plannerHubHref = getPlannerBasePath(host);
  const guestPreviewHref = buildWeddingHref(host, wedding.subdomainSlug, 'timetable');
  const hostPreviewHref = buildWeddingHref(host, wedding.subdomainSlug, 'host');

  const navItems: Array<{ key: PlannerTabKey; label: string; icon: any; badge?: number | string }> = [
    { key: 'overview', label: 'Overview & Radar', icon: LayoutDashboard },
    {
      key: 'theme',
      label: 'Theme & Design',
      icon: Palette,
      badge: radar.pendingHostDesignRequest ? '1' : undefined,
    },
    { key: 'households', label: 'Households & CSV', icon: Users, badge: households.length },
    {
      key: 'triage',
      label: 'Reply Triage',
      icon: MessageSquareWarning,
      badge: radar.unreviewedRepliesCount || undefined,
    },
    { key: 'composer', label: 'WhatsApp Composer', icon: Send },
    {
      key: 'rooms',
      label: 'Rooms & Reveal Lock',
      icon: BedDouble,
      badge: radar.draftAssignedRoomsCount ? `${radar.draftAssignedRoomsCount}🔒` : undefined,
    },
    { key: 'pickups', label: 'Pickups & Crew PWA', icon: Car, badge: batches.length },
  ];

  const SidebarContent = (
    <div className="flex flex-col h-full bg-white/95 border-r border-slate-200/85">
      <div className="p-4 border-b border-slate-200/75 space-y-2">
        <Link
          href={plannerHubHref}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Agency Hub
        </Link>
        <div>
          <p className="text-sm font-semibold text-slate-900 leading-snug">
            {wedding.coupleNames?.partner1} &amp; {wedding.coupleNames?.partner2}
          </p>
          <p className="text-[11px] text-slate-500">
            {wedding.venueCity} · {wedding.isDemo ? 'Interactive Demo Sandbox' : wedding.status}
          </p>
        </div>
      </div>

      <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setActiveTab(item.key);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100/90 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 text-left">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200/75 space-y-1.5">
        <a
          href={guestPreviewHref}
          target="_blank"
          rel="noreferrer"
          className="w-full h-8 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-between"
        >
          <span>Preview as Guest</span>
          <ExternalLink className="w-3 h-3" />
        </a>
        <a
          href={hostPreviewHref}
          target="_blank"
          rel="noreferrer"
          className="w-full h-8 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-between"
        >
          <span>Preview as Host</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900 flex">
      {/* Desktop Vertical B2B OS Navigation Rail */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">{SidebarContent}</aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/25" onClick={() => setMobileNavOpen(false)} />
          <div className="relative w-64 max-w-[82vw] h-full bg-white shadow-2xl z-10">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-3 right-3 w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4 text-slate-700" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Operations Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Crisp 52px Tharo B2B Top Header */}
        <header className="sticky top-0 z-30 h-[52px] bg-white/90 backdrop-blur-md border-b border-slate-200/85 px-3 sm:px-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden w-8 h-8 rounded-xl border border-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4 text-slate-700" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              {navItems.find((n) => n.key === activeTab)?.label}
            </h1>
            {wedding.isDemo && (
              <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-900">
                Demo Sandbox
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadWorkspace}
              className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <a
              href={guestPreviewHref}
              target="_blank"
              rel="noreferrer"
              className="h-8 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-800"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Guest View</span>
            </a>
          </div>
        </header>

        {/* Pinned Live Event Control Bar */}
        <div className="bg-white border-b border-slate-200/85 px-3 sm:px-5 py-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Radio className="w-3.5 h-3.5 text-emerald-600" />
                Live Event Control:
              </span>
              <SalonSelect
                value={selectedCeremonyId}
                onChange={(e) => setSelectedCeremonyId(e.target.value)}
                className="h-8 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-900"
              >
                {ceremonies.map((c) => (
                  <option key={String(c._id)} value={String(c._id)}>
                    {c.title} ({c.state}
                    {c.delayMinutes ? ` +${c.delayMinutes}m` : ''})
                  </option>
                ))}
              </SalonSelect>

              <button
                type="button"
                role="switch"
                aria-checked={cascadeDelay}
                onClick={() => setCascadeDelay((v) => !v)}
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 h-8 rounded-xl border cursor-pointer transition ${
                  cascadeDelay
                    ? 'bg-teal-50 border-teal-500/40 text-teal-800'
                    : 'bg-slate-100 border-slate-200 text-slate-600'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${cascadeDelay ? 'bg-teal-600' : 'bg-slate-400'}`} />
                <span>{cascadeDelay ? 'Cascade Later Events' : 'Isolate Delay'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={overrideBusy}
                onClick={() => runLiveOverride('auto')}
                className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Auto
              </button>
              <button
                type="button"
                disabled={overrideBusy}
                onClick={() => runLiveOverride('pin')}
                className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <Pin className="w-3 h-3" />
                Pin
              </button>
              {[15, 30, 45].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  disabled={overrideBusy}
                  onClick={() => runLiveOverride('delay', mins)}
                  className="h-8 px-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900 tabular-nums inline-flex items-center gap-1 cursor-pointer"
                >
                  <Clock className="w-3 h-3" />+{mins}m
                </button>
              ))}
              <button
                type="button"
                disabled={overrideBusy}
                onClick={() => runLiveOverride('contingency')}
                className="h-8 px-2.5 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <CloudRain className="w-3 h-3" />
                Switch Venue
              </button>
              <button
                type="button"
                disabled={overrideBusy}
                onClick={() => runLiveOverride('live_now')}
                className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                Live Now
              </button>
              <button
                type="button"
                disabled={overrideBusy}
                onClick={() => runLiveOverride('mark_ended')}
                className="h-8 px-2.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                Mark Ended
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={notifyWhatsApp}
                onClick={() => setNotifyWhatsApp((v) => !v)}
                className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ml-1 ${
                  notifyWhatsApp
                    ? 'bg-teal-50 border-teal-500/40 text-teal-800'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${notifyWhatsApp ? 'bg-teal-600' : 'bg-slate-400'}`} />
                <span>Instant Alert: {notifyWhatsApp ? 'On' : 'Off'}</span>
              </button>
              {notifyWhatsApp && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={includePendingVenue}
                  onClick={() => setIncludePendingVenue((v) => !v)}
                  className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    includePendingVenue
                      ? 'bg-amber-50 border-amber-500/40 text-amber-800'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <span>+Pending Venue Alert: {includePendingVenue ? 'On' : 'Off'}</span>
                </button>
              )}
            </div>
          </div>

          {barNotice && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-medium text-emerald-900 flex items-center justify-between">
              <span>{barNotice}</span>
              <button
                type="button"
                aria-label="Dismiss status notice"
                data-tahoe-tooltip="Dismiss"
                onClick={() => setBarNotice(null)}
                className="cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Workspace Canvas (12px Macro Rhythm) */}
        <main className="flex-1 p-3 sm:p-4 max-w-[1440px] w-full mx-auto space-y-3">
          {activeTab === 'overview' && (
            <div className="space-y-3">
              {/* 4-Column KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-white border border-slate-200/85 p-4 space-y-1">
                  <p className="text-xs font-medium text-slate-500">Confirmed Guests</p>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {catering.totalConfirmedPax ?? households.filter((h) => h.rsvpStatus === 'confirmed').length}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Across {households.length} households
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200/85 p-4 space-y-1">
                  <p className="text-xs font-medium text-slate-500">Rooms Locked / Total</p>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {overview.roomsSummary?.draftAssigned ?? 0} / {overview.roomsSummary?.total ?? rooms.length}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {radar.confirmedWithoutRooms || 0} confirmed families unassigned
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200/85 p-4 space-y-1">
                  <p className="text-xs font-medium text-slate-500">Unreviewed Replies</p>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {radar.unreviewedRepliesCount ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {overview.triageCounts?.audio_replies || 0} voice notes (zero download)
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200/85 p-4 space-y-1">
                  <p className="text-xs font-medium text-slate-500">Host Pre-Broadcast E-Sign</p>
                  <p className="text-lg font-bold text-slate-900 flex items-center gap-1.5 pt-1">
                    {radar.hostESignApproved ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        <span>Approved</span>
                      </>
                    ) : (
                      <span className="text-amber-700">Pending Host Sign-Off</span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Invite Media: {radar.inviteMediaStatus || 'none'}
                  </p>
                </div>
              </div>

              {/* Readiness Radar + Catering Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <section className="rounded-2xl bg-white border border-slate-200/85 p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">Readiness Radar &amp; Quick Actions</h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50">
                      <span>Confirmed families without rooms</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('rooms')}
                        className="font-semibold text-emerald-700 hover:underline tabular-nums cursor-pointer"
                      >
                        {radar.confirmedWithoutRooms || 0} → Allocate
                      </button>
                    </div>
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50">
                      <span>Confirmed families missing arrival flight/train</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('composer')}
                        className="font-semibold text-emerald-700 hover:underline tabular-nums cursor-pointer"
                      >
                        {radar.confirmedMissingTravel || 0} → Nudge
                      </button>
                    </div>
                    {radar.inviteMediaStatus === 'host_draft' && (
                      <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                        <span className="font-semibold text-amber-900">
                          Host uploaded a Draft Custom Invite Card
                        </span>
                        <button
                          type="button"
                          onClick={handlePublishInviteDraft}
                          className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          Publish Live
                        </button>
                      </div>
                    )}
                    {radar.pendingHostDesignRequest && (
                      <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                        <span className="font-semibold text-amber-900">
                          Host requested a Theme &amp; Design update
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab('theme')}
                          className="px-3 py-1 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                        >
                          Review
                        </button>
                      </div>
                    )}
                  </div>
                </section>

                {/* Split Retention & Post-Wedding Mode */}
                <section className="rounded-2xl bg-white border border-slate-200/85 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      Split Retention Vault &amp; Post-Wedding Mode
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600">
                        ID Docs &amp; Tickets Auto-Purge (Days)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={idRetDays}
                        onChange={(e) => setIdRetDays(Number(e.target.value))}
                        className="w-full h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600">
                        BTS &amp; Gallery ZIP Auto-Purge (Days)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={galleryRetDays}
                        onChange={(e) => setGalleryRetDays(Number(e.target.value))}
                        className="w-full h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs tabular-nums"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={savingRetention}
                      onClick={handleSaveRetention}
                      className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      Save Retention Policy
                    </button>
                    <button
                      type="button"
                      disabled={overrideBusy}
                      onClick={handlePublishMemories}
                      className="h-9 px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-800 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Switch to Post-Wedding Memories
                    </button>
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeTab === 'theme' && (
            <PlannerThemeDesignTab
              wedding={wedding}
              themes={presets.themes}
              tonePacks={presets.tonePacks}
              onPublished={loadWorkspace}
            />
          )}

          {activeTab === 'households' && (
            <PlannerHouseholdsTab
              wedding={wedding}
              host={host}
              households={households}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === 'triage' && (
            <PlannerCommsAndTriageTab
              mode="triage"
              wedding={wedding}
              triage={triage}
              households={households}
              groups={groups}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === 'composer' && (
            <PlannerCommsAndTriageTab
              mode="composer"
              wedding={wedding}
              triage={triage}
              households={households}
              groups={groups}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === 'rooms' && (
            <PlannerLogisticsTab
              mode="rooms"
              wedding={wedding}
              host={host}
              rooms={rooms}
              households={households}
              batches={batches}
              crewPasses={crewPasses}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === 'pickups' && (
            <PlannerLogisticsTab
              mode="pickups"
              wedding={wedding}
              host={host}
              rooms={rooms}
              households={households}
              batches={batches}
              crewPasses={crewPasses}
              onRefresh={loadWorkspace}
            />
          )}
        </main>
      </div>
    </div>
  );
}
