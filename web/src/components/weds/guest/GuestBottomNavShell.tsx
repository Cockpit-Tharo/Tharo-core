'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  CalendarDays,
  Camera,
  Headphones,
  Home,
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

export type GuestTabKey = 'home' | 'timetable' | 'venue' | 'moments';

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
  children: React.ReactNode;
}

/**
 * Clutter-Free 5-Slot Luxury Guest Shell:
 * - Minimal Top Bar: Couple + Family on left, single "My Info & Pass" trigger on right
 * - Mobile (< md): 5-slot bottom bar `Home | Schedule | [Helpdesk] | Venue | Moments`
 * - Desktop (md+): Single-line frosted top nav with matching 5 slots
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
  const scheduleHref = `${buildWeddingHref(host, slug, 'timetable')}${previewSuffix}`;
  const venueHref = `${buildWeddingHref(host, slug, 'venue')}${previewSuffix}`;
  const momentsHref = `${buildWeddingHref(host, slug, 'moments')}${previewSuffix}`;

  const safeReload = reload || (async () => { });

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)]">
      {/* Minimal Frosted Top Bar */}
      <header
        className="sticky top-0 z-30 border-b border-[color:var(--wed-border-subtle)] backdrop-blur-md"
        style={{ backgroundColor: 'var(--wed-glass-bg)' }}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: Couple + Family Name */}
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="min-w-0">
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
            </div>
          </div>

          {/* Center Desktop 5-Slot Navigation (lg+ so iPad Portrait uses centered floating pill dock without top-bar crowding) */}
          {!isMomentsViewer && (
            <nav aria-label="Wedding navigation" className="hidden lg:flex items-center gap-1">
              <Link
                href={homeHref}
                className={`min-h-[44px] px-3.5 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${activeTab === 'home'
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                  : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                  }`}
              >
                <Home className="w-4 h-4" />
                <span>{t('nav_home')}</span>
              </Link>
              <Link
                href={scheduleHref}
                className={`min-h-[44px] px-3.5 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${activeTab === 'timetable'
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                  : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                  }`}
              >
                <CalendarDays className="w-4 h-4" />
                <span>{t('nav_timetable')}</span>
              </Link>
              <button
                type="button"
                onClick={openHelpdesk}
                className="min-h-[44px] px-3.5 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 text-[color:var(--wed-primary)] bg-[color:var(--wed-primary)]/10 hover:bg-[color:var(--wed-primary)]/18 transition-colors cursor-pointer"
              >
                <Headphones className="w-4 h-4" />
                <span>{t('nav_helpdesk')}</span>
              </button>
              <Link
                href={venueHref}
                className={`min-h-[44px] px-3.5 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${activeTab === 'venue'
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                  : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                  }`}
              >
                <MapPin className="w-4 h-4" />
                <span>{t('nav_venue')}</span>
              </Link>
              <Link
                href={momentsHref}
                className={`min-h-[44px] px-3.5 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${activeTab === 'moments'
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                  : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                  }`}
              >
                <Camera className="w-4 h-4" />
                <span>{t('nav_moments')}</span>
              </Link>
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
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-28 lg:pb-12">
        {children}
      </main>

      {/* Apple Floating Rounded Pill Mobile & Tablet Bottom Dock (< lg) */}
      {!isMomentsViewer && (
        <nav
          aria-label="Mobile wedding navigation"
          className="lg:hidden fixed left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-[440px] bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 rounded-full weds-floating-pill-dock px-1.5 py-1.5 select-none"
        >
          <div className="grid grid-cols-5 items-center gap-0.5">
            {/* Slot 1: Home */}
            <Link
              href={homeHref}
              className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-colors ${
                activeTab === 'home'
                  ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
                  : 'text-[color:var(--wed-muted-ink)]'
              }`}
            >
              <Home className="w-[19px] h-[19px]" />
              <span className="truncate max-w-full px-0.5">{t('nav_home')}</span>
            </Link>

            {/* Slot 2: Schedule */}
            <Link
              href={scheduleHref}
              className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-colors ${
                activeTab === 'timetable'
                  ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
                  : 'text-[color:var(--wed-muted-ink)]'
              }`}
            >
              <CalendarDays className="w-[19px] h-[19px]" />
              <span className="truncate max-w-full px-0.5">{t('nav_schedule_short')}</span>
            </Link>

            {/* Slot 3: Center Elevated [Helpdesk] Concierge Capsule */}
            <div className="flex items-center justify-center min-w-0">
              <button
                type="button"
                onClick={openHelpdesk}
                aria-label="Open Helpdesk & Gate QR Pass"
                className="w-full min-h-[48px] px-1.5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] shadow-md flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer active:scale-95 transition-transform"
              >
                <Headphones className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full">{t('nav_helpdesk_short')}</span>
              </button>
            </div>

            {/* Slot 4: Venue */}
            <Link
              href={venueHref}
              className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-colors ${
                activeTab === 'venue'
                  ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
                  : 'text-[color:var(--wed-muted-ink)]'
              }`}
            >
              <MapPin className="w-[19px] h-[19px]" />
              <span className="truncate max-w-full px-0.5">{t('nav_venue_short')}</span>
            </Link>

            {/* Slot 5: Moments */}
            <Link
              href={momentsHref}
              className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-colors ${
                activeTab === 'moments'
                  ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
                  : 'text-[color:var(--wed-muted-ink)]'
              }`}
            >
              <Camera className="w-[19px] h-[19px]" />
              <span className="truncate max-w-full px-0.5">{t('nav_moments_short')}</span>
            </Link>
          </div>
        </nav>
      )}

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
