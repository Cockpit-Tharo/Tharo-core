'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  CalendarDays,
  Camera,
  Headphones,
  MailOpen,
  MapPin,
  UserRound,
  WifiOff,
} from 'lucide-react';
import { buildWeddingHref } from '@/weds/lib/routing';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { LocalePillSwitcher } from '../LocalePillSwitcher';
import { GuestHelpdeskSheet } from './GuestHelpdeskSheet';
import { GuestMyInfoFocusSection, GuestMyInfoSheet } from './GuestMyInfoSheet';
import { GuestUpdatesSheet } from './GuestUpdatesSheet';

export type GuestTabKey = 'invitation' | 'home' | 'timetable' | 'venue' | 'moments';

interface GuestBottomNavShellProps {
  slug: string;
  host: string;
  activeTab: GuestTabKey;
  coupleLabel: string;
  householdName?: string;
  isOffline: boolean;
  role?: string | null;
  weddingId?: string;
  data?: any;
  reload?: () => Promise<void>;
  attentionDot?: boolean;
  openInfoSection?: GuestMyInfoFocusSection;
  onInfoSheetClosed?: () => void;
  /** When true (e.g. full-bleed Invitation storybook), renders only the floating bottom pill dock + sheets */
  dockOnly?: boolean;
  /** Controls floating dock visibility when `dockOnly` is enabled (e.g. after entrance doors open) */
  dockVisible?: boolean;
  children?: React.ReactNode;
}

/**
 * Clutter-Free 5-Slot Luxury Guest Shell:
 * - Minimal Top Bar: Couple (links to Home) + Family on left, single "My Info & Pass" trigger on right
 * - Mobile (< lg) & `dockOnly` viewports: 5-slot floating pill dock `Invitation | Schedule | Venue | Memories | Helpdesk`
 * - Desktop (lg+): Single-line frosted top nav with matching 5 slots
 * - Subtle iOS 26 Liquid Glass strictly on floating top/bottom chrome (never on dense cards)
 */
export function GuestBottomNavShell({
  slug,
  host,
  activeTab,
  coupleLabel,
  householdName,
  isOffline,
  role,
  weddingId,
  data,
  reload,
  attentionDot = false,
  openInfoSection = null,
  onInfoSheetClosed,
  dockOnly = false,
  dockVisible = true,
  children,
}: GuestBottomNavShellProps) {
  const { largeText, toggleLargeText, t } = useWeddingLocale();
  const [previewSuffix, setPreviewSuffix] = useState('');
  const [helpdeskOpen, setHelpdeskOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [focusedSection, setFocusedSection] = useState<GuestMyInfoFocusSection>(null);
  const guestUpdates: any[] = Array.isArray(data?.unlockedDetails?.guestUpdates)
    ? data.unlockedDetails.guestUpdates
    : [];
  const hasUrgentUpdate = guestUpdates.some(
    (u) => u?.severity === 'urgent' || String(u?.type || '').includes('delay')
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hhId = new URLSearchParams(window.location.search).get('householdId');
    if (hhId) {
      setPreviewSuffix(`?householdId=${encodeURIComponent(hhId)}`);
    }
  }, []);

  useEffect(() => {
    if (openInfoSection) {
      setHelpdeskOpen(false);
      setFocusedSection(openInfoSection);
      setInfoOpen(true);
    }
  }, [openInfoSection]);

  const isMomentsViewer = role === 'MOMENTS_VIEWER';

  const closeInfoSheet = () => {
    setInfoOpen(false);
    setFocusedSection(null);
    onInfoSheetClosed?.();
  };

  const openInfoDefault = () => {
    setHelpdeskOpen(false);
    setFocusedSection(null);
    setInfoOpen(true);
  };

  const openHelpdesk = () => {
    setInfoOpen(false);
    setHelpdeskOpen(true);
  };

  const homeHref = `${buildWeddingHref(host, slug, 'home')}${previewSuffix}`;
  const invitationHref = `${buildWeddingHref(host, slug, '')}?view=invite&replay=1${
    previewSuffix ? `&${previewSuffix.slice(1)}` : ''
  }`;
  const scheduleHref = `${buildWeddingHref(host, slug, 'timetable')}${previewSuffix}`;
  const venueHref = `${buildWeddingHref(host, slug, 'venue')}${previewSuffix}`;
  const momentsHref = `${buildWeddingHref(host, slug, 'moments')}${previewSuffix}`;

  const safeReload = reload || (async () => { });

  const renderFloatingDock = (showOnDesktop: boolean) => (
    <nav
      aria-label="Guest wedding navigation"
      className={`${showOnDesktop ? '' : 'xl:hidden '}fixed left-2.5 right-2.5 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-[460px] bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[55] rounded-full weds-floating-pill-dock px-1.5 py-1.5 select-none transition-all duration-300 ${
        dockVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
      }`}
    >
      <div className="grid grid-cols-5 items-center gap-0.5">
        {/* Slot 1: Invitation */}
        <Link
          href={invitationHref}
          className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'invitation'
              ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
              : 'text-[color:var(--wed-muted-ink)]'
          }`}
        >
          <MailOpen className="w-[18px] h-[18px]" />
          <span className="truncate max-w-full px-0.5">{t('nav_invitation_short')}</span>
        </Link>

        {/* Slot 2: Schedule */}
        <Link
          href={scheduleHref}
          className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'timetable'
              ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
              : 'text-[color:var(--wed-muted-ink)]'
          }`}
        >
          <CalendarDays className="w-[18px] h-[18px]" />
          <span className="truncate max-w-full px-0.5">{t('nav_schedule_short')}</span>
        </Link>

        {/* Slot 3: Venue */}
        <Link
          href={venueHref}
          className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'venue'
              ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
              : 'text-[color:var(--wed-muted-ink)]'
          }`}
        >
          <MapPin className="w-[18px] h-[18px]" />
          <span className="truncate max-w-full px-0.5">{t('nav_venue_short')}</span>
        </Link>

        {/* Slot 4: Memories (Instagram-style Stories, Feed, Games & Blessings) */}
        <Link
          href={momentsHref}
          className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'moments'
              ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
              : 'text-[color:var(--wed-muted-ink)]'
          }`}
        >
          <Camera className="w-[18px] h-[18px]" />
          <span className="truncate max-w-full px-0.5">{t('nav_memories_short')}</span>
        </Link>

        {/* Slot 5: Helpdesk Concierge & Pass — calm matching hairline accent instead of heavy solid blob */}
        <button
          type="button"
          onClick={openHelpdesk}
          aria-label="Open Helpdesk & Gate QR Pass"
          className="relative w-full min-h-[48px] px-1 rounded-full text-[color:var(--wed-primary)] hover:bg-[color:var(--wed-primary)]/10 ring-1 ring-inset ring-[color:var(--wed-primary)]/28 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer active:scale-95 transition"
        >
          <Headphones strokeWidth={1.65} className="w-[17px] h-[17px] shrink-0" />
          <span className="truncate max-w-full px-0.5">{t('nav_helpdesk_short')}</span>
        </button>
      </div>
    </nav>
  );

  if (dockOnly) {
    return (
      <>
        {!isMomentsViewer && renderFloatingDock(true)}

        <GuestUpdatesSheet
          open={updatesOpen}
          onClose={() => setUpdatesOpen(false)}
          slug={slug}
          venueTimezone={data?.wedding?.venueTimezone || 'Asia/Kolkata'}
          initialUpdates={guestUpdates}
        />

        <GuestHelpdeskSheet
          open={helpdeskOpen}
          onClose={() => setHelpdeskOpen(false)}
          slug={slug}
          host={host}
          data={data}
        />

        <GuestMyInfoSheet
          open={infoOpen}
          onClose={closeInfoSheet}
          slug={slug}
          host={host}
          weddingId={weddingId}
          data={data}
          reload={safeReload}
          initialSection={focusedSection}
        />
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col weds-paper-canvas text-[color:var(--wed-ink)]">
      {/* Minimal Frosted Top Bar */}
      <header
        className="sticky top-0 z-30 border-b border-[color:var(--wed-border-subtle)] backdrop-blur-md"
        style={{ backgroundColor: 'var(--wed-glass-bg)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: Couple (links to Home overview) + Family Name */}
          <div className="min-w-[136px] max-w-[220px] shrink-0 flex items-center gap-2.5">
            <Link href={homeHref} className="min-w-0 block hover:opacity-85 transition-opacity">
              <div className="flex items-center gap-2">
                <span className="weds-editorial-heading text-base sm:text-lg font-semibold truncate block leading-tight">
                  {coupleLabel}
                </span>
                {isOffline && (
                  <span
                    aria-label="Offline cached pass"
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)] shrink-0"
                  >
                    <WifiOff className="w-3 h-3" />
                    <span className="hidden sm:inline">{t('pill_offline')}</span>
                  </span>
                )}
              </div>
              {householdName && (
                <p className="text-xs text-[color:var(--wed-muted-ink)] truncate leading-tight mt-0.5">
                  {householdName}
                </p>
              )}
            </Link>
          </div>

          {/* Center Desktop 5-Slot Navigation: Invitation | Schedule | Venue | Memories | Helpdesk */}
          {!isMomentsViewer && (
            <nav aria-label="Wedding navigation" className="hidden xl:flex items-center gap-1 shrink-0 whitespace-nowrap">
              <Link
                href={invitationHref}
                className={`min-h-[40px] px-3 py-1.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${activeTab === 'invitation'
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                  : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                  }`}
              >
                <MailOpen className="w-4 h-4 shrink-0" />
                <span>{t('nav_invitation')}</span>
              </Link>
              <Link
                href={scheduleHref}
                className={`min-h-[40px] px-3 py-1.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${activeTab === 'timetable'
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                  : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                  }`}
              >
                <CalendarDays className="w-4 h-4 shrink-0" />
                <span>{t('nav_schedule_short')}</span>
              </Link>
              <Link
                href={venueHref}
                className={`min-h-[40px] px-3 py-1.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${activeTab === 'venue'
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                  : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                  }`}
              >
                <MapPin className="w-4 h-4 shrink-0" />
                <span>{t('nav_venue')}</span>
              </Link>
              <Link
                href={momentsHref}
                className={`min-h-[40px] px-3 py-1.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${activeTab === 'moments'
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                  : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                  }`}
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>{t('nav_memories')}</span>
              </Link>
              <button
                type="button"
                onClick={openHelpdesk}
                className="min-h-[40px] px-3 py-1.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 text-[color:var(--wed-primary)] bg-[color:var(--wed-primary)]/10 hover:bg-[color:var(--wed-primary)]/18 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Headphones className="w-4 h-4 shrink-0" />
                <span>{t('nav_helpdesk')}</span>
              </button>
            </nav>
          )}

          {/* Right: Elder Aa Toggle, Locale Pill (>=430px), Updates Bell & My Info & Pass */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleLargeText}
              aria-pressed={largeText}
              aria-label={largeText ? 'Switch to standard text size' : 'Switch to larger easy-read text'}
              title={largeText ? 'Standard text size' : 'Larger text for easy reading'}
              className={`hidden min-[430px]:inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-2.5 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
                largeText
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                  : 'border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] hover:bg-[color:var(--wed-accent)]/12'
              }`}
            >
              Aa
            </button>

            <div className="hidden min-[430px]:block">
              <LocalePillSwitcher />
            </div>

            {!isMomentsViewer && (
              <button
                type="button"
                onClick={() => {
                  setHelpdeskOpen(false);
                  setInfoOpen(false);
                  setUpdatesOpen(true);
                }}
                aria-label={t('title_updates')}
                className="relative min-h-[44px] min-w-[44px] rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] inline-flex items-center justify-center cursor-pointer hover:bg-[color:var(--wed-accent)]/12 transition-colors"
              >
                <Bell className="w-4 h-4 text-[color:var(--wed-primary)]" />
                {guestUpdates.length > 0 && (
                  <span
                    aria-label={`${guestUpdates.length} ${t('label_updates_for_family')}`}
                    className={`absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9.5px] font-bold flex items-center justify-center weds-tabular ${
                      hasUrgentUpdate
                        ? 'bg-rose-600 text-white'
                        : 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                    }`}
                  >
                    {guestUpdates.length > 9 ? '9+' : guestUpdates.length}
                  </span>
                )}
              </button>
            )}

            {!isMomentsViewer && (
              <button
                type="button"
                onClick={openInfoDefault}
                className="relative min-h-[44px] px-3 sm:px-3.5 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-[color:var(--wed-accent)]/12 transition-colors"
              >
                <UserRound className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                <span className="hidden sm:inline">{t('btn_my_info_pass')}</span>
                <span className="sm:hidden">{t('btn_pass_short')}</span>
                {attentionDot && (
                  <span
                    aria-label="Action pending"
                    className="w-2 h-2 rounded-full bg-[color:var(--wed-primary)] shrink-0"
                  />
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-28 xl:pb-12">
        {children}
      </main>

      {/* Apple Floating Rounded Pill Mobile & Tablet Bottom Dock (< lg) */}
      {!isMomentsViewer && renderFloatingDock(false)}

      {/* Accessible-Everywhere Sheets */}
      <GuestUpdatesSheet
        open={updatesOpen}
        onClose={() => setUpdatesOpen(false)}
        slug={slug}
        venueTimezone={data?.wedding?.venueTimezone || 'Asia/Kolkata'}
        initialUpdates={guestUpdates}
      />

      <GuestHelpdeskSheet
        open={helpdeskOpen}
        onClose={() => setHelpdeskOpen(false)}
        slug={slug}
        host={host}
        data={data}
      />

      <GuestMyInfoSheet
        open={infoOpen}
        onClose={closeInfoSheet}
        slug={slug}
        host={host}
        weddingId={weddingId}
        data={data}
        reload={safeReload}
        initialSection={focusedSection}
      />
    </div>
  );
}
