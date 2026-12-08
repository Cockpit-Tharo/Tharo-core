'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Camera, Download, Home, MapPin, Sparkles, WifiOff } from 'lucide-react';
import { buildWeddingHref } from '@/weds/lib/routing';
import { LocalePillSwitcher } from '../LocalePillSwitcher';
import { useWeddingLocale } from '../WeddingLocaleProvider';

export type GuestTabKey = 'invite' | 'timetable' | 'my-stay' | 'moments';

interface GuestBottomNavShellProps {
  slug: string;
  host: string;
  activeTab: GuestTabKey;
  coupleLabel: string;
  isOffline: boolean;
  isPlannerDemoPreview?: boolean;
  role?: string | null;
  children: React.ReactNode;
}

/**
 * Locked 4-Tab Mobile App Shell (Invite | Timetable | My Stay | Moments).
 * Identical navigation order & thumb-reachable bottom bar across all 6 Shaadi themes
 * so older relatives never lose navigation muscle memory.
 */
export function GuestBottomNavShell({
  slug,
  host,
  activeTab,
  coupleLabel,
  isOffline,
  isPlannerDemoPreview,
  role,
  children,
}: GuestBottomNavShellProps) {
  const { t } = useWeddingLocale();
  const [installEvent, setInstallEvent] = useState<any>(null);
  const [dismissInstall, setDismissInstall] = useState(false);
  const [previewSuffix, setPreviewSuffix] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hhId = new URLSearchParams(window.location.search).get('householdId');
    if (hhId) {
      setPreviewSuffix(`?householdId=${encodeURIComponent(hhId)}`);
    }
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const isMomentsViewer = role === 'MOMENTS_VIEWER';

  const allTabs: Array<{ key: GuestTabKey; label: string; href: string; icon: React.ReactNode }> = [
    {
      key: 'invite',
      label: t('nav_invite'),
      href: buildWeddingHref(host, slug, ''),
      icon: <Sparkles className="w-5 h-5" />,
    },
    {
      key: 'timetable',
      label: t('nav_timetable'),
      href: `${buildWeddingHref(host, slug, 'timetable')}${previewSuffix}`,
      icon: <CalendarDays className="w-5 h-5" />,
    },
    {
      key: 'my-stay',
      label: t('nav_my_stay'),
      href: `${buildWeddingHref(host, slug, 'my-stay')}${previewSuffix}`,
      icon: <MapPin className="w-5 h-5" />,
    },
    {
      key: 'moments',
      label: t('nav_moments'),
      href: `${buildWeddingHref(host, slug, 'moments')}${previewSuffix}`,
      icon: <Camera className="w-5 h-5" />,
    },
  ];

  const tabs = isMomentsViewer
    ? allTabs.filter((tab) => tab.key === 'invite' || tab.key === 'moments')
    : allTabs;

  const handleInstallPwa = async () => {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice.catch(() => {});
    setInstallEvent(null);
    setDismissInstall(true);
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)]">
      {/* Top Celebration Header (Compact on Mobile, Spacious on Desktop) */}
      <header className="sticky top-0 z-30 border-b border-[color:var(--wed-accent)]/25 bg-[color:var(--wed-bg)]/95 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="weds-editorial-heading text-base sm:text-lg font-semibold truncate">
              {coupleLabel}
            </span>
            {isOffline && (
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-amber-500/15 text-amber-800 border border-amber-500/35 shrink-0">
                <WifiOff className="w-3 h-3" />
                <span className="hidden xs:inline">{t('label_offline_pill')}</span>
              </span>
            )}
            {isPlannerDemoPreview && (
              <span className="hidden sm:inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] shrink-0">
                {t('label_demo_preview')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {(role === 'HOST' || role === 'PLANNER') && (
              <Link
                href={buildWeddingHref(host, slug, role === 'PLANNER' ? 'planner-live' : 'host')}
                className="hidden sm:inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold border border-[color:var(--wed-primary)]/40 text-[color:var(--wed-primary)] hover:bg-[color:var(--wed-primary)]/10"
              >
                <Home className="w-3.5 h-3.5" />
                <span>{role === 'PLANNER' ? 'Planner View' : 'Host View'}</span>
              </Link>
            )}
            <LocalePillSwitcher />
          </div>
        </div>

        {/* Desktop Inline Tab Row (md+) */}
        <nav
          aria-label="Wedding sections"
          className="hidden md:flex max-w-4xl mx-auto px-6 pb-2.5 gap-2"
        >
          {tabs.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <Link
                key={tab.key}
                href={tab.href}
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)]'
                    : 'text-[color:var(--wed-ink)]/75 hover:bg-[color:var(--wed-surface)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Post-Login Offline Pass Prompt */}
      {installEvent && !dismissInstall && (
        <div className="max-w-4xl w-full mx-auto px-3.5 sm:px-6 pt-3">
          <div className="rounded-2xl px-4 py-3 bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm">
              <Download className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
              <span>Save Offline Wedding Pass to Home Screen for resort signal drops.</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleInstallPwa}
                className="px-3.5 py-1.5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] text-xs font-semibold cursor-pointer"
              >
                Save Pass
              </button>
              <button
                type="button"
                onClick={() => setDismissInstall(true)}
                className="px-2 py-1 text-xs text-[color:var(--wed-muted-ink)] cursor-pointer"
              >
                Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area (Generous bottom padding on mobile so locked tab bar never overlaps cards) */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-3.5 sm:px-6 pt-4 pb-24 md:pb-10">
        {children}
      </main>

      {/* Locked 4-Tab Mobile Bottom App Navigation (< md) */}
      <nav
        aria-label="Mobile wedding navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-bg)]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div
          className={`grid h-16 ${
            tabs.length === 2 ? 'grid-cols-2' : 'grid-cols-4'
          }`}
        >
          {tabs.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <Link
                key={tab.key}
                href={tab.href}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'text-[color:var(--wed-primary)]'
                    : 'text-[color:var(--wed-muted-ink)]'
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-full ${
                    active ? 'bg-[color:var(--wed-primary)]/12' : ''
                  }`}
                >
                  {tab.icon}
                </span>
                <span className="leading-none truncate max-w-[82px]">{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
