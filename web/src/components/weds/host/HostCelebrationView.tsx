'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BedDouble,
  Camera,
  Car,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Heart,
  HeartHandshake,
  Home,
  KeyRound,
  LogOut,
  MessageCircle,
  Palette,
  Phone,
  PlaneLanding,
  PlaneTakeoff,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl, buildWeddingHref } from '@/weds/lib/routing';
import {
  CeremonyPhaseKey,
  normalizeThemeKey,
  VENUE_SETTING_OPTIONS,
  WEDDING_THEME_CATALOG,
  WeddingVenueSetting,
} from '@/weds/lib/themeEngine';
import { useWeddingTheme } from '../WeddingThemeProvider';
import { DestinationHorizonAccent } from '../themes/DestinationHorizonAccent';
import { ThemeMobilePreviewFrame } from '../themes/ThemeMobilePreviewFrame';
import { GuestBottomSheet } from '../guest/GuestBottomSheet';

type HostTab = 'overview' | 'guests' | 'travel' | 'photos' | 'proof';
type HostGuestFilter = 'all' | 'pending' | 'confirmed' | 'bride' | 'groom';
type HostProofSubTab = 'esign_helpers' | 'theme_invite';

interface HostCelebrationViewProps {
  slug: string;
  host: string;
  isPlannerPreview?: boolean;
}

function formatVenueTimestamp(iso?: string | Date | null, timeZone = 'Asia/Kolkata'): string {
  if (!iso) return 'Timing TBD';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Timing TBD';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone,
    }).format(dt);
  } catch {
    return dt.toLocaleString('en-IN');
  }
}

export function HostCelebrationView({ slug, host, isPlannerPreview = false }: HostCelebrationViewProps) {
  const { setThemeTokens } = useWeddingTheme();
  const [activeTab, setActiveTab] = useState<HostTab>('overview');
  const [proofSubTab, setProofSubTab] = useState<HostProofSubTab>('esign_helpers');
  const [guestFilter, setGuestFilter] = useState<HostGuestFilter>('all');
  const [guestSearch, setGuestSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [weddingId, setWeddingId] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Suggest Family / Guest Bottom Sheet state
  const [suggestSheetOpen, setSuggestSheetOpen] = useState(false);
  const [suggestName, setSuggestName] = useState('');
  const [suggestPhone, setSuggestPhone] = useState('');
  const [suggestSide, setSuggestSide] = useState<'bride' | 'groom' | 'both' | 'vip'>('bride');
  const [suggestSeats, setSuggestSeats] = useState(2);
  const [suggestMembersText, setSuggestMembersText] = useState('');
  const [suggestNotes, setSuggestNotes] = useState('');
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [submittingSuggest, setSubmittingSuggest] = useState(false);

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

  // Live SSE updates across Host, Guest & Planner changes
  useEffect(() => {
    if (!weddingId || typeof EventSource === 'undefined') return;
    const sseBase = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
    const es = new EventSource(
      `${sseBase}/api/wedding/host/weddings/${encodeURIComponent(weddingId)}/events/stream`,
      { withCredentials: true }
    );
    const refresh = () => loadHostDashboard();
    es.addEventListener('family_member_joined', refresh);
    es.addEventListener('ceremony.status_changed', refresh);
    es.addEventListener('wedding.theme_published', refresh);
    es.addEventListener('rsvp.updated', refresh);
    es.addEventListener('room.published', refresh);
    es.addEventListener('room.updated', refresh);
    es.addEventListener('pickup.updated', refresh);
    es.addEventListener('host.guest_request_reviewed', refresh);
    es.addEventListener('guest.blessing_posted', refresh);
    es.addEventListener('media.moderated', refresh);
    return () => es.close();
  }, [weddingId, loadHostDashboard]);

  const handleSubmitSuggestGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weddingId) return;
    setSubmittingSuggest(true);
    setSuggestError(null);
    try {
      await weddingApiFetch(`/host/weddings/${encodeURIComponent(weddingId)}/guest-requests`, {
        method: 'POST',
        body: JSON.stringify({
          householdName: suggestName.trim(),
          primaryPhoneE164: suggestPhone.trim(),
          side: suggestSide,
          estimatedSeats: suggestSeats,
          memberNamesText: suggestMembersText.trim() || undefined,
          notes: suggestNotes.trim() || undefined,
        }),
      });
      setSuggestName('');
      setSuggestPhone('');
      setSuggestMembersText('');
      setSuggestNotes('');
      setSuggestSeats(2);
      setSuggestSheetOpen(false);
      setNotice('Sent guest suggestion to your Wedding Planner for Tier assignment & approval!');
      await loadHostDashboard();
    } catch (err: any) {
      setSuggestError(err?.message || 'Unable to send guest suggestion.');
    } finally {
      setSubmittingSuggest(false);
    }
  };

  const handleModeratePhoto = async (postId: string, moderationStatus: 'published' | 'hidden') => {
    if (!weddingId) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(weddingId)}/media/${encodeURIComponent(postId)}/moderation`,
        {
          method: 'PATCH',
          body: JSON.stringify({ moderationStatus }),
        }
      );
      setNotice(
        moderationStatus === 'published'
          ? 'Guest Cam photo approved and visible in Moments.'
          : 'Guest Cam photo hidden from the public feed.'
      );
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Could not update photo moderation.');
    } finally {
      setBusy(false);
    }
  };

  const handleModerateBlessing = async (blessingId: string, nextStatus: 'published' | 'hidden') => {
    if (!weddingId) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(weddingId)}/blessings/${encodeURIComponent(blessingId)}/moderation`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setNotice(nextStatus === 'hidden' ? 'Blessing hidden from Guests view.' : 'Blessing restored live.');
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Could not update blessing visibility.');
    } finally {
      setBusy(false);
    }
  };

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

  const householdsList: any[] = dashboard?.households || [];
  const guestRequests: any[] = dashboard?.guestRequests || [];
  const guestCamPhotos: any[] = dashboard?.guestCamPhotos || [];
  const blessings: any[] = dashboard?.blessingsFeed || [];

  const pendingRsvpCount = useMemo(
    () => householdsList.filter((h) => h.rsvpStatus === 'pending').length,
    [householdsList]
  );
  const confirmedRsvpCount = useMemo(
    () => householdsList.filter((h) => h.rsvpStatus === 'confirmed' || h.rsvpStatus === 'partial').length,
    [householdsList]
  );
  const pendingPhotosCount = useMemo(
    () => guestCamPhotos.filter((p) => p.moderationStatus === 'pending_review').length,
    [guestCamPhotos]
  );
  const pendingGuestReqCount = useMemo(
    () => guestRequests.filter((r) => r.status === 'pending_review').length,
    [guestRequests]
  );

  const filteredHouseholds = useMemo(() => {
    const q = guestSearch.trim().toLowerCase();
    return householdsList.filter((hh) => {
      if (guestFilter === 'pending' && hh.rsvpStatus !== 'pending') return false;
      if (guestFilter === 'confirmed' && hh.rsvpStatus !== 'confirmed' && hh.rsvpStatus !== 'partial') {
        return false;
      }
      if (guestFilter === 'bride' && hh.side !== 'bride') return false;
      if (guestFilter === 'groom' && hh.side !== 'groom') return false;
      if (q) {
        const hay = `${hh.salutation || ''} ${hh.householdName || ''} ${hh.side || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [householdsList, guestFilter, guestSearch]);

  const memberTravelLegs = useMemo(() => {
    const legs: Array<{
      id: string;
      householdName: string;
      memberName: string;
      direction: 'arrival' | 'departure';
      mode: string;
      carrierCode?: string;
      arrivalTime?: string;
      pickupStatus: string;
    }> = [];
    for (const hh of householdsList) {
      for (const m of hh.members || []) {
        for (const l of m.travelLegs || []) {
          legs.push({
            id: `${String(hh._id)}-${m.fullName}-${l.direction}`,
            householdName: hh.householdName,
            memberName: m.fullName,
            direction: l.direction === 'departure' ? 'departure' : 'arrival',
            mode: l.mode || 'flight',
            carrierCode: l.carrierCode,
            arrivalTime: l.arrivalTime,
            pickupStatus: l.pickupStatus || 'pending',
          });
        }
      }
    }
    return legs.sort(
      (a, b) =>
        new Date(a.arrivalTime || '2099-01-01').getTime() -
        new Date(b.arrivalTime || '2099-01-01').getTime()
    );
  }, [householdsList]);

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
            className="inline-flex min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold items-center"
          >
            Return to Invitation Cover
          </Link>
        </div>
      </div>
    );
  }

  const wedding = dashboard.wedding;
  const venueTimezone = wedding.venueTimezone || 'Asia/Kolkata';
  const catering = dashboard.catering || {};
  const ceremonies: any[] = dashboard.ceremonies || [];
  const rooms: any[] = dashboard.roomsOverview || [];
  const pickups: any[] = dashboard.pickupTracker || [];
  const familyJoins: any[] = dashboard.familyCodeJoins || [];
  const liveFeed: any[] = dashboard.liveFeed || [];
  const vvipArrivals: any[] = dashboard.vvipAndElderArrivals || [];

  const guestPreviewHref = buildWeddingHref(host, slug, 'timetable');
  const needsProof = !wedding.eSignApproval?.approved;

  const tabs: Array<{ key: HostTab; label: string; badge?: number; icon: any }> = [
    { key: 'overview', label: 'Overview', icon: Sparkles },
    { key: 'guests', label: 'Guests', badge: pendingRsvpCount > 0 ? pendingRsvpCount : undefined, icon: Users },
    { key: 'travel', label: 'Travel', icon: Car },
    { key: 'photos', label: 'Photos', badge: pendingPhotosCount > 0 ? pendingPhotosCount : undefined, icon: Camera },
    { key: 'proof', label: 'Proof', badge: needsProof ? 1 : undefined, icon: Palette },
  ];

  const hasNeedsAttention =
    needsProof ||
    pendingRsvpCount > 0 ||
    pendingPhotosCount > 0 ||
    pendingGuestReqCount > 0 ||
    wedding.hostDesignRequest?.status === 'pending';

  return (
    <div
      className="min-h-[100dvh] w-full pb-12 overflow-x-hidden"
      style={{
        backgroundImage:
          'radial-gradient(circle at 18% 0%, color-mix(in srgb, var(--wed-accent) 13%, transparent), transparent 44%), radial-gradient(circle at 86% 100%, color-mix(in srgb, var(--wed-primary) 10%, transparent), transparent 46%)',
      }}
    >
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-5 space-y-5">
        {/* Celebratory Shaadi Host Header */}
        <header className="weds-ornamental-card rounded-[28px] p-5 sm:p-7 text-center space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-[color:var(--wed-primary)]">
                <Heart className="w-3.5 h-3.5" />
                Family Host Lounge
              </span>
              <span className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-muted-ink)]">
                {wedding.isDemo ? 'Preview Mode' : 'Live Celebration'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isPlannerPreview && (
                <Link
                  href={buildWeddingHref(host, slug, 'planner-live')}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-primary)]/45 bg-[color:var(--wed-bg)] text-[color:var(--wed-primary)] text-xs sm:text-sm font-semibold"
                >
                  <Home className="w-4 h-4" />
                  <span>Planner View</span>
                </Link>
              )}
              <Link
                href={guestPreviewHref}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold"
              >
                <Eye className="w-4 h-4" />
                <span>Preview as Guest</span>
              </Link>
              {!isPlannerPreview && (
                <button
                  type="button"
                  onClick={async () => {
                    await weddingApiFetch(`/${encodeURIComponent(slug)}/session/logout`, {
                      method: 'POST',
                      body: JSON.stringify({ clearPlanner: false }),
                    }).catch(() => {});
                    window.location.href = buildWeddingHref(host, slug, '');
                  }}
                  aria-label="Sign out of Host Lounge"
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              )}
            </div>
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

          {/* 5 Concise Mobile-Safe Pills */}
          <nav aria-label="Host sections" className="pt-2 flex flex-wrap items-center justify-center gap-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`min-h-[44px] px-3.5 sm:px-4 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] shadow-sm'
                      : 'bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/35 text-[color:var(--wed-ink)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center weds-tabular ${
                        active
                          ? 'bg-[color:var(--wed-bg)] text-[color:var(--wed-primary)]'
                          : 'bg-amber-500/20 text-amber-900'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Needs Your Attention Action Strip */}
        {hasNeedsAttention && (
          <section className="rounded-[24px] bg-[color:var(--wed-badge-warn-bg)] border border-[color:var(--wed-badge-warn-ink)]/25 px-4 py-3.5 space-y-2.5 text-[color:var(--wed-badge-warn-ink)]">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Needs Your Attention</span>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {needsProof && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('proof');
                    setProofSubTab('esign_helpers');
                  }}
                  className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border border-[color:var(--wed-accent)]/40 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[color:var(--wed-primary)]" />
                  <span>Approve E-Sign Proof</span>
                </button>
              )}
              {pendingRsvpCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setGuestFilter('pending');
                    setActiveTab('guests');
                  }}
                  className="min-h-[44px] px-4 rounded-full bg-white border border-amber-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer weds-tabular"
                >
                  <Users className="w-4 h-4 text-amber-800" />
                  <span>{pendingRsvpCount} Families Pending RSVP</span>
                </button>
              )}
              {pendingPhotosCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('photos')}
                  className="min-h-[44px] px-4 rounded-full bg-white border border-amber-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer weds-tabular"
                >
                  <Camera className="w-4 h-4 text-amber-800" />
                  <span>{pendingPhotosCount} Guest Photos Awaiting Review</span>
                </button>
              )}
              {pendingGuestReqCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('guests')}
                  className="min-h-[44px] px-4 rounded-full bg-white/80 border border-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer weds-tabular"
                >
                  <span>{pendingGuestReqCount} Guest Suggestion with Planner</span>
                </button>
              )}
              {wedding.hostDesignRequest?.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('proof');
                    setProofSubTab('theme_invite');
                  }}
                  className="min-h-[44px] px-4 rounded-full bg-white/80 border border-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Theme Request Pending Planner Publish</span>
                </button>
              )}
            </div>
          </section>
        )}

        {notice && (
          <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/45 px-4 py-3 text-sm font-medium text-[color:var(--wed-ink)] text-center">
            {notice}
          </div>
        )}

        {/* TAB 1: Overview & Live Ceremony Adjustments */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="weds-ornamental-card rounded-3xl p-4 text-center space-y-1">
                <p className="text-xs uppercase tracking-wider text-[color:var(--wed-muted-ink)] font-semibold">
                  Confirmed Guests
                </p>
                <p className="weds-editorial-heading text-3xl font-bold weds-tabular text-[color:var(--wed-primary)]">
                  {catering.totalAttendingPax ?? catering.totalConfirmedPax ?? 0}
                </p>
              </div>
              {Object.entries(catering.dietaryTotals || {}).slice(0, 1).map(([dietLabel, count]) => (
                <div key={dietLabel} className="weds-ornamental-card rounded-3xl p-4 text-center space-y-1">
                  <p className="text-xs uppercase tracking-wider text-[color:var(--wed-muted-ink)] font-semibold whitespace-normal break-words">
                    {dietLabel}
                  </p>
                  <p className="weds-editorial-heading text-3xl font-bold weds-tabular text-[color:var(--wed-accent)]">
                    {Number(count || 0)}
                  </p>
                </div>
              ))}
              {Object.keys(catering.dietaryTotals || {}).length === 0 && (
                <div className="weds-ornamental-card rounded-3xl p-4 text-center space-y-1">
                  <p className="text-xs uppercase tracking-wider text-[color:var(--wed-muted-ink)] font-semibold">
                    Confirmed Families
                  </p>
                  <p className="weds-editorial-heading text-3xl font-bold weds-tabular text-[color:var(--wed-accent)]">
                    {catering.confirmedHouseholds ?? confirmedRsvpCount}
                  </p>
                </div>
              )}
              <div className="weds-ornamental-card rounded-3xl p-4 text-center space-y-1">
                <p className="text-xs uppercase tracking-wider text-[color:var(--wed-muted-ink)] font-semibold">
                  Pending Replies
                </p>
                <p className="weds-editorial-heading text-3xl font-bold weds-tabular text-amber-700">
                  {pendingRsvpCount}
                </p>
              </div>
              <div className="weds-ornamental-card rounded-3xl p-4 text-center space-y-1">
                <p className="text-xs uppercase tracking-wider text-[color:var(--wed-muted-ink)] font-semibold">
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
            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="weds-editorial-heading text-xl font-semibold">
                    Ceremonies &amp; Live Adjustments
                  </h2>
                  {dashboard?.automationSummary && (
                    <p className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                      WhatsApp Queue: {dashboard.automationSummary.queuedPrep || 0} prep ·{' '}
                      {dashboard.automationSummary.queuedNudge || 0} RSVP nudges ·{' '}
                      {dashboard.automationSummary.completedCount || 0} sent
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="min-h-[44px] inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[color:var(--wed-ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hostNotifyWhatsApp}
                      onChange={(e) => setHostNotifyWhatsApp(e.target.checked)}
                      className="w-4 h-4 accent-[color:var(--wed-primary)]"
                    />
                    <span>Notify attending guests on WhatsApp</span>
                  </label>
                  {hostNotifyWhatsApp && (
                    <label className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium text-[color:var(--wed-muted-ink)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hostIncludePendingVenue}
                        onChange={(e) => setHostIncludePendingVenue(e.target.checked)}
                        className="w-4 h-4 accent-[color:var(--wed-primary)]"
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
                      className="rounded-2xl bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/30 p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-base">{c.title}</p>
                        <span className="weds-tabular text-sm font-bold text-[color:var(--wed-primary)]">
                          {counts.attendingCount ?? counts.confirmedPax ?? 0} attending
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                        {activeVenue}
                        {c.usingBackupVenue ? ` (${c.activeNoticeReason || 'Alternate Venue'})` : ''} · Dress:{' '}
                        {c.dressCode || 'Festive Traditional'}
                        {c.delayMinutes > 0 ? ` · +${c.delayMinutes}m delayed` : ''}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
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
                          className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/40 text-xs font-semibold cursor-pointer"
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
                          className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/40 text-xs font-semibold cursor-pointer"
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
                          className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] text-xs font-semibold cursor-pointer"
                        >
                          {isAdjusting ? 'Close' : 'Edit Live'}
                        </button>
                      </div>

                      {isAdjusting && (
                        <div className="pt-3 mt-2 border-t border-[color:var(--wed-accent)]/20 space-y-2.5">
                          {(c.contingencies || []).length > 0 && (
                            <div className="flex flex-wrap gap-2">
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
                                  className="min-h-[40px] px-3 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold cursor-pointer"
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
                            placeholder="Custom reason (e.g. Shifted indoors)"
                            className="w-full min-h-[44px] rounded-xl px-3 text-base bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35"
                          />
                          <div className="grid grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={hostLiveVenue}
                              onChange={(e) => setHostLiveVenue(e.target.value)}
                              placeholder="New venue"
                              className="col-span-2 min-h-[44px] rounded-xl px-3 text-base bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35"
                            />
                            <input
                              type="number"
                              min={0}
                              value={hostLiveDelay}
                              onChange={(e) => setHostLiveDelay(Number(e.target.value || 0))}
                              placeholder="+Min"
                              className="min-h-[44px] rounded-xl px-3 text-base bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 weds-tabular"
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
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
                              className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold cursor-pointer"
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
                                className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 text-xs sm:text-sm font-semibold cursor-pointer"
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
          </div>
        )}

        {/* TAB 2: Guests, Follow-Up Nudges & Co-Pilot Suggest Family */}
        {activeTab === 'guests' && (
          <div className="space-y-4">
            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="weds-editorial-heading text-xl sm:text-2xl font-semibold">
                    Guests &amp; RSVP Follow-Up ({householdsList.length})
                  </h2>
                  <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                    Call or send a warm WhatsApp nudge with each family&apos;s personal link, or suggest a new guest to your planner.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSuggestError(null);
                    setSuggestSheetOpen(true);
                  }}
                  className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Suggest Family / Guest</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="search"
                  value={guestSearch}
                  onChange={(e) => setGuestSearch(e.target.value)}
                  placeholder="Search family name or side..."
                  className="flex-1 min-h-[44px] px-4 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-base"
                />
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { key: 'all', label: 'All' },
                      { key: 'pending', label: `Waiting Reply (${pendingRsvpCount})` },
                      { key: 'confirmed', label: `Confirmed (${confirmedRsvpCount})` },
                      { key: 'bride', label: 'Bride Side' },
                      { key: 'groom', label: 'Groom Side' },
                    ] as Array<{ key: HostGuestFilter; label: string }>
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setGuestFilter(f.key)}
                      className={`min-h-[44px] px-3.5 rounded-full text-xs sm:text-sm font-semibold border cursor-pointer weds-tabular ${
                        guestFilter === f.key
                          ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                          : 'bg-[color:var(--wed-bg)] border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredHouseholds.map((hh) => {
                  const cap = hh.invitedSeatCap ?? hh.maxMembersCap ?? 6;
                  const scopeLabel =
                    hh.inviteScope === 'individual'
                      ? 'Individual (1)'
                      : hh.inviteScope === 'couple'
                      ? 'Couple (2)'
                      : hh.inviteScope === 'named_only'
                      ? 'Named Only'
                      : 'Sahparivar';
                  const digits = String(hh.primaryPhoneE164 || '').replace(/[^0-9]/g, '');
                  const personalUrl = hh.accessToken
                    ? buildWeddingAbsoluteUrl(slug, `g/${hh.accessToken}`, host)
                    : buildWeddingAbsoluteUrl(slug, '', host);
                  const nudgeText = `Namaste ${hh.salutation || ''} ${hh.householdName}! We would love your blessings at ${
                    wedding.coupleNames?.partner1
                  } & ${wedding.coupleNames?.partner2}'s wedding in ${
                    wedding.venueCity
                  }. Tap your family invitation to confirm availability: ${personalUrl}`;

                  return (
                    <div
                      key={String(hh._id)}
                      className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-base font-semibold text-[color:var(--wed-ink)]">
                            {hh.salutation} {hh.householdName}
                          </p>
                          <p className="text-xs text-[color:var(--wed-muted-ink)] capitalize weds-tabular">
                            {hh.side} · {scopeLabel} · {(hh.members || []).length}/{cap} seats
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            hh.rsvpStatus === 'pending'
                              ? 'bg-amber-500/15 text-amber-900'
                              : hh.rsvpStatus === 'declined'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-emerald-600/15 text-emerald-800'
                          }`}
                        >
                          {hh.rsvpStatus === 'pending' ? 'Pending Reply' : hh.rsvpStatus}
                        </span>
                      </div>

                      {hh.primaryPhoneE164 && (
                        <div className="mt-auto flex flex-wrap gap-2.5">
                          <a
                            href={`tel:${hh.primaryPhoneE164}`}
                            className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-surface)] text-xs sm:text-sm font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-1.5"
                          >
                            <Phone className="w-4 h-4" />
                            <span>Call</span>
                          </a>
                          {digits && (
                            <a
                              href={`https://wa.me/${digits}?text=${encodeURIComponent(nudgeText)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="min-h-[44px] px-3.5 rounded-full bg-[#25D366] text-[#052e16] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                            >
                              <MessageCircle className="w-4 h-4" />
                              <span>WhatsApp Nudge</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Host Co-Pilot Submitted Suggestions Tracker */}
            {guestRequests.length > 0 && (
              <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3">
                <h3 className="weds-editorial-heading text-lg font-semibold">
                  Submitted for Planner Review ({guestRequests.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {guestRequests.map((reqItem) => (
                    <div
                      key={String(reqItem._id)}
                      className="rounded-2xl bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/25 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                          {reqItem.householdName}
                        </p>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            reqItem.status === 'approved'
                              ? 'bg-emerald-600/15 text-emerald-800'
                              : reqItem.status === 'declined'
                              ? 'bg-rose-600/15 text-rose-800'
                              : 'bg-amber-500/15 text-amber-900'
                          }`}
                        >
                          {reqItem.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-[color:var(--wed-muted-ink)] capitalize weds-tabular">
                        {reqItem.side} · {reqItem.estimatedSeats} seats · {reqItem.primaryPhoneE164}
                      </p>
                      {reqItem.plannerNote && (
                        <p className="text-xs text-[color:var(--wed-primary)] italic">
                          Planner note: &ldquo;{reqItem.plannerNote}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 3: Travel, Pickups & Hotel Rooms */}
        {activeTab === 'travel' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Arrival & Return Legs + Airport Pickups */}
              <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3.5">
                <h2 className="weds-editorial-heading text-xl font-semibold flex items-center gap-2">
                  <Car className="w-5 h-5 text-[color:var(--wed-primary)]" />
                  <span>Guest Arrivals, Returns &amp; Pickups</span>
                </h2>
                <p className="text-xs text-[color:var(--wed-muted-ink)]">
                  All times shown in {venueTimezone}
                </p>

                {memberTravelLegs.length > 0 && (
                  <div className="space-y-2">
                    {memberTravelLegs.map((leg) => (
                      <div
                        key={leg.id}
                        className="rounded-2xl bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/25 p-3.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-semibold inline-flex items-center gap-1.5">
                            {leg.direction === 'departure' ? (
                              <PlaneTakeoff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            ) : (
                              <PlaneLanding className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            )}
                            <span>
                              {leg.memberName} ({leg.householdName})
                            </span>
                          </p>
                          <p className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                            {leg.direction === 'departure' ? 'Return' : 'Arrival'} ·{' '}
                            {leg.carrierCode || leg.mode} ·{' '}
                            {formatVenueTimestamp(leg.arrivalTime, venueTimezone)}
                          </p>
                        </div>
                        <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[color:var(--wed-surface)] text-[color:var(--wed-primary)] capitalize shrink-0">
                          {leg.pickupStatus.replace('_', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {pickups.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[color:var(--wed-accent)]/15">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--wed-accent)]">
                      Dispatched Chauffeur Batches
                    </p>
                    {pickups.map((p) => (
                      <div
                        key={String(p._id)}
                        className="rounded-2xl bg-[color:var(--wed-bg)]/85 border border-[color:var(--wed-accent)]/25 p-3.5 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold">{p.batchLabel}</p>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[color:var(--wed-surface)] text-[color:var(--wed-primary)] capitalize">
                            {p.status}
                          </span>
                        </div>
                        <p className="text-xs text-[color:var(--wed-muted-ink)]">
                          Driver: {p.driverName || 'Assigned'} ·{' '}
                          {(p.memberStops || []).map((s: any) => s.memberName || s.householdName).join(', ')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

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
              </section>

              {/* Family Code Joins & Live Feed */}
              <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3">
                <h2 className="weds-editorial-heading text-xl font-semibold">
                  Family Code Joins &amp; Live Updates
                </h2>
                {familyJoins.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--wed-accent)]">
                      Relatives Joined via Family Code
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
                        {ev.actorName} · {formatVenueTimestamp(ev.createdAt, venueTimezone)}
                      </p>
                    </div>
                  ))}
                  {liveFeed.length === 0 && familyJoins.length === 0 && (
                    <p className="text-sm text-[color:var(--wed-muted-ink)]">
                      Live arrivals and family joins will appear here automatically.
                    </p>
                  )}
                </div>
              </section>
            </div>

            {/* Hotel Rooms Overview + Family Preference Notes (Preserved) */}
            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
              <div>
                <h2 className="weds-editorial-heading text-xl sm:text-2xl font-semibold flex items-center gap-2">
                  <BedDouble className="w-5 h-5 text-[color:var(--wed-primary)]" />
                  <span>Hotel Rooms &amp; Family Notes</span>
                </h2>
                <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                  Add gentle preference notes for your planner (e.g. elders near lift, extra crib).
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
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[color:var(--wed-surface)] text-[color:var(--wed-primary)] capitalize">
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
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={roomNotes[String(room._id)] ?? ''}
                        onChange={(e) =>
                          setRoomNotes((prev) => ({ ...prev, [String(room._id)]: e.target.value }))
                        }
                        placeholder="Add family note"
                        className="flex-1 min-h-[44px] rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 px-3 text-base"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveRoomNote(String(room._id))}
                        className="min-h-[44px] px-4 rounded-xl bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: Guest Cam Moderation & Couple Guestbook Blessings Wall */}
        {activeTab === 'photos' && (
          <div className="space-y-4">
            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
              <div>
                <h2 className="weds-editorial-heading text-xl sm:text-2xl font-semibold flex items-center gap-2">
                  <Camera className="w-5 h-5 text-[color:var(--wed-primary)]" />
                  <span>Guest Cam Photos ({guestCamPhotos.length})</span>
                </h2>
                <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                  Approve candid photos shared by relatives or hide any photo from the Moments gallery.
                </p>
              </div>
              {guestCamPhotos.length === 0 ? (
                <p className="text-sm text-[color:var(--wed-muted-ink)]">
                  No Guest Cam photos have been uploaded yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {guestCamPhotos.map((p) => {
                    const isPublished = p.moderationStatus === 'published';
                    return (
                      <article
                        key={String(p._id)}
                        className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 overflow-hidden flex flex-col"
                      >
                        <div className="aspect-[4/3] bg-[color:var(--wed-surface)] flex items-center justify-center overflow-hidden">
                          {p.signedUrl && p.mimeType?.startsWith('image/') ? (
                            <img src={p.signedUrl} alt={p.caption || p.authorName} className="w-full h-full object-cover" />
                          ) : (
                            <Camera className="w-8 h-8 text-[color:var(--wed-muted-ink)]" />
                          )}
                        </div>
                        <div className="p-3.5 space-y-2.5 flex-1 flex flex-col">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold">{p.authorName || 'Guest'}</p>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                                p.moderationStatus === 'pending_review'
                                  ? 'bg-amber-500/15 text-amber-900'
                                  : isPublished
                                  ? 'bg-emerald-600/15 text-emerald-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {String(p.moderationStatus || '').replace('_', ' ')}
                            </span>
                          </div>
                          {p.caption && <p className="text-xs text-[color:var(--wed-muted-ink)]">{p.caption}</p>}
                          <div className="mt-auto pt-1 flex gap-2">
                            {!isPublished && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleModeratePhoto(String(p._id), 'published')}
                                className="flex-1 min-h-[44px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold cursor-pointer"
                              >
                                Approve Photo
                              </button>
                            )}
                            {p.moderationStatus !== 'hidden' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleModeratePhoto(String(p._id), 'hidden')}
                                className="flex-1 min-h-[44px] rounded-full border border-[color:var(--wed-accent)]/40 text-xs font-semibold cursor-pointer"
                              >
                                Hide Photo
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Couple Guestbook & Blessings Moderation */}
            <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
              <div>
                <h2 className="weds-editorial-heading text-xl sm:text-2xl font-semibold flex items-center gap-2">
                  <HeartHandshake className="w-5 h-5 text-[color:var(--wed-primary)]" />
                  <span>Couple Guestbook &amp; Blessings ({blessings.length})</span>
                </h2>
                <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                  Warm wishes publish right away; tap Hide anytime if you prefer to keep a note private.
                </p>
              </div>
              {blessings.length === 0 ? (
                <p className="text-sm text-[color:var(--wed-muted-ink)]">
                  No blessings posted yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {blessings.map((b) => {
                    const isHidden = b.status === 'hidden';
                    const bId = b.blessingId || `decline:${b.householdId}`;
                    return (
                      <div
                        key={bId}
                        className={`rounded-2xl border p-4 space-y-2.5 ${
                          isHidden
                            ? 'bg-[color:var(--wed-surface)]/50 border-slate-300 opacity-75'
                            : 'bg-[color:var(--wed-bg)]/85 border-[color:var(--wed-accent)]/25'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[color:var(--wed-primary)]">
                              {b.authorName || b.householdName}
                            </p>
                            {b.relationshipTag && (
                              <p className="text-xs text-[color:var(--wed-muted-ink)]">{b.relationshipTag}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleModerateBlessing(bId, isHidden ? 'published' : 'hidden')}
                            className="min-h-[40px] px-3 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            <span>{isHidden ? 'Restore' : 'Hide'}</span>
                          </button>
                        </div>
                        <p className="text-sm italic text-[color:var(--wed-ink)]/90 whitespace-normal break-words">
                          &ldquo;{b.message || b.blessingNote}&rdquo;
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 5: Proof, 72h Helpers + Full 9-Theme & Custom Invite Studio (100% Preserved) */}
        {activeTab === 'proof' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setProofSubTab('esign_helpers')}
                className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border cursor-pointer inline-flex items-center gap-2 ${
                  proofSubTab === 'esign_helpers'
                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                    : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/35'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>E-Sign Proof &amp; 72h Helpers</span>
              </button>
              <button
                type="button"
                onClick={() => setProofSubTab('theme_invite')}
                className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border cursor-pointer inline-flex items-center gap-2 ${
                  proofSubTab === 'theme_invite'
                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] border-transparent'
                    : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/35'
                }`}
              >
                <Palette className="w-4 h-4" />
                <span>Theme Studio &amp; Custom Invite</span>
              </button>
            </div>

            {proofSubTab === 'esign_helpers' ? (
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
                      <span>1-Tap Approve &amp; E-Sign Wedding Proof</span>
                    </button>
                  )}
                </section>

                <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
                  <div>
                    <h2 className="weds-editorial-heading text-2xl font-semibold flex items-center gap-2">
                      <KeyRound className="w-5 h-5 text-[color:var(--wed-primary)]" />
                      <span>72-Hour Family Helper Link</span>
                    </h2>
                    <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] mt-1">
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
                      className="w-full min-h-[44px] rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-3.5 text-base"
                    />
                    <input
                      type="text"
                      maxLength={6}
                      value={helperPin}
                      onChange={(e) => setHelperPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="4-digit PIN (e.g. 2468)"
                      className="w-full min-h-[44px] rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-3.5 text-base font-mono"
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
                    <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/40 p-3.5 text-sm space-y-2">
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
                        className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedHelper ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{copiedHelper ? 'Copied Link!' : 'Copy Helper Link'}</span>
                      </button>
                    </div>
                  )}
                </section>
              </div>
            ) : (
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
                      <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] mt-1">
                        Preview every tradition theme &amp; sacred emblem on the live mobile frame, then send your favorite to your planner to publish.
                      </p>
                    </div>

                    {wedding.hostDesignRequest && (
                      <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/40 px-4 py-2.5 text-xs sm:text-sm">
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
                            className={`text-left rounded-2xl p-3 border transition cursor-pointer space-y-1.5 min-h-[44px] ${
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
                          className="w-full min-h-[44px] rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-3.5 text-base"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                          Destination Setting
                        </span>
                        <select
                          aria-label="Destination Setting"
                          value={selectedSetting}
                          onChange={(e) => setSelectedSetting(e.target.value as WeddingVenueSetting)}
                          style={{
                            colorScheme: 'var(--wed-color-scheme)' as any,
                            backgroundColor: 'var(--wed-bg)',
                            color: 'var(--wed-ink)',
                          }}
                          className="w-full min-h-[44px] rounded-2xl border border-[color:var(--wed-accent)]/35 px-3 text-base"
                        >
                          {VENUE_SETTING_OPTIONS.map((opt) => (
                            <option
                              key={opt.key}
                              value={opt.key}
                              style={{ backgroundColor: 'var(--wed-surface)', color: 'var(--wed-ink)' }}
                            >
                              {opt.label}
                            </option>
                          ))}
                        </select>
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
                        className="w-full min-h-[44px] rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 px-3.5 text-base"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[44px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>{busy ? 'Sending…' : 'Request / Approve Design'}</span>
                    </button>
                  </form>

                  {/* Custom Invite Draft Uploader */}
                  <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="weds-editorial-heading text-lg font-semibold flex items-center gap-2">
                          <Upload className="w-4 h-4 text-[color:var(--wed-primary)]" />
                          <span>Upload Family Custom Invite Card (Saved as Draft)</span>
                        </h3>
                        <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                          Upload a custom PDF/image invite designed by your studio. It saves safely as a draft until your planner publishes it.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 capitalize shrink-0">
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
                      className="block w-full text-xs file:mr-3 file:min-h-[40px] file:px-4 file:rounded-full file:border-0 file:bg-[color:var(--wed-primary)] file:text-[color:var(--wed-bg)] file:text-xs file:font-semibold"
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
                          className={`min-h-[36px] px-3 rounded-full text-xs font-semibold capitalize cursor-pointer ${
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
          </div>
        )}
      </div>

      {/* Suggest Family / Guest Sheet (Host Co-Pilot Intake) */}
      <GuestBottomSheet
        open={suggestSheetOpen}
        onClose={() => setSuggestSheetOpen(false)}
        title="Suggest a Family or Guest"
        subtitle="Sent straight to your Wedding Planner to assign an Invite Tier & Seat Cap before inviting."
        hasUnsavedChanges={Boolean(suggestName.trim() || suggestPhone.trim())}
        footer={
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setSuggestSheetOpen(false)}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="host-suggest-guest-form"
              disabled={submittingSuggest}
              className="flex-1 sm:flex-none min-h-[44px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {submittingSuggest ? 'Sending…' : 'Send to Planner'}
            </button>
          </div>
        }
      >
        <form id="host-suggest-guest-form" onSubmit={handleSubmitSuggestGuest} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              Family or Guest Name
            </span>
            <input
              type="text"
              required
              value={suggestName}
              onChange={(e) => setSuggestName(e.target.value)}
              placeholder="e.g. Rajeshwar Kaka & Family"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              Primary WhatsApp Number
            </span>
            <input
              type="tel"
              required
              value={suggestPhone}
              onChange={(e) => setSuggestPhone(e.target.value)}
              placeholder="e.g. +919820012345"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base weds-tabular"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">Side</span>
              <select
                aria-label="Family Side"
                value={suggestSide}
                onChange={(e) => setSuggestSide(e.target.value as any)}
                style={{
                  colorScheme: 'var(--wed-color-scheme)' as any,
                  backgroundColor: 'var(--wed-surface)',
                  color: 'var(--wed-ink)',
                }}
                className="w-full min-h-[46px] px-3 rounded-xl border border-[color:var(--wed-accent)]/35 text-base"
              >
                <option value="bride" style={{ backgroundColor: 'var(--wed-surface)', color: 'var(--wed-ink)' }}>
                  Bride Side
                </option>
                <option value="groom" style={{ backgroundColor: 'var(--wed-surface)', color: 'var(--wed-ink)' }}>
                  Groom Side
                </option>
                <option value="both" style={{ backgroundColor: 'var(--wed-surface)', color: 'var(--wed-ink)' }}>
                  Both Families
                </option>
                <option value="vip" style={{ backgroundColor: 'var(--wed-surface)', color: 'var(--wed-ink)' }}>
                  VVIP / Elder
                </option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                Estimated Seats
              </span>
              <input
                type="number"
                min={1}
                max={30}
                value={suggestSeats}
                onChange={(e) => setSuggestSeats(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base weds-tabular"
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              Member Names (Optional, comma or new line)
            </span>
            <textarea
              rows={2}
              value={suggestMembersText}
              onChange={(e) => setSuggestMembersText(e.target.value)}
              placeholder="e.g. Rajeshwar Ji, Sunita Mausi"
              className="w-full p-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              Note for Planner (Optional)
            </span>
            <input
              type="text"
              value={suggestNotes}
              onChange={(e) => setSuggestNotes(e.target.value)}
              placeholder="e.g. Full wedding invite, needs wheelchair ground floor"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-base"
            />
          </label>
          {suggestError && <p className="text-sm text-red-700 font-medium">{suggestError}</p>}
        </form>
      </GuestBottomSheet>
    </div>
  );
}
