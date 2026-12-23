'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Compass, VolumeX } from 'lucide-react';

export interface HudChapterDot {
  id: string;
  label: string;
  shortLabel?: string;
}

interface FloatingHudProps {
  visible: boolean;
  inFinale: boolean;
  isVerified: boolean;
  isPersonalized: boolean;
  householdRsvpStatus?: string | null;
  musicPlaying: boolean;
  isMuted: boolean;
  activeSectionId: string;
  chapters: HudChapterDot[];
  isHindi?: boolean;
  nightMode?: boolean;
  onToggleMusic: () => void;
  onRsvpClick: () => void;
  onJumpToChapter: (sectionId: string) => void;
}

export function FloatingHud({
  visible,
  inFinale,
  isVerified,
  isPersonalized,
  householdRsvpStatus,
  musicPlaying,
  isMuted,
  activeSectionId,
  chapters,
  isHindi = false,
  nightMode = false,
  onToggleMusic,
  onRsvpClick,
  onJumpToChapter,
}: FloatingHudProps) {
  const [expanded, setExpanded] = useState(false);
  const railRef = useRef<HTMLElement | null>(null);
  const pctTextRef = useRef<HTMLSpanElement | null>(null);

  const hasConfirmedRsvp = isVerified && householdRsvpStatus === 'attending';

  const rsvpPillText = hasConfirmedRsvp
    ? 'RSVP'
    : isVerified || isPersonalized
      ? isHindi
        ? 'मेरा RSVP'
        : 'My RSVP'
      : 'RSVP';

  // Direct DOM write via rAF + immutable initial viewport height so Android bottom bar toggles never jump %
  useEffect(() => {
    if (!visible || typeof window === 'undefined') return;
    let rafPending = false;
    let lockedWinWidth = window.innerWidth;
    let lockedWinHeight = window.innerHeight;
    const writePct = () => {
      rafPending = false;
      if (Math.abs(window.innerWidth - lockedWinWidth) > 2) {
        lockedWinWidth = window.innerWidth;
        lockedWinHeight = window.innerHeight;
      }
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - lockedWinHeight
      );
      const pct = Math.round(Math.min(1, Math.max(0, window.scrollY / maxScroll)) * 100);
      if (pctTextRef.current) {
        pctTextRef.current.textContent = `${String(pct).padStart(2, '0')}%`;
      }
    };
    const onScroll = () => {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(writePct);
    };
    const initRaf = window.requestAnimationFrame(writePct);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(initRaf);
      window.removeEventListener('scroll', onScroll);
    };
  }, [visible, inFinale, expanded]);

  useEffect(() => {
    if (!expanded) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (railRef.current && !railRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };

    const handleScroll = () => {
      setExpanded(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [expanded]);

  const handleMouseEnter = () => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches) {
      setExpanded(true);
    }
  };

  const handleMouseLeave = () => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches) {
      setExpanded(false);
    }
  };

  const handleChapterSelect = (chapterId: string) => {
    setExpanded(false);
    onJumpToChapter(chapterId);
  };

  const railVisibilityClass = !visible
    ? 'opacity-0 pointer-events-none -translate-x-2'
    : 'opacity-100 pointer-events-auto translate-x-0';

  const railSurfaceClass = nightMode
    ? 'bg-[#131D35]/88 border-[#C69749]/45 text-[#F6EBD5] shadow-[0_8px_24px_rgba(6,10,24,0.45)]'
    : 'bg-[#FAF6EE]/92 border-[#C69749]/40 text-[#5C4433] shadow-[0_8px_24px_rgba(46,20,2,0.12)]';

  // In Beat 10 Finale Hub when collapsed, tuck into a sleek top-left pill so Finale cards stay 100% centered
  const isFinaleChip = inFinale && !expanded;

  return (
    <>
      {/* Top-Right Floating HUD: Music Toggle + RSVP Pill ONLY */}
      <div
        data-rh-hud="top"
        className={`fixed top-3 right-3 z-[45] flex items-center gap-2 transition-all duration-300 ${
          visible
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 -translate-y-2 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={onToggleMusic}
          aria-label={isMuted || !musicPlaying ? 'Play wedding music' : 'Mute wedding music'}
          title={isMuted || !musicPlaying ? 'Play music' : 'Mute music'}
          className={`w-9 h-9 rounded-full flex items-center justify-center border shadow-[0_4px_16px_rgba(46,20,2,0.12)] transition ${
            nightMode
              ? 'bg-[#131D35]/88 border-[#C69749]/50 text-[#F6EBD5] hover:bg-[#1B2947]'
              : 'bg-[#FAF6EE]/94 border-[#C69749]/55 text-[#5C4433] hover:bg-[#FFFDF9]'
          }`}
        >
          {musicPlaying && !isMuted ? (
            <span className="flex items-end gap-[2px] h-3.5" aria-hidden="true">
              <span className="w-[2px] bg-[#8B1E24] dark:bg-[#E5C787] rounded-full animate-[rhWave_0.8s_ease-in-out_infinite]" style={{ height: '55%' }} />
              <span className="w-[2px] bg-[#C69749] rounded-full animate-[rhWave_0.65s_ease-in-out_0.15s_infinite]" style={{ height: '100%' }} />
              <span className="w-[2px] bg-[#8B1E24] dark:bg-[#E5C787] rounded-full animate-[rhWave_0.9s_ease-in-out_0.3s_infinite]" style={{ height: '70%' }} />
            </span>
          ) : (
            <VolumeX strokeWidth={1.5} className="w-4 h-4 opacity-80" />
          )}
        </button>

        <button
          type="button"
          onClick={onRsvpClick}
          data-rh-hud-rsvp="true"
          className={`h-9 px-4 rounded-full inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] border shadow-[0_6px_18px_rgba(92,22,26,0.28)] transition active:scale-95 ${
            hasConfirmedRsvp
              ? 'bg-[#FAF6EE]/96 border-[#C69749] text-[#5C4433] hover:bg-white'
              : 'bg-[#8B1E24] border-[#C69749]/75 text-[#FAF6EE] hover:bg-[#74161B]'
          }`}
        >
          {hasConfirmedRsvp && <Check strokeWidth={1.5} className="w-3.5 h-3.5 text-[#8B1E24]" />}
          <span>{rsvpPillText}</span>
        </button>
      </div>

      {/* Left-Edge Heritage Vertical Side Rail (tucks cleanly to top-left pill inside Finale Hub) */}
      {chapters.length > 0 && (
        <nav
          ref={railRef}
          aria-label="Wedding journey chapters"
          data-rh-side-rail="true"
          data-expanded={expanded ? 'true' : 'false'}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onClick={(e) => {
            if (!expanded) {
              e.stopPropagation();
              setExpanded(true);
            }
          }}
          className={`fixed z-[42] border transition-all duration-250 ease-out overflow-hidden ${
            isFinaleChip
              ? 'top-3 left-3 h-9 px-3 rounded-full flex items-center gap-1.5 cursor-pointer'
              : expanded
                ? `${inFinale ? 'top-14 left-3' : 'top-1/2 -translate-y-1/2 left-2.5'} w-[164px] rounded-2xl py-2.5 px-2`
                : 'top-1/2 -translate-y-1/2 left-2.5 w-[36px] sm:w-[40px] rounded-2xl py-2 px-1 cursor-pointer'
          } ${railSurfaceClass} ${railVisibilityClass}`}
        >
          {isFinaleChip ? (
            <>
              <Compass strokeWidth={1.5} className="w-3.5 h-3.5 text-[#8B1E24] shrink-0" />
              <span
                ref={pctTextRef}
                className="text-[10px] font-medium tracking-tight tabular-nums text-[#5C4433]"
              >
                100%
              </span>
            </>
          ) : (
            <>
              {/* Live Percentage Header */}
              <div
                className={`flex items-center border-b border-dashed border-[#C69749]/45 pb-1.5 mb-1.5 ${
                  expanded ? 'justify-between px-1.5' : 'justify-center'
                }`}
              >
                <span
                  ref={pctTextRef}
                  className={`text-[10px] font-medium tracking-tight tabular-nums ${
                    nightMode ? 'text-[#E5C787]' : 'text-[#5C4433]'
                  }`}
                >
                  00%
                </span>
                {expanded && (
                  <span
                    className={`rh-font-display text-[9px] uppercase tracking-[0.16em] ${
                      nightMode ? 'text-[#E5C787]/85' : 'text-[#8B1E24]'
                    }`}
                  >
                    JOURNEY
                  </span>
                )}
              </div>

              {/* Chapter Index Stack */}
              <div className="flex flex-col gap-0.5 max-h-[58svh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {chapters.map((ch, idx) => {
                  const isActive = ch.id === activeSectionId;
                  const isRsvpEntry =
                    ch.id === 'rh-finale' || (ch.shortLabel ?? '').toUpperCase() === 'RSVP';
                  const shortCode =
                    isRsvpEntry && !expanded ? 'RSVP' : String(idx + 1).padStart(2, '0');
                  const displayName = (ch.shortLabel || ch.label).toUpperCase();

                  const activePillClass = nightMode
                    ? 'bg-[#2E1402] text-[#E5C787] ring-1 ring-[#C69749]/75 shadow-sm'
                    : 'bg-[#8B1E24] text-[#FAF6EE] ring-1 ring-[#C69749]/60 shadow-sm';

                  const inactiveClass = nightMode
                    ? 'text-[#F6EBD5]/80 hover:bg-[#C69749]/15'
                    : 'text-[#5C4433]/85 hover:bg-[#C69749]/15';

                  return (
                    <button
                      key={ch.id}
                      type="button"
                      title={ch.label}
                      aria-label={`Jump to ${ch.label}`}
                      aria-current={isActive ? 'step' : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          !expanded &&
                          typeof window !== 'undefined' &&
                          !window.matchMedia?.('(hover: hover)').matches
                        ) {
                          setExpanded(true);
                          return;
                        }
                        handleChapterSelect(ch.id);
                      }}
                      className={`w-full rounded-lg transition-all duration-200 flex items-center ${
                        expanded ? 'px-1.5 py-1.5 gap-2 justify-start' : 'py-1 justify-center'
                      } ${isActive ? activePillClass : inactiveClass}`}
                    >
                      <span
                        className={`shrink-0 font-medium tabular-nums leading-none ${
                          isRsvpEntry && !expanded ? 'text-[7.5px] tracking-wider' : 'text-[9.5px]'
                        }`}
                      >
                        {shortCode}
                      </span>

                      {expanded && (
                        <>
                          <span
                            className={`w-1.5 h-1.5 rotate-45 shrink-0 ${
                              isActive
                                ? nightMode
                                  ? 'bg-[#E5C787]'
                                  : 'bg-[#FAF6EE]'
                                : 'bg-[#C69749]'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate text-[9.5px] font-medium tracking-[0.09em] uppercase text-left leading-none">
                            {displayName}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </nav>
      )}
    </>
  );
}
