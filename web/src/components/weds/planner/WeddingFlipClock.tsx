'use client';

import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import styles from './WeddingFlipClock.module.css';

export interface WeddingFlipClockProps {
  wedding: any | null | undefined;
  isDarkMode: boolean;
  mode?: 'countdown' | 'live';
  className?: string;
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

interface ClockSnapshot {
  tiles: [string, string, string];
  units: [string, string, string];
  caption: string;
  isLive: boolean;
  ariaLabel: string;
}

function pad2(n: number): string {
  const clamped = Math.max(0, Math.floor(n));
  return clamped < 10 ? `0${clamped}` : String(clamped);
}

function resolveSafeTimeZone(raw?: string): string {
  const candidate = typeof raw === 'string' && raw.trim() ? raw.trim() : 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'Asia/Kolkata';
  }
}

function getZonedParts(ms: number, tz: string): ZonedParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));

  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = Number(p.value);
    }
  }
  return {
    year: map.year || 1970,
    month: map.month || 1,
    day: map.day || 1,
    hour: map.hour === 24 ? 0 : map.hour || 0,
    minute: map.minute || 0,
    second: map.second || 0,
  };
}

function zonedWallTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  tz: string
): number {
  const targetUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = targetUtc;
  for (let i = 0; i < 2; i++) {
    const p = getZonedParts(guess, tz);
    const observedUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    guess += targetUtc - observedUtc;
  }
  return guess;
}

function formatLocalizedDate(date: Date, tz: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-US', {
      timeZone: tz,
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

function computeClockSnapshot(
  wedding: any,
  nowMs: number,
  mode: 'countdown' | 'live',
  activeLocale: string,
  t: (key: any) => string
): ClockSnapshot {
  const tz = resolveSafeTimeZone(wedding?.venueTimezone || wedding?.timezone);
  const nowParts = getZonedParts(nowMs, tz);
  const nowDate = new Date(nowMs);
  const prefix = t('flip_clock_aria_prefix') || 'Wedding countdown clock';

  const uD = t('flip_clock_days_short') || 'D';
  const uH = t('flip_clock_hours_short') || 'H';
  const uM = t('flip_clock_mins_short') || 'M';
  const uS = t('flip_clock_secs_short') || 'S';

  if (mode === 'live') {
    const caption = formatLocalizedDate(nowDate, tz, activeLocale);
    const tiles: [string, string, string] = [
      pad2(nowParts.hour),
      pad2(nowParts.minute),
      pad2(nowParts.second),
    ];
    return {
      tiles,
      units: [uH, uM, uS],
      caption,
      isLive: true,
      ariaLabel: `${prefix}: ${caption}`,
    };
  }

  const rawStatus = String(wedding?.lifecycleStatus || wedding?.status || '').toLowerCase();
  const rawStart = wedding?.startDate ? new Date(wedding.startDate) : null;
  const startValid = rawStart !== null && !Number.isNaN(rawStart.getTime());
  const rawEnd = wedding?.endDate ? new Date(wedding.endDate) : null;
  const endValid = rawEnd !== null && !Number.isNaN(rawEnd.getTime());
  const completedLabel = t('countdown_completed') || 'Completed';

  if (rawStatus === 'post_wedding' || rawStatus === 'completed' || rawStatus === 'archived') {
    const dateRef = endValid ? rawEnd! : startValid ? rawStart! : null;
    const caption = dateRef
      ? `${completedLabel} · ${formatLocalizedDate(dateRef, tz, activeLocale)}`
      : completedLabel;
    return {
      tiles: ['00', '00', '00'],
      units: [uH, uM, uS],
      caption,
      isLive: false,
      ariaLabel: `${prefix}: ${caption}`,
    };
  }

  // Graceful fallback to live IST clock when startDate is missing/invalid (never NaN)
  if (!startValid) {
    const caption = formatLocalizedDate(nowDate, tz, activeLocale);
    return {
      tiles: [pad2(nowParts.hour), pad2(nowParts.minute), pad2(nowParts.second)],
      units: [uH, uM, uS],
      caption,
      isLive: false,
      ariaLabel: `${prefix}: ${caption}`,
    };
  }

  const sp = getZonedParts(rawStart!.getTime(), tz);
  const ep = endValid && rawEnd!.getTime() >= rawStart!.getTime()
    ? getZonedParts(rawEnd!.getTime(), tz)
    : sp;

  const startDayNum = Math.floor(Date.UTC(sp.year, sp.month - 1, sp.day) / 86_400_000);
  const endDayNum = Math.max(
    startDayNum,
    Math.floor(Date.UTC(ep.year, ep.month - 1, ep.day) / 86_400_000)
  );
  const todayDayNum = Math.floor(
    Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day) / 86_400_000
  );

  const startWallMs = zonedWallTimeToUtcMs(sp.year, sp.month, sp.day, 0, 0, 0, tz);
  const endWallMs = zonedWallTimeToUtcMs(ep.year, ep.month, ep.day, 23, 59, 59, tz) + 999;

  // 1. Upcoming (`nowMs < startWallMs`)
  if (nowMs < startWallMs) {
    const remSec = Math.max(0, Math.floor((startWallMs - nowMs) / 1000));
    const dateStr = formatLocalizedDate(rawStart!, tz, activeLocale);
    if (remSec >= 86_400) {
      const days = Math.floor(remSec / 86_400);
      const hours = Math.floor((remSec % 86_400) / 3600);
      const mins = Math.floor((remSec % 3600) / 60);
      const dStr = days >= 100 ? String(days) : pad2(days);
      return {
        tiles: [dStr, pad2(hours), pad2(mins)],
        units: [uD, uH, uM],
        caption: dateStr,
        isLive: false,
        ariaLabel: `${prefix}: ${days} ${t('flip_clock_days_short')}, ${dateStr}`,
      };
    }
    const hours = Math.floor(remSec / 3600);
    const mins = Math.floor((remSec % 3600) / 60);
    const secs = remSec % 60;
    return {
      tiles: [pad2(hours), pad2(mins), pad2(secs)],
      units: [uH, uM, uS],
      caption: dateStr,
      isLive: false,
      ariaLabel: `${prefix}: ${hours}h ${mins}m remaining, ${dateStr}`,
    };
  }

  // 2. Active / Live (`startWallMs <= nowMs <= endWallMs`)
  if (nowMs <= endWallMs) {
    const totalDays = Math.max(1, endDayNum - startDayNum + 1);
    const currentDay = Math.max(1, Math.min(totalDays, todayDayNum - startDayNum + 1));
    const caption =
      totalDays <= 1
        ? t('countdown_live_today') || 'Live today'
        : `${t('badge_live') || 'Live'} · ${(t('countdown_day_of') || 'Day {day} of {total}')
            .replace('{day}', String(currentDay))
            .replace('{total}', String(totalDays))}`;
    return {
      tiles: [pad2(nowParts.hour), pad2(nowParts.minute), pad2(nowParts.second)],
      units: [uH, uM, uS],
      caption,
      isLive: true,
      ariaLabel: `${prefix}: ${caption}`,
    };
  }

  // 3. Past / Completed (`nowMs > endWallMs`)
  const endDateRef = endValid ? rawEnd! : rawStart!;
  const caption = `${completedLabel} · ${formatLocalizedDate(endDateRef, tz, activeLocale)}`;
  return {
    tiles: ['00', '00', '00'],
    units: [uH, uM, uS],
    caption,
    isLive: false,
    ariaLabel: `${prefix}: ${caption}`,
  };
}

interface FlipDigitCardProps {
  value: string;
  resetKey: string;
  unitLabel: string;
}

const FlipDigitCard = memo<FlipDigitCardProps>(({ value, resetKey, unitLabel }) => {
  const [state, setState] = useState<{
    current: string;
    previous: string;
    flipSeq: number;
    isFlipping: boolean;
  }>(() => ({
    current: value,
    previous: value,
    flipSeq: 0,
    isFlipping: false,
  }));

  const prevResetKeyRef = useRef<string>(resetKey);
  const prevValueRef = useRef<string>(value);
  const flipSeqRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      prevValueRef.current = value;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setState({
        current: value,
        previous: value,
        flipSeq: 0,
        isFlipping: false,
      });
      return;
    }

    if (prevValueRef.current === value) return;
    const prevVal = prevValueRef.current;
    prevValueRef.current = value;
    flipSeqRef.current += 1;
    const nextSeq = flipSeqRef.current;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setState((cur) =>
        cur.flipSeq === nextSeq
          ? { ...cur, previous: cur.current, isFlipping: false }
          : cur
      );
    }, 590);

    setState({
      current: value,
      previous: prevVal,
      flipSeq: nextSeq,
      isFlipping: true,
    });
  }, [value, resetKey]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const currentCompact = state.current.length >= 3;
  const previousCompact = state.previous.length >= 3;
  const animKey = `${resetKey}-${state.flipSeq}`;

  return (
    <div className={styles.card}>
      {/* Static Top: new digit */}
      <div className={styles.halfTop}>
        <span className={`${styles.digitSpan} ${currentCompact ? styles.digitCompact : ''}`}>
          {state.current}
        </span>
      </div>

      {/* Static Bottom: previous digit while folding, commits to new on completion */}
      <div className={`${styles.halfBottom} ${state.isFlipping ? styles.reducedSwap : ''}`}>
        <span
          className={`${styles.digitSpan} ${
            (state.isFlipping ? previousCompact : currentCompact) ? styles.digitCompact : ''
          }`}
        >
          {state.isFlipping ? state.previous : state.current}
        </span>
      </div>

      {/* Animated Fold Flaps (only mounted while value transitions) */}
      {state.isFlipping && (
        <>
          <div key={`top-${animKey}`} className={styles.flapTop}>
            <span className={`${styles.digitSpan} ${previousCompact ? styles.digitCompact : ''}`}>
              {state.previous}
            </span>
          </div>
          <div key={`bot-${animKey}`} className={styles.flapBottom}>
            <span className={`${styles.digitSpan} ${currentCompact ? styles.digitCompact : ''}`}>
              {state.current}
            </span>
          </div>
        </>
      )}

      <span className={styles.unitTag} aria-hidden="true">
        {unitLabel}
      </span>
      <div className={styles.seam} aria-hidden="true" />
    </div>
  );
});
FlipDigitCard.displayName = 'FlipDigitCard';

export const WeddingFlipClock: React.FC<WeddingFlipClockProps> = ({
  wedding,
  isDarkMode,
  mode = 'countdown',
  className = '',
}) => {
  const { activeLocale, t } = useWeddingLocale();
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [resyncSeq, setResyncSeq] = useState<number>(0);

  const weddingKey = wedding?._id ? String(wedding._id) : '';
  const hasWedding = Boolean(wedding);

  useEffect(() => {
    if (typeof window === 'undefined' || !hasWedding) return;
    setNowMs(Date.now());

    let intervalId: number | null = null;
    const startTicker = () => {
      if (intervalId !== null || document.hidden) return;
      intervalId = window.setInterval(() => {
        if (!document.hidden) {
          setNowMs(Date.now());
        }
      }, 1000);
    };
    const stopTicker = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopTicker();
      } else {
        setNowMs(Date.now());
        setResyncSeq((s) => s + 1);
        startTicker();
      }
    };

    startTicker();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      stopTicker();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [hasWedding, weddingKey]);

  const resetKey = `${weddingKey || 'none'}:${mode}:${resyncSeq}`;

  const snapshot = useMemo(() => {
    if (!wedding || nowMs === null) return null;
    return computeClockSnapshot(wedding, nowMs, mode, activeLocale, t);
  }, [wedding, nowMs, mode, activeLocale, t]);

  if (!wedding || !snapshot) return null;

  return (
    <div
      role="timer"
      aria-live="off"
      aria-label={snapshot.ariaLabel}
      data-testid="dashboard-wedding-flip-clock"
      data-clock-polarity={isDarkMode ? 'light' : 'dark'}
      className={`${styles.bezel} ${isDarkMode ? styles.bezelLight : styles.bezelDark} ${className}`}
    >
      <div className={styles.tilesRow}>
        <FlipDigitCard
          key={`${resetKey}-0`}
          value={snapshot.tiles[0]}
          resetKey={resetKey}
          unitLabel={snapshot.units[0]}
        />
        <FlipDigitCard
          key={`${resetKey}-1`}
          value={snapshot.tiles[1]}
          resetKey={resetKey}
          unitLabel={snapshot.units[1]}
        />
        <FlipDigitCard
          key={`${resetKey}-2`}
          value={snapshot.tiles[2]}
          resetKey={resetKey}
          unitLabel={snapshot.units[2]}
        />
      </div>
      <div className={styles.dateLine} title={snapshot.caption}>
        {snapshot.isLive && <span className={styles.liveDot} aria-hidden="true" />}
        <span className="truncate">{snapshot.caption}</span>
      </div>
    </div>
  );
};
