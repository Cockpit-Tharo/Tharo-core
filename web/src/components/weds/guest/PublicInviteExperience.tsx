'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarCheck2, Check, CheckCircle2, Copy, ExternalLink, HeartHandshake, Lock, QrCode, RotateCcw, ShieldCheck, Sparkles, Utensils } from 'lucide-react';
import { ThemeCoverLoader } from '../themes/ThemeCoverLoader';
import { resolveRegistryKey } from '../themes/registry';
import { RoyalAanganStoryExperience } from './RoyalAanganStoryExperience';
import { RoyalHaveliStoryExperience } from './royal-haveli/RoyalHaveliStoryExperience';
import {
  PublicInviteCoverWithPhase6,
  ResolvedInviteHeroPayload,
  ResolvedRsvpFieldPolicyPayload,
} from './guestHeroTypes';
import {
  resolveFrontendRsvpFieldPolicy,
  type FrontendGuestRsvpSectionKey,
} from '@/weds/lib/rsvpFieldPolicy';
import { GuestVideoHero } from './GuestVideoHero';
import { GuestImageDeckHero } from './GuestImageDeckHero';
import { useHeroMediaRefresh } from './useHeroMediaRefresh';
import {
  buildWeddingThemeCssVars,
  LEGACY_BUILTIN_THEME_KEYS,
  resolveThemeTokens,
} from '@/weds/lib/themeEngine';
import { mergeDesignerTokens } from '../themes/sharedPrimitives';
import { LocalePillSwitcher } from '../LocalePillSwitcher';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { EnterCelebrationLoginCard } from './EnterCelebrationLoginCard';
import { WeddingEnvelopeSeal } from './WeddingEnvelopeSeal';
import { weddingApiFetch, WeddingApiError } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl, buildWeddingHref, copyTextSafe } from '@/weds/lib/routing';
import { WeddingQrCode } from '@/weds/lib/qrSvg';
import { GuestBottomSheet } from './GuestBottomSheet';
import { GuestCoupleStorySheet } from './GuestCoupleStorySheet';

interface PersonalizedTokenInfo {
  accessToken: string;
  householdName: string;
  salutation: string;
  rsvpStatus: string;
  inviteScope?: 'individual' | 'couple' | 'sahparivar' | 'named_only';
  customGreetingSuffix?: string;
  invitedSeatCap?: number;
  momentsViewerCode?: string | null;
  isVerifiedSession: boolean;
  accessMode?: 'public' | 'pending_open' | 'verified_session' | 'post_rsvp_auto_general';
  pendingRsvpAllowed?: boolean;
  isPostRsvpAutoGeneral?: boolean;
  recipientMember?: { memberId: string; fullName: string; salutation?: string } | null;
  pendingMembers?: Array<{
    memberId: string;
    fullName: string;
    salutation?: string;
    ageGroup?: 'adult' | 'child' | 'elder';
    isPrimary?: boolean;
    invitedCeremonyIds?: string[];
  }>;
  hasPrivateCeremoniesCount?: number;
  memberIdParam?: string | null;
  rsvpSubmittedByName?: string;
  householdVersion?: number;
}

interface PublicInviteExperienceProps {
  cover: PublicInviteCoverWithPhase6;
  host: string;
  tokenHero?: ResolvedInviteHeroPayload | null;
  rsvpFieldPolicy?: ResolvedRsvpFieldPolicyPayload | null;
  lifecycleStatus?: 'active' | 'completed';
  officialAlbumUrl?: string | null;
  officialAlbumLabel?: string | null;
  personalized?: PersonalizedTokenInfo | null;
  isPostRsvpAutoGeneral?: boolean;
  authenticatedDefaultSubpath?: string | null;
  isPlannerPreview?: boolean;
  initialReplaySeal?: boolean;
  themeOverride?: string | null;
}

function renderTemplate(str: string, vars: Record<string, string>) {
  return String(str || '')
    .replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function PublicInviteExperience({
  cover,
  host,
  tokenHero = null,
  rsvpFieldPolicy = null,
  lifecycleStatus,
  officialAlbumUrl = null,
  officialAlbumLabel = null,
  personalized,
  isPostRsvpAutoGeneral = false,
  authenticatedDefaultSubpath,
  isPlannerPreview = false,
  initialReplaySeal = false,
  themeOverride = null,
}: PublicInviteExperienceProps) {
  const { activeLocale, t } = useWeddingLocale();
  const [showDeclineBox, setShowDeclineBox] = useState(false);
  const [showAvailabilitySheet, setShowAvailabilitySheet] = useState(false);
  const [showOneShotRsvpSheet, setShowOneShotRsvpSheet] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedInviteUrl, setCopiedInviteUrl] = useState(false);
  const [envelopeOpened, setEnvelopeOpened] = useState(() =>
    initialReplaySeal ? false : Boolean(authenticatedDefaultSubpath || personalized?.isVerifiedSession)
  );
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [blessingNote, setBlessingNote] = useState('');
  const [oneShotNotes, setOneShotNotes] = useState<{
    meals: string;
    drinks: string;
    rooms: string;
    travel: string;
    general: string;
  }>({ meals: '', drinks: '', rooms: '', travel: '', general: '' });
  const [declineSaved, setDeclineSaved] = useState(personalized?.rsvpStatus === 'declined');
  const [oneShotRsvpSaved, setOneShotRsvpSaved] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [declineError, setDeclineError] = useState<string | null>(null);
  const [loginPrefillCode, setLoginPrefillCode] = useState<string>('');
  const [showStorySheet, setShowStorySheet] = useState(false);

  // 1-Shot Pending Tokenized RSVP Draft State (honors rsvpFieldPolicy)
  const resolvedPolicy = useMemo(
    () => resolveFrontendRsvpFieldPolicy({ rsvpConfig: {} }, null, rsvpFieldPolicy),
    [rsvpFieldPolicy]
  );
  const pendingMemberList = useMemo(
    () => (Array.isArray(personalized?.pendingMembers) ? personalized!.pendingMembers : []),
    [personalized]
  );
  const [memberResponses, setMemberResponses] = useState<
    Record<string, { status: 'attending' | 'pending' | 'declined'; mealKey: string; beverageChoice?: string }>
  >({});
  const [oneShotSong, setOneShotSong] = useState('');
  const [oneShotBeverage, setOneShotBeverage] = useState('');
  const [oneShotWheelchair, setOneShotWheelchair] = useState(false);
  const [oneShotCrib, setOneShotCrib] = useState(false);
  const [oneShotStayNeeded, setOneShotStayNeeded] = useState<'yes' | 'own_stay' | 'not_needed'>('yes');
  const [oneShotAnswers, setOneShotAnswers] = useState<Record<string, string | boolean | string[]>>({});
  const [submittingOneShot, setSubmittingOneShot] = useState(false);
  const [oneShotError, setOneShotError] = useState<string | null>(null);

  const attendedPendingCeremonyIds = useMemo(() => {
    const set = new Set<string>();
    for (const m of pendingMemberList) {
      const resp = memberResponses[String(m.memberId)];
      if ((resp?.status || 'attending') === 'attending') {
        for (const cid of Array.isArray(m.invitedCeremonyIds) ? m.invitedCeremonyIds : []) {
          set.add(String(cid));
        }
      }
    }
    return set;
  }, [pendingMemberList, memberResponses]);

  const visibleOneShotQuestions = useMemo(() => {
    const hasScopedCeremonies = pendingMemberList.some(
      (m) => Array.isArray(m.invitedCeremonyIds) && m.invitedCeremonyIds.length > 0
    );
    return resolvedPolicy.questions.filter((q) => {
      if (!Array.isArray(q.ceremonyIds) || q.ceremonyIds.length === 0) return true;
      if (!hasScopedCeremonies) return true;
      return q.ceremonyIds.some((cid) => attendedPendingCeremonyIds.has(String(cid)));
    });
  }, [resolvedPolicy.questions, pendingMemberList, attendedPendingCeremonyIds]);

  useEffect(() => {
    const defaultMeal = resolvedPolicy.dietaryOptions[0]?.label || '';
    const init: Record<string, { status: 'attending' | 'pending' | 'declined'; mealKey: string; beverageChoice?: string }> = {};
    for (const m of pendingMemberList) {
      init[String(m.memberId)] = { status: 'attending', mealKey: defaultMeal, beverageChoice: '' };
    }
    setMemberResponses(init);
  }, [pendingMemberList, resolvedPolicy.dietaryOptions]);

  const { hero, mediaFailed, handleMediaLoadError } = useHeroMediaRefresh({
    slug: cover.slug,
    accessToken: personalized?.accessToken || null,
    initialHero: tokenHero || cover.hero || null,
  });

  const effectiveLifecycleStatus = lifecycleStatus || cover.lifecycleStatus || 'active';
  const isCompletedWedding = effectiveLifecycleStatus === 'completed';
  const rawAlbumUrl = String(officialAlbumUrl || cover.officialAlbumUrl || '').trim();
  const safeAlbumUrl = /^https:\/\//i.test(rawAlbumUrl) ? rawAlbumUrl : '';
  const safeAlbumLabel =
    String(officialAlbumLabel || cover.officialAlbumLabel || '').trim() ||
    t('cta_open_official_album');

  const personalizedScopeLabel = useMemo(() => {
    if (!personalized) return '';
    const base = `${personalized.salutation ? `${personalized.salutation} ` : ''}${personalized.householdName}`.trim();
    if (personalized.customGreetingSuffix?.trim()) {
      return `${base} — ${personalized.customGreetingSuffix.trim()}`;
    }
    switch (personalized.inviteScope) {
      case 'sahparivar':
        return `${base} — ${t('label_sahparivar_open')}`;
      case 'couple':
        return `${base} (Couple · 2 seats)`;
      case 'individual':
        return `${base} (Personal Invite)`;
      case 'named_only':
        return `${base} (${personalized.invitedSeatCap || 1} invited seat${(personalized.invitedSeatCap || 1) === 1 ? '' : 's'})`;
      default:
        return base;
    }
  }, [personalized, t]);

  useEffect(() => {
    if (initialReplaySeal) {
      setEnvelopeOpened(false);
      return;
    }
    if (authenticatedDefaultSubpath || personalized?.isVerifiedSession) {
      setEnvelopeOpened(true);
      return;
    }
    try {
      const k = `tharo_wed_seal_opened_${cover.slug}`;
      if (window.sessionStorage.getItem(k) === '1') {
        setEnvelopeOpened(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [cover.slug, authenticatedDefaultSubpath, personalized?.isVerifiedSession, initialReplaySeal]);

  const handleOpenEnvelope = () => {
    setEnvelopeOpened(true);
    try {
      window.sessionStorage.setItem(`tharo_wed_seal_opened_${cover.slug}`, '1');
    } catch {
      // Ignore storage access errors
    }
  };

  useEffect(() => {
    if (!showAvailabilitySheet && !showShareModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowAvailabilitySheet(false);
        setShowShareModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAvailabilitySheet, showShareModal]);

  const localeOverride = cover.toneCopy?.locales?.[activeLocale] || {};
  const vars = {
    salutation: personalized?.salutation || 'Dear',
    householdName: personalized?.householdName || 'Family & Friends',
  };

  const resolvedBlessing = renderTemplate(
    localeOverride.blessingHeader ?? cover.toneCopy?.default?.blessingHeader ?? '',
    vars
  );
  const resolvedGreeting = renderTemplate(
    localeOverride.greeting ?? cover.toneCopy?.default?.greeting ?? 'Namaste!',
    vars
  );
  const resolvedWelcome = renderTemplate(
    localeOverride.welcomeLine ?? cover.toneCopy?.default?.welcomeLine ?? '',
    vars
  );

  const dateRangeLabel = useMemo(() => {
    const start = new Date(cover.startDate);
    const end = new Date(cover.endDate);
    const timeZone = cover.venueTimezone || 'Asia/Kolkata';
    const fmt = (d: Date) =>
      d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone });
    return `${fmt(start)} – ${fmt(end)}`;
  }, [cover.startDate, cover.endDate, cover.venueTimezone]);

  const daysToGo = useMemo(() => {
    const diff = Math.ceil((new Date(cover.startDate).getTime() - Date.now()) / (24 * 3600 * 1000));
    return Number.isFinite(diff) ? diff : null;
  }, [cover.startDate]);

  const handleZeroOtpDecline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personalized?.accessToken) return;
    setDeclining(true);
    setDeclineError(null);
    try {
      await weddingApiFetch(
        `/guest/portal/${encodeURIComponent(cover.slug)}/g/${encodeURIComponent(personalized.accessToken)}/decline`,
        {
          method: 'POST',
          body: JSON.stringify({
            confirmedIdentity: true,
            blessingNote: blessingNote.trim() || undefined,
          }),
        }
      );
      setDeclineSaved(true);
      setShowDeclineBox(false);
    } catch (err: any) {
      if (err instanceof WeddingApiError && (err.status === 409 || err.code === 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED')) {
        setDeclineError(t('msg_rsvp_already_recorded'));
      } else {
        setDeclineError(err?.message || 'Unable to save decline right now.');
      }
    } finally {
      setDeclining(false);
    }
  };

  const handleOneShotTokenRsvpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personalized?.accessToken || submittingOneShot) return;
    setSubmittingOneShot(true);
    setOneShotError(null);
    try {
      const updates = pendingMemberList.map((m) => {
        const resp = memberResponses[String(m.memberId)] || {
          status: 'attending',
          mealKey: resolvedPolicy.dietaryOptions[0]?.label || '',
          beverageChoice: '',
        };
        const cerIds = Array.isArray(m.invitedCeremonyIds) ? m.invitedCeremonyIds : [];
        const chosenDrink = resp.beverageChoice || oneShotBeverage || '';
        return {
          memberId: String(m.memberId),
          attendingCeremonyIds: resp.status === 'attending' ? cerIds : [],
          maybeCeremonyIds: [],
          dietaryTags: resp.status !== 'declined' && resp.mealKey ? [resp.mealKey] : [],
          ...(resp.status !== 'declined' && resolvedPolicy.beverageConfig.enabled && chosenDrink
            ? { beverageChoice: chosenDrink }
            : {}),
        };
      });
      const anyAttending = updates.some((u) => u.attendingCeremonyIds.length > 0);
      const anyPending = Object.values(memberResponses).some((r) => r.status === 'pending');
      const mode: 'attending' | 'declined' = anyAttending || anyPending ? 'attending' : 'declined';

      const visibleAnswerEntries = Object.entries(oneShotAnswers).filter(([k, v]) => {
        if (!visibleOneShotQuestions.some((q) => q.key === k)) return false;
        if (typeof v === 'boolean') return true;
        if (Array.isArray(v)) return v.length > 0;
        return String(v || '').trim().length > 0;
      });
      const filteredAnswers = Object.fromEntries(visibleAnswerEntries);

      const noteKeys = ['meals', 'drinks', 'rooms', 'travel', 'general'] as const;
      if (mode !== 'declined') {
        for (const nk of noteKeys) {
          const cfg = resolvedPolicy.sectionNotes?.[nk];
          if (cfg?.enabled && cfg.required && !oneShotNotes[nk].trim()) {
            setOneShotError(`Please complete required note: ${cfg.label}`);
            setSubmittingOneShot(false);
            return;
          }
        }
      }
      const cleanedSectionNotes: Record<string, string> = {};
      for (const nk of noteKeys) {
        if (resolvedPolicy.sectionNotes?.[nk]?.enabled && oneShotNotes[nk].trim()) {
          cleanedSectionNotes[nk] = oneShotNotes[nk].trim();
        }
      }

      await weddingApiFetch(
        `/guest/portal/${encodeURIComponent(cover.slug)}/g/${encodeURIComponent(personalized.accessToken)}/rsvp`,
        {
          method: 'POST',
          body: JSON.stringify({
            confirmedIdentity: true,
            mode,
            expectedVersion: personalized.householdVersion,
            submittedByMemberId: personalized.recipientMember?.memberId || undefined,
            memberUpdates: updates,
            ...(resolvedPolicy.songRequestEnabled && oneShotSong.trim()
              ? { songRequest: oneShotSong.trim() }
              : {}),
            ...(resolvedPolicy.wheelchairToggleEnabled && oneShotWheelchair
              ? { wheelchairNeeded: true }
              : {}),
            ...(resolvedPolicy.cribToggleEnabled && oneShotCrib
              ? { cribNeeded: true }
              : {}),
            ...(resolvedPolicy.showStayNeeded
              ? { stayNeeded: oneShotStayNeeded }
              : {}),
            ...(cleanedSectionNotes.meals
              ? { importantNotes: cleanedSectionNotes.meals }
              : {}),
            ...(Object.keys(cleanedSectionNotes).length > 0
              ? { sectionNotes: cleanedSectionNotes }
              : {}),
            ...(resolvedPolicy.beverageConfig.enabled && oneShotBeverage
              ? { beverageSelections: { household: oneShotBeverage } }
              : {}),
            ...(Object.keys(filteredAnswers).length > 0
              ? { customQuestionAnswers: filteredAnswers }
              : {}),
          }),
        }
      );
      setOneShotRsvpSaved(true);
      setShowOneShotRsvpSheet(false);
    } catch (err: any) {
      if (err instanceof WeddingApiError && (err.status === 409 || err.code === 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED')) {
        setOneShotError(t('msg_rsvp_already_recorded'));
      } else {
        setOneShotError(err?.message || 'Unable to save RSVP right now.');
      }
    } finally {
      setSubmittingOneShot(false);
    }
  };

  const isSignedIn = Boolean(authenticatedDefaultSubpath || personalized?.isVerifiedSession);
  const publicInviteUrl = buildWeddingAbsoluteUrl(cover.slug, '', host);

  const envelopeThemeVars = useMemo(() => {
    const base = resolveThemeTokens(cover.baseThemeTokens, cover.themePresetKey);
    const merged = mergeDesignerTokens(base, cover.customPaletteOverrides);
    return buildWeddingThemeCssVars(merged);
  }, [cover.baseThemeTokens, cover.themePresetKey, cover.customPaletteOverrides]);

  const topBarSlot = (
    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
      <div className="flex items-center gap-2">
        {cover.isDemoPlannerPreview && (
          <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]">
            {t('label_demo_preview')}
          </span>
        )}
        {authenticatedDefaultSubpath && (
          <Link
            href={buildWeddingHref(host, cover.slug, authenticatedDefaultSubpath)}
            className="min-h-[44px] px-3.5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <span>{t('cta_return_to_pass')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
        <button
          type="button"
          onClick={() => setEnvelopeOpened(false)}
          aria-label="Replay envelope wax seal"
          className="min-h-[44px] px-3 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t('cta_seal')}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setShowAvailabilitySheet(false);
            setShowShareModal(true);
          }}
          aria-label="Share invitation link and QR pass"
          className="min-h-[44px] px-3 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <QrCode className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t('cta_share_qr')}</span>
        </button>
      </div>
      <div className="flex items-center gap-2">
        <LocalePillSwitcher />
      </div>
    </div>
  );

  const celebrationSummaryCard = (
    <div className="space-y-3 pt-4 mt-4 border-t border-[color:var(--wed-accent)]/20 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-primary)] inline-flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[color:var(--wed-accent)] shrink-0" />
          {t('label_whats_inside_pass')}
        </span>
        <span className="text-xs font-medium text-[color:var(--wed-muted-ink)] inline-flex items-center gap-1">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          {t('label_zero_app_access')}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div
          className="rounded-2xl px-3.5 py-3 border bg-[color:var(--wed-bg)]/80"
          style={{ borderColor: 'color-mix(in srgb, var(--wed-accent) 28%, transparent)' }}
        >
          <p className="text-xs font-semibold text-[color:var(--wed-primary)]">{t('label_celebrations')}</p>
          <p className="text-sm font-semibold text-[color:var(--wed-ink)] mt-0.5 leading-snug tabular-nums">
            {cover.publicCeremonyCount && cover.publicCeremonyCount > 0
              ? `${cover.publicCeremonyCount} Functions in ${cover.venueCity}`
              : `Ceremony Schedule in ${cover.venueCity}`}
          </p>
          <p className="text-xs text-[color:var(--wed-muted-ink)] mt-1 leading-snug">{dateRangeLabel}</p>
        </div>

        <div
          className="rounded-2xl px-3.5 py-3 border bg-[color:var(--wed-bg)]/80"
          style={{ borderColor: 'color-mix(in srgb, var(--wed-accent) 28%, transparent)' }}
        >
          <p className="text-xs font-semibold text-[color:var(--wed-primary)]">{t('label_rsvp_and_dining')}</p>
          <p className="text-sm font-semibold text-[color:var(--wed-ink)] mt-0.5 leading-snug">
            {t('label_family_member_selection')}
          </p>
          <p className="text-xs text-[color:var(--wed-muted-ink)] mt-1 leading-snug">
            {t('msg_pick_events_dietary')}
          </p>
        </div>

        <div
          className="rounded-2xl px-3.5 py-3 border bg-[color:var(--wed-bg)]/80"
          style={{ borderColor: 'color-mix(in srgb, var(--wed-accent) 28%, transparent)' }}
        >
          <p className="text-xs font-semibold text-[color:var(--wed-primary)]">{t('label_stay_transfers')}</p>
          <p className="text-sm font-semibold text-[color:var(--wed-ink)] mt-0.5 leading-snug">
            {t('label_room_chauffeur_pass')}
          </p>
          <p className="text-xs text-[color:var(--wed-muted-ink)] mt-1 leading-snug">
            {cover.hasWeddingGuide
              ? 'Includes Wedding Guide, airport tips & dress notes'
              : 'Suite details, check-in ID & pickup schedule'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[color:var(--wed-muted-ink)] pt-0.5">
        <span className="inline-flex items-center gap-1.5">
          <Utensils className="w-3.5 h-3.5 text-[color:var(--wed-accent)] shrink-0" />
          {t('msg_private_unlock_otp')}
        </span>
        <button
          type="button"
          onClick={() => {
            setShowAvailabilitySheet(false);
            setShowShareModal(true);
          }}
          className="min-h-[44px] px-2 font-semibold text-[color:var(--wed-primary)] underline cursor-pointer inline-flex items-center"
        >
          {t('cta_open_qr_pass')}
        </button>
      </div>
    </div>
  );

  const isPendingTokenFlow = Boolean(
    !isSignedIn &&
      !isPostRsvpAutoGeneral &&
      personalized &&
      (personalized.pendingRsvpAllowed || personalized.accessMode === 'pending_open')
  );

  const personalizedSlot = isCompletedWedding ? (
    <div className="space-y-3 pt-4 border-t border-[color:var(--wed-accent)]/25 text-center">
      <p className="text-xs uppercase tracking-[0.18em] font-semibold text-[color:var(--wed-accent)]">
        {t('title_celebration_completed')}
      </p>
      <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] max-w-md mx-auto">
        {t('subtitle_celebration_completed')}
      </p>
      {safeAlbumUrl && (
        <a
          href={safeAlbumUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[48px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] font-semibold text-sm sm:text-base items-center justify-center gap-2"
        >
          <ExternalLink className="w-4 h-4 shrink-0" />
          <span>{safeAlbumLabel}</span>
        </a>
      )}
    </div>
  ) : !isSignedIn && isPostRsvpAutoGeneral ? (
    <div className="space-y-3 pt-4 border-t border-[color:var(--wed-accent)]/25 text-center">
      <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 p-4 space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-primary)]">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>{t('title_private_pass_locked')}</span>
        </div>
        <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] leading-relaxed max-w-md mx-auto">
          {t('subtitle_private_pass_locked')}
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          setShowShareModal(false);
          setShowAvailabilitySheet(true);
        }}
        className="w-full sm:w-auto min-h-[48px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>{t('cta_verify_otp_instead')}</span>
      </button>
    </div>
  ) : personalized ? (
    <div className="space-y-3 pt-4 border-t border-[color:var(--wed-accent)]/25">
      <p className="text-xs uppercase tracking-[0.18em] font-semibold text-[color:var(--wed-accent)]">
        {t('label_personal_invite_for')} {personalizedScopeLabel}
      </p>

      {declineSaved || oneShotRsvpSaved ? (
        <div className="space-y-2.5">
          <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 p-4 text-sm text-[color:var(--wed-ink)] flex items-center justify-center gap-2">
            <HeartHandshake className="w-5 h-5 text-[color:var(--wed-primary)] shrink-0" />
            <span>
              {oneShotRsvpSaved
                ? 'Thank you! Your family response has been recorded. Verify via phone OTP anytime to view rooms, schedule & updates.'
                : t('msg_decline_thanks')}
            </span>
          </div>
          {declineSaved && resolvedPolicy.livestreamUrl && (
            <a
              href={resolvedPolicy.livestreamUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold text-[color:var(--wed-primary)] inline-flex items-center justify-center gap-2"
            >
              <span>Join Livestream</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          )}
          {oneShotRsvpSaved && resolvedPolicy.giftPolicy !== 'none' && (
            <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3 text-xs text-[color:var(--wed-ink)] space-y-1">
              <p className="font-semibold">
                {resolvedPolicy.giftPolicy === 'blessings_only'
                  ? 'Your blessings are the greatest gift'
                  : resolvedPolicy.giftPolicy === 'no_boxed_gifts'
                  ? 'No boxed gifts, please'
                  : resolvedPolicy.giftPolicyNote || 'Gift Policy'}
              </p>
              {resolvedPolicy.giftPolicy === 'registry' && resolvedPolicy.giftRegistryUrl && (
                <a
                  href={resolvedPolicy.giftRegistryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-semibold text-[color:var(--wed-primary)] underline"
                >
                  Open Gift Registry
                </a>
              )}
            </div>
          )}
          {oneShotRsvpSaved && (
            <button
              type="button"
              onClick={() => {
                setShowShareModal(false);
                setShowAvailabilitySheet(true);
              }}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-bg)] text-sm font-semibold text-[color:var(--wed-primary)] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{t('cta_verify_otp_instead')}</span>
            </button>
          )}
        </div>
      ) : isPendingTokenFlow && !identityConfirmed ? (
        <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 p-4 space-y-3 text-left">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-primary)]">
              {t('title_identity_check')}
            </p>
            <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
              {personalized.householdName}
            </p>
            <p className="text-xs text-[color:var(--wed-muted-ink)] leading-snug">
              {t('subtitle_identity_check')}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => setIdentityConfirmed(true)}
              className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{t('cta_confirm_identity')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowShareModal(false);
                setShowAvailabilitySheet(true);
              }}
              className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-surface)] text-xs font-semibold text-[color:var(--wed-ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0 text-[color:var(--wed-primary)]" />
              <span>{t('cta_wrong_invite_otp')}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          {isSignedIn ? (
            <Link
              href={buildWeddingHref(host, cover.slug, authenticatedDefaultSubpath || 'home')}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] font-semibold text-base inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t('cta_enter_portal')}</span>
            </Link>
          ) : isPendingTokenFlow && pendingMemberList.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setShowShareModal(false);
                setShowOneShotRsvpSheet(true);
              }}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t('cta_confirm_availability')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowShareModal(false);
                setShowAvailabilitySheet(true);
              }}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t('cta_confirm_availability')}</span>
            </button>
          )}

          {(personalized.rsvpStatus === 'pending' || isSignedIn) && (
            <button
              type="button"
              onClick={() => setShowDeclineBox((v) => !v)}
              className="w-full sm:w-auto min-h-[48px] px-5 rounded-full border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)]/80 text-sm font-semibold text-[color:var(--wed-ink)] cursor-pointer"
            >
              {t('cta_no_unable')}
            </button>
          )}
        </div>
      )}

      {showDeclineBox && !declineSaved && (
        <form
          onSubmit={handleZeroOtpDecline}
          className="mt-3 text-left rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 p-4 space-y-3"
        >
          {resolvedPolicy.collectDeclineBlessings && (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                {t('label_blessing_note')}
              </span>
              <textarea
                rows={2}
                value={blessingNote}
                onChange={(e) => setBlessingNote(e.target.value)}
                placeholder={t('ph_blessing_wishes')}
                className="w-full rounded-xl p-3 text-base bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)] focus:outline-none"
              />
            </label>
          )}
          {declineError && (
            <p className="text-xs rounded-xl px-3 py-2 bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)] font-medium">
              {declineError}
            </p>
          )}
          <button
            type="submit"
            disabled={declining}
            className="w-full min-h-[44px] rounded-full bg-[color:var(--wed-ink)] text-[color:var(--wed-bg)] text-sm font-semibold cursor-pointer"
          >
            {declining ? t('label_saving') : t('cta_confirm_decline')}
          </button>
        </form>
      )}

      {celebrationSummaryCard}
    </div>
  ) : !isSignedIn ? (
    <div className="pt-4 border-t border-[color:var(--wed-accent)]/25 flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={() => {
          setShowShareModal(false);
          setShowAvailabilitySheet(true);
        }}
        className="w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] font-semibold text-base inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
      >
        <CalendarCheck2 className="w-4 h-4" />
        <span>{t('cta_confirm_availability')}</span>
      </button>
      <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
        {t('msg_rsvp_view_code_hint')}
      </p>
      <div className="w-full">{celebrationSummaryCard}</div>
    </div>
  ) : (
    celebrationSummaryCard
  );

  const footerActionSlot = isCompletedWedding ? null : authenticatedDefaultSubpath ? (
    <div className="weds-ornamental-card rounded-[26px] p-5 sm:p-6 text-center space-y-3">
      <p className="text-sm font-medium text-[color:var(--wed-muted-ink)]">
        {isPlannerPreview
          ? `Preview ${cover.coupleNames.partner1} & ${cover.coupleNames.partner2}'s Guest View directly, or sign in with an OTP / Family Code.`
          : `You are already signed in to ${cover.coupleNames.partner1} & ${cover.coupleNames.partner2}'s celebration.`}
      </p>
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
        <Link
          href={buildWeddingHref(host, cover.slug, authenticatedDefaultSubpath)}
          className="w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] font-semibold text-base inline-flex items-center justify-center gap-2"
        >
          <span>{isPlannerPreview ? t('cta_enter_guest_celebration') : t('cta_enter_portal')}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
        {isPlannerPreview && (
          <button
            type="button"
            onClick={() => {
              setShowShareModal(false);
              setShowAvailabilitySheet(true);
            }}
            className="w-full sm:w-auto min-h-[48px] px-6 rounded-full border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <CalendarCheck2 className="w-4 h-4" />
            <span>{t('cta_sign_in_otp_code')}</span>
          </button>
        )}
      </div>
    </div>
  ) : (
    <div className="weds-ornamental-card rounded-[26px] p-5 sm:p-6 text-center space-y-3">
      <p className="text-sm font-medium text-[color:var(--wed-muted-ink)]">
        {t('msg_ready_to_respond')}
      </p>
      <button
        type="button"
        onClick={() => {
          setShowShareModal(false);
          setShowAvailabilitySheet(true);
        }}
        className="w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] font-semibold text-base inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
      >
        <CalendarCheck2 className="w-4 h-4" />
        <span>{t('cta_confirm_availability')}</span>
      </button>
    </div>
  );

  const resolvedPresetKey = resolveRegistryKey(
    themeOverride ||
      (cover.themePresetKey &&
      !LEGACY_BUILTIN_THEME_KEYS.includes(String(cover.themePresetKey).toLowerCase().trim())
        ? cover.themePresetKey
        : 'royal_haveli')
  );
  const isRoyalHaveliTheme =
    resolvedPresetKey === 'royal_haveli' &&
    cover.inviteCardMode !== 'full_custom_designer';
  const isStoryTheme =
    resolvedPresetKey === 'royal_aangan_story' &&
    cover.inviteCardMode !== 'full_custom_designer';

  if (!envelopeOpened && !isStoryTheme && !isRoyalHaveliTheme) {
    return (
      <div style={envelopeThemeVars} className="min-h-[100dvh] w-full">
        <WeddingEnvelopeSeal
          partner1={cover.coupleNames.partner1}
          partner2={cover.coupleNames.partner2}
          venueCity={cover.venueCity}
          dateRangeLabel={dateRangeLabel}
          recipientLine={
            personalized
              ? `${t('label_personal_invite_for')} ${personalizedScopeLabel}`
              : resolvedGreeting
          }
          sacredCrest={cover.sacredCrest !== undefined ? cover.sacredCrest : resolvedBlessing}
          onOpen={handleOpenEnvelope}
        />
      </div>
    );
  }

  const coupleLabel = `${cover.coupleNames.partner1} & ${cover.coupleNames.partner2}`;
  const isVideoHero = hero?.heroMode === 'video' && Boolean(hero.video?.url) && !mediaFailed;
  const isDeckHero =
    hero?.heroMode === 'image_carousel' &&
    Array.isArray(hero.slides) &&
    hero.slides.length > 0 &&
    !mediaFailed;

  const heroBodySlot = (
    <div className="space-y-4">
      {personalizedSlot}
      {cover?.coupleStory?.enabled && !isCompletedWedding && (
        <button
          type="button"
          onClick={() => setShowStorySheet(true)}
          className="w-full text-left weds-ornamental-card rounded-[26px] p-5 flex items-center justify-between gap-3.5 cursor-pointer hover:border-[color:var(--wed-primary)]/45 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
                {t('label_our_story_family')}
              </p>
              <p className="weds-editorial-heading text-lg font-semibold text-[color:var(--wed-ink)] truncate">
                {cover.coupleStory.headline?.trim() || t('cta_explore_story')}
              </p>
              <p className="text-xs text-[color:var(--wed-muted-ink)] truncate">
                {t('msg_story_teaser_fallback')}
              </p>
            </div>
          </div>
          <span className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0">
            <span className="hidden sm:inline">{t('cta_explore_story')}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </span>
        </button>
      )}
      {footerActionSlot}
    </div>
  );

  if (isCompletedWedding && !isVideoHero && !isDeckHero) {
    return (
      <div style={envelopeThemeVars} className="min-h-[100dvh] weds-paper-canvas text-[color:var(--wed-ink)] px-4 sm:px-6 py-8 flex items-center justify-center">
        <div className="w-full max-w-xl space-y-5">
          {topBarSlot}
          <section className="weds-ornamental-card rounded-[28px] p-6 sm:p-8 text-center space-y-4">
            <h1 className="weds-editorial-heading text-3xl sm:text-4xl font-semibold text-[color:var(--wed-ink)]">
              {coupleLabel}
            </h1>
            <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
              {[dateRangeLabel, cover.venueCity].filter(Boolean).join(' · ')}
            </p>
            {personalizedSlot}
          </section>
        </div>
      </div>
    );
  }

  return (
    <>
      {isVideoHero && hero?.video ? (
        <div style={envelopeThemeVars}>
          <GuestVideoHero
            video={hero.video}
            coupleLabel={coupleLabel}
            dateRangeLabel={dateRangeLabel}
            venueCity={cover.venueCity}
            sacredCrest={cover.sacredCrest || resolvedBlessing}
            greetingLine={resolvedWelcome || resolvedGreeting}
            topBarSlot={topBarSlot}
            onMediaError={handleMediaLoadError}
          >
            {heroBodySlot}
          </GuestVideoHero>
        </div>
      ) : isDeckHero && hero?.slides ? (
        <div style={envelopeThemeVars}>
          <GuestImageDeckHero
            slides={hero.slides}
            coupleLabel={coupleLabel}
            dateRangeLabel={dateRangeLabel}
            venueCity={cover.venueCity}
            sacredCrest={cover.sacredCrest || resolvedBlessing}
            greetingLine={resolvedWelcome || resolvedGreeting}
            topBarSlot={topBarSlot}
            onMediaError={handleMediaLoadError}
          >
            {heroBodySlot}
          </GuestImageDeckHero>
        </div>
      ) : isRoyalHaveliTheme ? (
        <RoyalHaveliStoryExperience
          cover={cover}
          host={host}
          personalized={personalized}
          isPostRsvpAutoGeneral={isPostRsvpAutoGeneral}
          authenticatedDefaultSubpath={authenticatedDefaultSubpath}
          isPlannerPreview={isPlannerPreview}
          resolvedGreeting={resolvedGreeting}
          resolvedBlessing={resolvedBlessing}
          resolvedWelcome={resolvedWelcome}
          dateRangeLabel={dateRangeLabel}
          onOpenAuthSheet={() => {
            setShowShareModal(false);
            setShowAvailabilitySheet(true);
          }}
        />
      ) : isStoryTheme ? (
        <RoyalAanganStoryExperience
          cover={cover}
          host={host}
          personalized={personalized}
          personalizedScopeLabel={personalizedScopeLabel}
          authenticatedDefaultSubpath={authenticatedDefaultSubpath}
          isPlannerPreview={isPlannerPreview}
          resolvedGreeting={resolvedGreeting}
          resolvedBlessing={resolvedBlessing}
          resolvedWelcome={resolvedWelcome}
          dateRangeLabel={dateRangeLabel}
          daysToGo={daysToGo}
          envelopeOpened={envelopeOpened}
          onOpenEnvelope={handleOpenEnvelope}
          onReplaySeal={() => setEnvelopeOpened(false)}
          onOpenRsvpSheet={() => {
            setShowShareModal(false);
            setShowAvailabilitySheet(true);
          }}
          onOpenShareModal={() => {
            setShowAvailabilitySheet(false);
            setShowShareModal(true);
          }}
          declineControl={
            personalized
              ? {
                  declineSaved,
                  showDeclineBox,
                  setShowDeclineBox,
                  blessingNote,
                  setBlessingNote,
                  declining,
                  declineError,
                  onSubmitDecline: handleZeroOtpDecline,
                }
              : undefined
          }
        />
      ) : (
        <>
          <ThemeCoverLoader
            cover={cover}
            resolvedGreeting={resolvedGreeting}
            resolvedBlessing={resolvedBlessing}
            resolvedWelcome={resolvedWelcome}
            dateRangeLabel={dateRangeLabel}
            daysToGo={daysToGo}
            topBarSlot={topBarSlot}
            personalizedSlot={personalizedSlot}
            footerActionSlot={
              <div className="space-y-4">
                {cover?.coupleStory?.enabled && (
                  <button
                    type="button"
                    onClick={() => setShowStorySheet(true)}
                    className="w-full text-left weds-ornamental-card rounded-[26px] p-5 flex items-center justify-between gap-3.5 cursor-pointer hover:border-[color:var(--wed-primary)]/45 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="w-11 h-11 rounded-2xl bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0">
                        <HeartHandshake className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
                          {t('label_our_story_family')}
                        </p>
                        <p className="weds-editorial-heading text-lg font-semibold text-[color:var(--wed-ink)] truncate">
                          {cover.coupleStory.headline?.trim() || t('cta_explore_story')}
                        </p>
                        <p className="text-xs text-[color:var(--wed-muted-ink)] truncate">
                          {t('msg_story_teaser_fallback')}
                        </p>
                      </div>
                    </div>
                    <span className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0">
                      <span className="hidden sm:inline">{t('cta_explore_story')}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </span>
                  </button>
                )}
                {footerActionSlot}
              </div>
            }
          />
        </>
      )}

      <GuestCoupleStorySheet
        open={showStorySheet}
        onClose={() => setShowStorySheet(false)}
        story={cover?.coupleStory}
        coupleLabel={coupleLabel}
      />

      {/* State 3: Pending Tokenized 1-Shot RSVP Sheet (honors rsvpFieldPolicy) */}
      <GuestBottomSheet
        open={showOneShotRsvpSheet && isPendingTokenFlow && !oneShotRsvpSaved && !declineSaved}
        onClose={() => setShowOneShotRsvpSheet(false)}
        title={t('cta_confirm_availability')}
        subtitle={personalizedScopeLabel || coupleLabel}
        maxWidth="lg"
      >
        <form onSubmit={handleOneShotTokenRsvpSubmit} className="space-y-4">
          {(() => {
            const oneShotSectionBlocks: Record<FrontendGuestRsvpSectionKey, () => React.ReactNode> = {
              ceremonies: () => (
                <>
                  {pendingMemberList.map((m) => {
                    const mId = String(m.memberId);
                    const cur = memberResponses[mId] || {
                      status: 'attending',
                      mealKey: resolvedPolicy.dietaryOptions[0]?.label || '',
                    };
                    return (
                      <div
                        key={mId}
                        className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                            {m.fullName}
                          </p>
                          <div className="inline-flex rounded-full p-0.5 bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25">
                            <button
                              type="button"
                              onClick={() =>
                                setMemberResponses((prev) => ({
                                  ...prev,
                                  [mId]: { ...cur, status: 'attending' },
                                }))
                              }
                              className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold cursor-pointer ${
                                cur.status === 'attending'
                                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                                  : 'text-[color:var(--wed-muted-ink)]'
                              }`}
                            >
                              {t('pill_going')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setMemberResponses((prev) => ({
                                  ...prev,
                                  [mId]: { ...cur, status: 'pending' },
                                }))
                              }
                              className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold cursor-pointer ${
                                cur.status === 'pending'
                                  ? 'bg-[color:var(--wed-accent)] text-[color:var(--wed-accent-ink)]'
                                  : 'text-[color:var(--wed-muted-ink)]'
                              }`}
                            >
                              {t('label_rsvp_pending')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setMemberResponses((prev) => ({
                                  ...prev,
                                  [mId]: { ...cur, status: 'declined' },
                                }))
                              }
                              className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold cursor-pointer ${
                                cur.status === 'declined'
                                  ? 'bg-[color:var(--wed-ink)] text-[color:var(--wed-bg)]'
                                  : 'text-[color:var(--wed-muted-ink)]'
                              }`}
                            >
                              {t('pill_unable')}
                            </button>
                          </div>
                        </div>

                        {cur.status !== 'declined' &&
                          resolvedPolicy.askMeals &&
                          resolvedPolicy.dietaryOptions.length > 0 && (
                            <div className="space-y-1">
                              {resolvedPolicy.mealQuestionLabel && (
                                <p className="text-[11px] font-semibold text-[color:var(--wed-muted-ink)]">
                                  {resolvedPolicy.mealQuestionLabel}
                                </p>
                              )}
                              <div className="flex flex-wrap gap-1.5">
                                {resolvedPolicy.dietaryOptions.map((opt) => {
                                  const active = cur.mealKey === opt.label;
                                  return (
                                    <button
                                      key={opt.key}
                                      type="button"
                                      onClick={() =>
                                        setMemberResponses((prev) => ({
                                          ...prev,
                                          [mId]: { ...cur, mealKey: opt.label },
                                        }))
                                      }
                                      className={`min-h-[44px] px-3 rounded-full text-xs font-semibold border cursor-pointer ${
                                        active
                                          ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                          : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/25'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                        {cur.status !== 'declined' &&
                          resolvedPolicy.beverageConfig.enabled &&
                          resolvedPolicy.beverageConfig.options.length > 0 && (
                            <div className="space-y-1 pt-0.5">
                              <p className="text-[11px] font-semibold text-[color:var(--wed-muted-ink)]">
                                {resolvedPolicy.beverageConfig.label}
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {resolvedPolicy.beverageConfig.options.map((opt) => {
                                  const active = (cur.beverageChoice || oneShotBeverage) === opt.label;
                                  return (
                                    <button
                                      key={opt.key}
                                      type="button"
                                      onClick={() =>
                                        setMemberResponses((prev) => ({
                                          ...prev,
                                          [mId]: { ...cur, beverageChoice: opt.label },
                                        }))
                                      }
                                      className={`min-h-[44px] px-3 rounded-full text-xs font-semibold border cursor-pointer ${
                                        active
                                          ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                          : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/25'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                      </div>
                    );
                  })}
                </>
              ),
              meals: () => (
                <>
                  {resolvedPolicy.beverageConfig.enabled &&
                    resolvedPolicy.beverageConfig.options.length > 0 &&
                    pendingMemberList.length === 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                          {resolvedPolicy.beverageConfig.label}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {resolvedPolicy.beverageConfig.options.map((opt) => (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => setOneShotBeverage(opt.label)}
                              className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border cursor-pointer ${
                                oneShotBeverage === opt.label
                                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                  : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/25'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                  {resolvedPolicy.sectionNotes?.meals?.enabled && (
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                        {resolvedPolicy.sectionNotes.meals.label}
                        {resolvedPolicy.sectionNotes.meals.required ? ' *' : ''}
                      </span>
                      <textarea
                        rows={2}
                        maxLength={500}
                        required={Boolean(resolvedPolicy.sectionNotes.meals.required)}
                        value={oneShotNotes.meals}
                        onChange={(e) =>
                          setOneShotNotes((prev) => ({ ...prev, meals: e.target.value }))
                        }
                        placeholder={resolvedPolicy.sectionNotes.meals.placeholder}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-base text-[color:var(--wed-ink)]"
                      />
                    </label>
                  )}

                  {resolvedPolicy.sectionNotes?.drinks?.enabled && (
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                        {resolvedPolicy.sectionNotes.drinks.label}
                        {resolvedPolicy.sectionNotes.drinks.required ? ' *' : ''}
                      </span>
                      <textarea
                        rows={2}
                        maxLength={500}
                        required={Boolean(resolvedPolicy.sectionNotes.drinks.required)}
                        value={oneShotNotes.drinks}
                        onChange={(e) =>
                          setOneShotNotes((prev) => ({ ...prev, drinks: e.target.value }))
                        }
                        placeholder={resolvedPolicy.sectionNotes.drinks.placeholder}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-base text-[color:var(--wed-ink)]"
                      />
                    </label>
                  )}
                </>
              ),
              stay_travel: () => (
                <>
                  {resolvedPolicy.showStayNeeded && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                        {t('label_my_room_stay')}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { val: 'yes', label: 'Yes, Need Room' },
                            { val: 'own_stay', label: 'Own Stay Arranged' },
                            { val: 'not_needed', label: 'No Stay Needed' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => setOneShotStayNeeded(opt.val)}
                            className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border cursor-pointer ${
                              oneShotStayNeeded === opt.val
                                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/25'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {resolvedPolicy.sectionNotes?.rooms?.enabled && (
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                        {resolvedPolicy.sectionNotes.rooms.label}
                        {resolvedPolicy.sectionNotes.rooms.required ? ' *' : ''}
                      </span>
                      <textarea
                        rows={2}
                        maxLength={500}
                        required={Boolean(resolvedPolicy.sectionNotes.rooms.required)}
                        value={oneShotNotes.rooms}
                        onChange={(e) =>
                          setOneShotNotes((prev) => ({ ...prev, rooms: e.target.value }))
                        }
                        placeholder={resolvedPolicy.sectionNotes.rooms.placeholder}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-base text-[color:var(--wed-ink)]"
                      />
                    </label>
                  )}

                  {resolvedPolicy.sectionNotes?.travel?.enabled && (
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                        {resolvedPolicy.sectionNotes.travel.label}
                        {resolvedPolicy.sectionNotes.travel.required ? ' *' : ''}
                      </span>
                      <textarea
                        rows={2}
                        maxLength={500}
                        required={Boolean(resolvedPolicy.sectionNotes.travel.required)}
                        value={oneShotNotes.travel}
                        onChange={(e) =>
                          setOneShotNotes((prev) => ({ ...prev, travel: e.target.value }))
                        }
                        placeholder={resolvedPolicy.sectionNotes.travel.placeholder}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-base text-[color:var(--wed-ink)]"
                      />
                    </label>
                  )}
                </>
              ),
              questions: () => (
                <>
                  {visibleOneShotQuestions.map((q) => {
                    const ans = oneShotAnswers[q.key];
                    if (q.type === 'boolean') {
                      const selectedYes = ans === true;
                      const selectedNo = ans === false;
                      return (
                        <div key={q.key} className="space-y-1.5">
                          <p className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                            {q.label}{q.required ? ' *' : ''}
                          </p>
                          {q.helperText && (
                            <p className="text-[11px] text-[color:var(--wed-muted-ink)]/85">{q.helperText}</p>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setOneShotAnswers((prev) => ({ ...prev, [q.key]: true }))
                              }
                              className={`min-h-[44px] px-4 rounded-full text-xs font-semibold border cursor-pointer ${
                                selectedYes
                                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                  : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                              }`}
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setOneShotAnswers((prev) => ({ ...prev, [q.key]: false }))
                              }
                              className={`min-h-[44px] px-4 rounded-full text-xs font-semibold border cursor-pointer ${
                                selectedNo
                                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                  : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                              }`}
                            >
                              No
                            </button>
                          </div>
                        </div>
                      );
                    }

                    if (q.type === 'single_choice' && Array.isArray(q.options) && q.options.length > 0) {
                      const selectedVal = typeof ans === 'string' ? ans : '';
                      return (
                        <div key={q.key} className="space-y-1.5">
                          <p className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                            {q.label}{q.required ? ' *' : ''}
                          </p>
                          {q.helperText && (
                            <p className="text-[11px] text-[color:var(--wed-muted-ink)]/85">{q.helperText}</p>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            {q.options.map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() =>
                                  setOneShotAnswers((prev) => ({ ...prev, [q.key]: opt }))
                                }
                                className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border cursor-pointer ${
                                  selectedVal === opt
                                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                    : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    }

                    if (q.type === 'multi_choice' && Array.isArray(q.options) && q.options.length > 0) {
                      const selectedArr = Array.isArray(ans) ? ans : [];
                      return (
                        <div key={q.key} className="space-y-1.5">
                          <p className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                            {q.label}{q.required ? ' *' : ''}
                          </p>
                          {q.helperText && (
                            <p className="text-[11px] text-[color:var(--wed-muted-ink)]/85">{q.helperText}</p>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            {q.options.map((opt) => {
                              const active = selectedArr.includes(opt);
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    setOneShotAnswers((prev) => {
                                      const prevArr = Array.isArray(prev[q.key]) ? (prev[q.key] as string[]) : [];
                                      const nextArr = prevArr.includes(opt)
                                        ? prevArr.filter((v) => v !== opt)
                                        : [...prevArr, opt];
                                      return { ...prev, [q.key]: nextArr };
                                    })
                                  }
                                  className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border cursor-pointer ${
                                    active
                                      ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                      : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <label key={q.key} className="block space-y-1">
                        <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                          {q.label}{q.required ? ' *' : ''}
                        </span>
                        <input
                          type="text"
                          required={Boolean(q.required)}
                          value={typeof ans === 'string' ? ans : ''}
                          onChange={(e) =>
                            setOneShotAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))
                          }
                          placeholder={q.helperText || ''}
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-base text-[color:var(--wed-ink)]"
                        />
                      </label>
                    );
                  })}
                </>
              ),
              extras: () => (
                <>
                  {resolvedPolicy.songRequestEnabled && (
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                        Song Request (Optional)
                      </span>
                      <input
                        type="text"
                        value={oneShotSong}
                        onChange={(e) => setOneShotSong(e.target.value)}
                        placeholder="Track or artist for the celebration"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-base text-[color:var(--wed-ink)]"
                      />
                    </label>
                  )}

                  {(resolvedPolicy.wheelchairToggleEnabled || resolvedPolicy.cribToggleEnabled) && (
                    <div className="flex flex-wrap gap-2">
                      {resolvedPolicy.wheelchairToggleEnabled && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={oneShotWheelchair}
                          onClick={() => setOneShotWheelchair((v) => !v)}
                          className={`min-h-[44px] px-4 rounded-full border text-xs font-semibold cursor-pointer ${
                            oneShotWheelchair
                              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                              : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                          }`}
                        >
                          Wheelchair Needed
                        </button>
                      )}
                      {resolvedPolicy.cribToggleEnabled && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={oneShotCrib}
                          onClick={() => setOneShotCrib((v) => !v)}
                          className={`min-h-[44px] px-4 rounded-full border text-xs font-semibold cursor-pointer ${
                            oneShotCrib
                              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                              : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                          }`}
                        >
                          Baby Crib Needed
                        </button>
                      )}
                    </div>
                  )}
                </>
              ),
              gift_helpdesk: () => null,
              general: () =>
                resolvedPolicy.sectionNotes?.general?.enabled ? (
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                      {resolvedPolicy.sectionNotes.general.label}
                      {resolvedPolicy.sectionNotes.general.required ? ' *' : ''}
                    </span>
                    <textarea
                      rows={2}
                      maxLength={500}
                      required={Boolean(resolvedPolicy.sectionNotes.general.required)}
                      value={oneShotNotes.general}
                      onChange={(e) =>
                        setOneShotNotes((prev) => ({ ...prev, general: e.target.value }))
                      }
                      placeholder={resolvedPolicy.sectionNotes.general.placeholder}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30 text-base text-[color:var(--wed-ink)]"
                    />
                  </label>
                ) : null,
            };

            return resolvedPolicy.guestSectionOrder.map((sectionKey) => (
              <React.Fragment key={sectionKey}>{oneShotSectionBlocks[sectionKey]()}</React.Fragment>
            ));
          })()}

          {oneShotError && (
            <div className="space-y-2">
              <p className="text-xs rounded-xl px-3 py-2 bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)] font-medium">
                {oneShotError}
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowOneShotRsvpSheet(false);
                  setShowAvailabilitySheet(true);
                }}
                className="w-full min-h-[44px] rounded-full border border-[color:var(--wed-primary)]/45 text-xs font-semibold text-[color:var(--wed-primary)] cursor-pointer"
              >
                {t('cta_verify_otp_instead')}
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={submittingOneShot}
            className="w-full min-h-[48px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] font-semibold text-sm cursor-pointer disabled:opacity-50"
          >
            {submittingOneShot ? t('label_saving') : t('cta_save_rsvp_meals')}
          </button>
        </form>
      </GuestBottomSheet>

      <GuestBottomSheet
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        title={t('title_digital_invite_pass')}
        subtitle={`${cover.coupleNames.partner1} & ${cover.coupleNames.partner2} · ${cover.venueCity}`}
        maxWidth="md"
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto w-40 h-40 rounded-2xl bg-white p-2.5 border border-slate-200 flex items-center justify-center shadow-xs">
            <WeddingQrCode
              value={publicInviteUrl}
              size={136}
              ariaLabel={`Scannable QR code for ${cover.coupleNames.partner1} and ${cover.coupleNames.partner2}`}
            />
          </div>
          <p className="text-xs text-[color:var(--wed-muted-ink)] break-all">{publicInviteUrl}</p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={async () => {
                await copyTextSafe(publicInviteUrl);
                setCopiedInviteUrl(true);
                setTimeout(() => setCopiedInviteUrl(false), 1800);
              }}
              className="min-h-[44px] rounded-full border border-[color:var(--wed-accent)]/40 text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedInviteUrl ? <Check className="w-4 h-4 text-[color:var(--wed-badge-ok-ink)]" /> : <Copy className="w-4 h-4" />}
              <span>{copiedInviteUrl ? t('cta_copied') : t('cta_copy_link')}</span>
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `You are warmly invited to celebrate ${cover.coupleNames.partner1} & ${cover.coupleNames.partner2} in ${cover.venueCity}: ${publicInviteUrl}`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <span>{t('cta_whatsapp')}</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </GuestBottomSheet>

      <GuestBottomSheet
        open={showAvailabilitySheet && (!isSignedIn || isPlannerPreview)}
        onClose={() => setShowAvailabilitySheet(false)}
        title={t('cta_confirm_availability')}
        subtitle={t('msg_otp_hint')}
        maxWidth="lg"
      >
        <EnterCelebrationLoginCard
          slug={cover.slug}
          host={host}
          accessToken={personalized?.accessToken}
          householdNameHint={personalized?.householdName}
          initialTab="invited"
          prefillCode={loginPrefillCode}
        />
      </GuestBottomSheet>
    </>
  );
}
