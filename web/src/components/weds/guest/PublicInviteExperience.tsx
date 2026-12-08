'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarCheck2, Check, CheckCircle2, Copy, HeartHandshake, Lock, QrCode, RotateCcw, Sparkles, Utensils, X } from 'lucide-react';
import { ThemeCoverLoader } from '../themes/ThemeCoverLoader';
import type { PublicInviteCoverData } from '../themes/types';
import { buildWeddingThemeCssVars, resolveThemeTokens } from '@/weds/lib/themeEngine';
import { mergeDesignerTokens } from '../themes/sharedPrimitives';
import { LocalePillSwitcher } from '../LocalePillSwitcher';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { EnterCelebrationLoginCard } from './EnterCelebrationLoginCard';
import { WeddingEnvelopeSeal } from './WeddingEnvelopeSeal';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl, buildWeddingHref, copyTextSafe } from '@/weds/lib/routing';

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
}

interface PublicInviteExperienceProps {
  cover: PublicInviteCoverData;
  host: string;
  personalized?: PersonalizedTokenInfo | null;
  authenticatedDefaultSubpath?: string | null;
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
  personalized,
  authenticatedDefaultSubpath,
}: PublicInviteExperienceProps) {
  const { activeLocale, t } = useWeddingLocale();
  const [showDeclineBox, setShowDeclineBox] = useState(false);
  const [showAvailabilitySheet, setShowAvailabilitySheet] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedInviteUrl, setCopiedInviteUrl] = useState(false);
  const [envelopeOpened, setEnvelopeOpened] = useState(() => Boolean(authenticatedDefaultSubpath || personalized?.isVerifiedSession));
  const [blessingNote, setBlessingNote] = useState('');
  const [declineSaved, setDeclineSaved] = useState(personalized?.rsvpStatus === 'declined');
  const [declining, setDeclining] = useState(false);
  const [declineError, setDeclineError] = useState<string | null>(null);
  const [loginInitialTab, setLoginInitialTab] = useState<'invited' | 'family_code' | 'moments'>('invited');
  const [loginPrefillCode, setLoginPrefillCode] = useState<string>('');

  const personalizedScopeLabel = useMemo(() => {
    if (!personalized) return '';
    const base = `${personalized.salutation ? `${personalized.salutation} ` : ''}${personalized.householdName}`.trim();
    if (personalized.customGreetingSuffix?.trim()) {
      return `${base} — ${personalized.customGreetingSuffix.trim()}`;
    }
    switch (personalized.inviteScope) {
      case 'sahparivar':
        return `${base} — Sahparivar (${personalized.invitedSeatCap || 4} seats)`;
      case 'couple':
        return `${base} (Couple · 2 seats)`;
      case 'individual':
        return `${base} (Personal Invite)`;
      case 'named_only':
        return `${base} (${personalized.invitedSeatCap || 1} invited seat${(personalized.invitedSeatCap || 1) === 1 ? '' : 's'})`;
      default:
        return base;
    }
  }, [personalized]);

  useEffect(() => {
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
  }, [cover.slug, authenticatedDefaultSubpath, personalized?.isVerifiedSession]);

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
    const fmt = (d: Date) =>
      d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${fmt(start)} – ${fmt(end)}`;
  }, [cover.startDate, cover.endDate]);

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
      await weddingApiFetch(`/g/${encodeURIComponent(personalized.accessToken)}/decline`, {
        method: 'POST',
        body: JSON.stringify({ blessingNote: blessingNote.trim() || undefined }),
      });
      setDeclineSaved(true);
      setShowDeclineBox(false);
    } catch (err: any) {
      setDeclineError(err?.message || 'Unable to save decline right now.');
    } finally {
      setDeclining(false);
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
      <div className="flex items-center gap-1.5">
        {cover.isDemoPlannerPreview && (
          <span className="inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)]">
            {t('label_demo_preview')}
          </span>
        )}
        <button
          type="button"
          onClick={() => setEnvelopeOpened(false)}
          aria-label="Replay envelope wax seal"
          className="min-h-[32px] px-2.5 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span className="hidden sm:inline">Seal</span>
        </button>
        <button
          type="button"
          onClick={() => setShowShareModal(true)}
          aria-label="Share invitation link and QR pass"
          className="min-h-[32px] px-2.5 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <QrCode className="w-3 h-3" />
          <span className="hidden sm:inline">Share QR</span>
        </button>
      </div>
      <div className="flex items-center gap-2">
        {isSignedIn ? (
          <Link
            href={buildWeddingHref(host, cover.slug, authenticatedDefaultSubpath || 'timetable')}
            className="min-h-[34px] px-3.5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
          >
            <span>{t('cta_enter_portal')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setShowAvailabilitySheet(true)}
            className="min-h-[34px] px-3.5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <CalendarCheck2 className="w-3.5 h-3.5" />
            <span>Confirm Your Availability</span>
          </button>
        )}
        <LocalePillSwitcher />
      </div>
    </div>
  );

  const ceremonyShowcaseStrip = (
    <div className="space-y-3 pt-4 mt-4 border-t border-[color:var(--wed-accent)]/20 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-primary)] inline-flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[color:var(--wed-accent)]" />
          Multi-Day Celebration Experience
        </span>
        <span className="text-[10.5px] font-medium text-[color:var(--wed-muted-ink)] inline-flex items-center gap-1">
          <Lock className="w-3 h-3" />
          Zero-App Private Family Access
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {[
          { name: 'Haldi & Pithi', mood: 'Marigold Morning', scope: 'Circle RSVP' },
          { name: 'Mehendi Garden', mood: 'Emerald & Henna', scope: 'Dress & Timing' },
          { name: 'Sangeet Gala', mood: 'Royal Midnight', scope: 'Music & Dining' },
          { name: 'Sacred Vows', mood: 'Traditional Crimson', scope: 'Ceremony Ritual' },
          { name: 'Reception Feast', mood: 'Ivory Champagne', scope: 'Grand Banquet' },
          { name: 'Dining & Stay', mood: 'Jain · Veg · Shuttle', scope: 'Suite Reveal Lock' },
        ].map((fn) => (
          <div
            key={fn.name}
            className="rounded-2xl px-3 py-2.5 border bg-[color:var(--wed-bg)]/75"
            style={{ borderColor: 'color-mix(in srgb, var(--wed-accent) 28%, transparent)' }}
          >
            <p className="text-xs font-semibold text-[color:var(--wed-ink)] leading-snug">{fn.name}</p>
            <p className="text-[10.5px] text-[color:var(--wed-muted-ink)] mt-0.5">{fn.mood}</p>
            <p className="text-[10px] font-semibold text-[color:var(--wed-primary)] mt-1">{fn.scope}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[color:var(--wed-muted-ink)] pt-0.5">
        <span className="inline-flex items-center gap-1">
          <Utensils className="w-3.5 h-3.5 text-[color:var(--wed-accent)]" />
          Function-wise RSVPs, Jain/Veg plate counts &amp; airport transfers inside
        </span>
        <button
          type="button"
          onClick={() => setShowShareModal(true)}
          className="font-semibold text-[color:var(--wed-primary)] underline cursor-pointer"
        >
          Open QR Invite Pass
        </button>
      </div>
    </div>
  );

  const personalizedSlot = personalized ? (
    <div className="space-y-3 pt-4 border-t border-[color:var(--wed-accent)]/25">
      <p className="text-xs uppercase tracking-[0.18em] font-semibold text-[color:var(--wed-accent)]">
        Personal Invitation for {personalizedScopeLabel}
      </p>

      {declineSaved ? (
        <div className="space-y-2.5">
          <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 p-4 text-sm text-[color:var(--wed-ink)] flex items-center justify-center gap-2">
            <HeartHandshake className="w-5 h-5 text-[color:var(--wed-primary)] shrink-0" />
            <span>{t('msg_decline_thanks')}</span>
          </div>
          {cover.allowMomentsViewerSharing && (
            <button
              type="button"
              onClick={() => {
                setLoginInitialTab('moments');
                setLoginPrefillCode(personalized.momentsViewerCode || '');
                setShowAvailabilitySheet(true);
              }}
              className="w-full sm:w-auto min-h-[42px] px-5 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold text-[color:var(--wed-primary)] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Watch BTS Moments From Afar</span>
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
          {isSignedIn ? (
            <Link
              href={buildWeddingHref(host, cover.slug, authenticatedDefaultSubpath || 'timetable')}
              className="w-full sm:w-auto min-h-[46px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] font-semibold text-sm inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t('cta_enter_portal')}</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setShowAvailabilitySheet(true)}
              className="w-full sm:w-auto min-h-[46px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirm Your Availability</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowDeclineBox((v) => !v)}
            className="w-full sm:w-auto min-h-[46px] px-5 rounded-full border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-bg)]/80 text-sm font-semibold text-[color:var(--wed-ink)] cursor-pointer"
          >
            {t('cta_no_unable')}
          </button>
        </div>
      )}

      {showDeclineBox && !declineSaved && (
        <form
          onSubmit={handleZeroOtpDecline}
          className="mt-3 text-left rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 p-4 space-y-3"
        >
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              {t('label_blessing_note')}
            </span>
            <textarea
              rows={2}
              value={blessingNote}
              onChange={(e) => setBlessingNote(e.target.value)}
              placeholder="Warm blessings for the couple..."
              className="w-full rounded-xl p-3 text-sm bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)] focus:outline-none"
            />
          </label>
          {declineError && <p className="text-xs text-red-600">{declineError}</p>}
          <button
            type="submit"
            disabled={declining}
            className="w-full min-h-[42px] rounded-full bg-[color:var(--wed-ink)] text-[color:var(--wed-bg)] text-xs sm:text-sm font-semibold cursor-pointer"
          >
            {declining ? 'Saving...' : t('cta_confirm_decline')}
          </button>
        </form>
      )}

      {ceremonyShowcaseStrip}
    </div>
  ) : !isSignedIn ? (
    <div className="pt-4 border-t border-[color:var(--wed-accent)]/25 flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={() => setShowAvailabilitySheet(true)}
        className="w-full sm:w-auto min-h-[46px] px-7 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
      >
        <CalendarCheck2 className="w-4 h-4" />
        <span>Confirm Your Availability</span>
      </button>
      <p className="text-[11px] text-[color:var(--wed-muted-ink)]">
        RSVP, check ceremony timetable, or join with your Family Invite Code
      </p>
      <div className="w-full">{ceremonyShowcaseStrip}</div>
    </div>
  ) : (
    ceremonyShowcaseStrip
  );

  const footerActionSlot = authenticatedDefaultSubpath ? (
    <div className="weds-ornamental-card rounded-[26px] p-5 sm:p-6 text-center space-y-3">
      <p className="text-sm font-medium text-[color:var(--wed-muted-ink)]">
        You are already signed in to {cover.coupleNames.partner1} &amp; {cover.coupleNames.partner2}&apos;s celebration.
      </p>
      <Link
        href={buildWeddingHref(host, cover.slug, authenticatedDefaultSubpath)}
        className="w-full sm:w-auto min-h-[48px] px-7 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] font-semibold text-sm inline-flex items-center justify-center gap-2"
      >
        <span>{t('cta_enter_portal')}</span>
        <ArrowRight className="w-4 h-4" />
      </Link>
    </div>
  ) : (
    <EnterCelebrationLoginCard
      slug={cover.slug}
      host={host}
      initialTab={loginInitialTab}
      prefillCode={loginPrefillCode}
      allowMomentsViewerSharing={Boolean(cover.allowMomentsViewerSharing)}
    />
  );

  if (!envelopeOpened) {
    return (
      <div style={envelopeThemeVars} className="min-h-[100dvh] w-full">
        <WeddingEnvelopeSeal
          partner1={cover.coupleNames.partner1}
          partner2={cover.coupleNames.partner2}
          venueCity={cover.venueCity}
          dateRangeLabel={dateRangeLabel}
          recipientLine={
            personalized
              ? `Personal Invitation for ${personalizedScopeLabel}`
              : resolvedGreeting
          }
          sacredCrest={cover.sacredCrest || resolvedBlessing}
          onOpen={handleOpenEnvelope}
        />
      </div>
    );
  }

  return (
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
        footerActionSlot={footerActionSlot}
      />

      {/* Quick QR & WhatsApp Share Pass Sheet */}
      {showShareModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share digital wedding invitation"
          onClick={() => setShowShareModal(false)}
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 p-5 shadow-2xl space-y-4 text-center"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-primary)]">
                Digital Invite Pass
              </p>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="w-8 h-8 rounded-full border border-[color:var(--wed-accent)]/30 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mx-auto w-36 h-36 rounded-2xl bg-white p-3 border border-slate-200 flex items-center justify-center shadow-xs">
              <QrCode className="w-28 h-28 text-slate-900" />
            </div>

            <div>
              <h4 className="weds-editorial-heading text-lg font-semibold text-[color:var(--wed-ink)]">
                {cover.coupleNames.partner1} &amp; {cover.coupleNames.partner2}
              </h4>
              <p className="text-xs text-[color:var(--wed-muted-ink)] mt-0.5 break-all">
                {publicInviteUrl}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  await copyTextSafe(publicInviteUrl);
                  setCopiedInviteUrl(true);
                  setTimeout(() => setCopiedInviteUrl(false), 1800);
                }}
                className="h-10 rounded-full border border-[color:var(--wed-accent)]/40 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedInviteUrl ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedInviteUrl ? 'Copied Link' : 'Copy Link'}</span>
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `You are warmly invited to celebrate ${cover.coupleNames.partner1} & ${cover.coupleNames.partner2} in ${cover.venueCity}: ${publicInviteUrl}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="h-10 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <span>Share WhatsApp</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Celebratory Slide-Up Availability & Login Sheet (Preserves Public Invitation Scroll Position) */}
      {showAvailabilitySheet && !isSignedIn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm your availability and enter celebration"
          onClick={() => setShowAvailabilitySheet(false)}
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[color:var(--wed-bg)] border-t sm:border border-[color:var(--wed-accent)]/35 p-4 sm:p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
                Confirm Your Availability
              </p>
              <button
                type="button"
                onClick={() => setShowAvailabilitySheet(false)}
                aria-label="Close availability sheet"
                className="w-8 h-8 rounded-full border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <EnterCelebrationLoginCard
              slug={cover.slug}
              host={host}
              initialTab={loginInitialTab}
              prefillCode={loginPrefillCode}
              allowMomentsViewerSharing={Boolean(cover.allowMomentsViewerSharing)}
            />
          </div>
        </div>
      )}
    </>
  );
}
