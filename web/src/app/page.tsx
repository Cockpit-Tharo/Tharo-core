'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig } from 'framer-motion';
import { BranchProvider, useBranch } from '@/context/BranchContext';
import { IndustryVerticalId } from '@/config/verticals/types';
import { resolveVerticalFromHostname, isLocalDevHostname } from '@/lib/verticalHostConfig';
import { isWeddingSubdomainHost } from '@/weds/lib/routing';
import { SalonAppShell } from '@/components/layout/SalonAppShell';
import { WeddingAppShell } from '@/components/weds/shell/WeddingAppShell';

function HomeDispatcher() {
  const { activeVertical, setActiveVertical } = useBranch();
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isWeddingHostLocked, setIsWeddingHostLocked] = useState(false);
  const [bootstrapped, setBootstrapped] = useState(false);

  useEffect(() => {
    try {
      const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const urlTheme = params?.get('theme');
      const saved = urlTheme || localStorage.getItem('tharo_theme');
      if (saved !== 'light') {
        setIsDarkMode(true);
        document.documentElement.classList.add('dark');
      } else {
        setIsDarkMode(false);
        document.documentElement.classList.remove('dark');
      }

      if (typeof window !== 'undefined') {
        const urlVertical = params?.get('vertical') as IndustryVerticalId | null;
        const storedVertical = localStorage.getItem('tharo_active_vertical') as IndustryVerticalId | null;
        const storedTab = localStorage.getItem('tharo_active_tab');

        const isWedSubdomain = isWeddingSubdomainHost(window.location.host);
        const pathnamePlannerMatch = window.location.pathname.match(
          /^\/(?:weds\/)?([^/]+)\/planner(?:-live)?$/i
        );
        const isWedPlannerEntry =
          isWedSubdomain ||
          window.location.pathname === '/weds/planner' ||
          Boolean(pathnamePlannerMatch);

        if (isWedSubdomain) {
          setIsWeddingHostLocked(true);
        }

        const hostnameVertical = resolveVerticalFromHostname(window.location.hostname);
        let effectiveVertical: IndustryVerticalId = hostnameVertical || 'dental';
        if (isWedPlannerEntry) {
          effectiveVertical = 'wedding_os';
        } else if (
          urlVertical === 'developer_os' ||
          (!urlVertical && storedVertical === 'developer_os') ||
          (!urlVertical && !storedVertical && storedTab === 'developer_os')
        ) {
          effectiveVertical = 'developer_os';
        } else if (
          urlVertical === 'broker_os' ||
          (!urlVertical && storedVertical === 'broker_os') ||
          (!urlVertical && !storedVertical && storedTab === 'broker_os')
        ) {
          effectiveVertical = 'broker_os';
        } else if (
          urlVertical === 'salon' ||
          (!urlVertical && storedVertical === 'salon') ||
          (!urlVertical && !storedVertical && storedTab === 'salon')
        ) {
          effectiveVertical = 'salon';
        } else if (
          urlVertical === 'wedding_os' ||
          (!urlVertical && storedVertical === 'wedding_os') ||
          (!urlVertical && !storedVertical && storedTab === 'wedding_os')
        ) {
          effectiveVertical = 'wedding_os';
        } else if (
          urlVertical === 'real_estate' ||
          (!urlVertical && storedVertical === 'real_estate') ||
          (!urlVertical && !storedVertical && storedTab === 'real_estate')
        ) {
          effectiveVertical = 'real_estate';
        } else if (urlVertical === 'dental' || (!urlVertical && storedVertical === 'dental')) {
          effectiveVertical = 'dental';
        } else if (!urlVertical && !storedVertical && hostnameVertical) {
          effectiveVertical = hostnameVertical;
        }

        setActiveVertical(effectiveVertical);
      }
    } catch {
      // Safe fallback
    } finally {
      setBootstrapped(true);
    }
  }, [setActiveVertical]);

  const handleToggleTheme = useCallback(() => {
    const willBeDark = !isDarkMode;

    const applyTheme = () => {
      if (willBeDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      setIsDarkMode(willBeDark);
      try {
        localStorage.setItem('tharo_theme', willBeDark ? 'dark' : 'light');
      } catch {
        // Safe fallback
      }
    };

    const doc = document as any;
    const isMobile =
      typeof window !== 'undefined' &&
      (window.innerWidth < 1024 || window.matchMedia('(pointer: coarse)').matches);

    if (
      isMobile ||
      !doc.startViewTransition ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      applyTheme();
      return;
    }

    doc.startViewTransition(() => {
      applyTheme();
    });
  }, [isDarkMode]);

  const handleSelectVertical = useCallback(
    (vert: IndustryVerticalId) => {
      if (isWeddingHostLocked && vert !== 'wedding_os') {
        return;
      }
      if (
        typeof window !== 'undefined' &&
        !isLocalDevHostname(window.location.hostname) &&
        vert !== activeVertical
      ) {
        return;
      }

      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('tharo_active_vertical', vert);
          window.localStorage.setItem('tharo_active_tab', vert);
          const url = new URL(window.location.href);
          if (url.pathname.startsWith('/weds/')) {
            url.pathname = '/';
          }
          url.searchParams.set('vertical', vert);
          url.searchParams.delete('tab');
          if (vert !== 'wedding_os') {
            url.searchParams.delete('wedding');
            url.searchParams.delete('subtab');
          }
          window.history.replaceState({}, '', url.toString());
        }
      } catch {
        // Safe fallback
      }

      setActiveVertical(vert);
    },
    [activeVertical, isWeddingHostLocked, setActiveVertical]
  );

  if (!bootstrapped) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#f8fafc] dark:bg-[#0a0a0c] text-slate-600 dark:text-zinc-400">
        <div className="text-center space-y-3">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-sm font-semibold">
            T
          </div>
          <p className="text-[13px] font-medium">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (activeVertical === 'wedding_os') {
    return (
      <WeddingAppShell
        isDarkMode={isDarkMode}
        onToggleDarkMode={handleToggleTheme}
        onSelectVertical={handleSelectVertical}
        isWeddingHostLocked={isWeddingHostLocked}
      />
    );
  }

  return (
    <SalonAppShell
      isDarkMode={isDarkMode}
      onToggleDarkMode={handleToggleTheme}
      onSelectVertical={handleSelectVertical}
    />
  );
}

export default function Home() {
  return (
    <MotionConfig reducedMotion="user">
      <BranchProvider>
        <HomeDispatcher />
      </BranchProvider>
    </MotionConfig>
  );
}
