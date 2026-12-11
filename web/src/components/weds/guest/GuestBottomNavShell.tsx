'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  Camera,
  Headphones,
  Home,
  MapPin,
  UserRound,
  WifiOff,
} from 'lucide-react';
import { buildWeddingHref } from '@/weds/lib/routing';
import { GuestHelpdeskSheet } from './GuestHelpdeskSheet';
import { GuestMyInfoFocusSection, GuestMyInfoSheet } from './GuestMyInfoSheet';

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
  const [previewSuffix, setPreviewSuffix] = useState('');
  const [helpdeskOpen, setHelpdeskOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [focusedSection, setFocusedSection] = useState<GuestMyInfoFocusSection>(null);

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

  const safeReload = reload || (async () => {});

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
                    <span className="hidden sm:inline">Offline</span>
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

          {/* Center Desktop 5-Slot Navigation (md+) */}
          {!isMomentsViewer && (
            <nav aria-label="Wedding navigation" className="hidden md:flex items-center gap-1">
              <Link
                href={homeHref}
                className={`px-3.5 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  activeTab === 'home'
                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                    : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                }`}
              >
                <Home className="w-4 h-4" />
                <span>Home</span>
              </Link>
              <Link
                href={scheduleHref}
                className={`px-3.5 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  activeTab === 'timetable'
                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                    : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                }`}
              >
                <CalendarDays className="w-4 h-4" />
                <span>Schedule</span>
              </Link>
              <button
                type="button"
                onClick={openHelpdesk}
                className="px-3.5 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 text-[color:var(--wed-primary)] bg-[color:var(--wed-primary)]/10 hover:bg-[color:var(--wed-primary)]/18 transition-colors cursor-pointer"
              >
                <Headphones className="w-4 h-4" />
                <span>Helpdesk</span>
              </button>
              <Link
                href={venueHref}
                className={`px-3.5 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  activeTab === 'venue'
                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                    : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                }`}
              >
                <MapPin className="w-4 h-4" />
                <span>Venue</span>
              </Link>
              <Link
                href={momentsHref}
                className={`px-3.5 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  activeTab === 'moments'
                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                    : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                }`}
              >
                <Camera className="w-4 h-4" />
                <span>Moments</span>
              </Link>
            </nav>
          )}

          {/* Right: Single "My Info & Pass" Action */}
          {!isMomentsViewer && (
            <button
              type="button"
              onClick={openInfoDefault}
              className="relative min-h-[40px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-[color:var(--wed-accent)]/12 transition-colors"
            >
              <UserRound className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
              <span>My Info &amp; Pass</span>
              {attentionDot && (
                <span
                  aria-label="Action pending"
                  className="w-2 h-2 rounded-full bg-[color:var(--wed-primary)] shrink-0"
                />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12">
        {children}
      </main>

      {/* 5-Slot Mobile Bottom Navigation Bar (< md) */}
      {!isMomentsViewer && (
        <nav
          aria-label="Mobile wedding navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[color:var(--wed-border-subtle)] backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]"
          style={{ backgroundColor: 'var(--wed-glass-bg)' }}
        >
          <div className="grid grid-cols-5 items-center min-h-[68px] px-1.5 py-1">
            {/* Slot 1: Home */}
            <Link
              href={homeHref}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                activeTab === 'home'
                  ? 'text-[color:var(--wed-primary)]'
                  : 'text-[color:var(--wed-muted-ink)]'
              }`}
            >
              <Home className="w-5 h-5" />
              <span>Home</span>
            </Link>

            {/* Slot 2: Schedule */}
            <Link
              href={scheduleHref}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                activeTab === 'timetable'
                  ? 'text-[color:var(--wed-primary)]'
                  : 'text-[color:var(--wed-muted-ink)]'
              }`}
            >
              <CalendarDays className="w-5 h-5" />
              <span>Schedule</span>
            </Link>

            {/* Slot 3: Center Elevated [Helpdesk] Concierge Button */}
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={openHelpdesk}
                aria-label="Open Helpdesk & Gate QR Pass"
                className="min-w-[56px] min-h-[48px] px-3 rounded-2xl bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] shadow-md flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer active:scale-95 transition-transform"
              >
                <Headphones className="w-4 h-4" />
                <span>Helpdesk</span>
              </button>
            </div>

            {/* Slot 4: Venue */}
            <Link
              href={venueHref}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                activeTab === 'venue'
                  ? 'text-[color:var(--wed-primary)]'
                  : 'text-[color:var(--wed-muted-ink)]'
              }`}
            >
              <MapPin className="w-5 h-5" />
              <span>Venue</span>
            </Link>

            {/* Slot 5: Moments */}
            <Link
              href={momentsHref}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                activeTab === 'moments'
                  ? 'text-[color:var(--wed-primary)]'
                  : 'text-[color:var(--wed-muted-ink)]'
              }`}
            >
              <Camera className="w-5 h-5" />
              <span>Moments</span>
            </Link>
          </div>
        </nav>
      )}

      {/* Accessible-Everywhere Sheets */}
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
