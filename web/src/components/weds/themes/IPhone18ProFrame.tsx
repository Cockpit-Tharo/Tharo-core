'use client';

import React from 'react';

interface IPhone18ProFrameProps {
  children: React.ReactNode;
  /** CSS style object passed directly to the inner OLED viewport (e.g. --wed-bg / --wed-ink variables) */
  screenStyle?: React.CSSProperties;
  /** Extra classes applied to the inner OLED viewport */
  screenClassName?: string;
  /** Outer wrapper max-width (defaults to 296px for realistic 19.5:9 Pro proportions) */
  maxWidthClass?: string;
  /** Compact mode trims outer height for narrow right-split inspector drawers */
  compact?: boolean;
  /** Explicit status-bar ink color when not driven by CSS custom properties */
  statusTone?: 'auto' | 'light' | 'dark';
  /** Optional status bar / safe-area background utility class (e.g. bg-[#075e54] for WhatsApp) */
  statusBarClassName?: string;
}

/**
 * Latest iPhone 18 Pro hardware chassis:
 * - Grade 5 Brushed Titanium metallic outer rim + side hardware pins (Action, Vol +/-, Power, Camera Control)
 * - Ultra-slim 4.5px uniform OLED bezel with strict concentric curvature (48px -> 44px -> 39px)
 * - Compact micro Dynamic Island with subtle sapphire TrueDepth optic + iOS 9:41 / 5G / Battery status bar
 * - Bottom Home Indicator bar floating cleanly inside the viewport
 */
export function IPhone18ProFrame({
  children,
  screenStyle,
  screenClassName = '',
  maxWidthClass = 'max-w-[296px]',
  compact = false,
  statusTone = 'auto',
  statusBarClassName = '',
}: IPhone18ProFrameProps) {
  const statusInkColor =
    statusTone === 'light'
      ? '#ffffff'
      : statusTone === 'dark'
      ? '#0f172a'
      : (screenStyle as Record<string, string> | undefined)?.color || 'currentColor';

  return (
    <div className={`relative mx-auto w-full ${maxWidthClass} select-none px-[3px]`}>
      {/* Left Side Titanium Hardware Pins: Action Button + Volume Up + Volume Down */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-[76px] w-[3px] h-[18px] rounded-l-[2px] bg-gradient-to-b from-[#6b7280] via-[#d1d5db] to-[#4b5563] shadow-xs"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-[106px] w-[3px] h-[30px] rounded-l-[2px] bg-gradient-to-b from-[#6b7280] via-[#d1d5db] to-[#4b5563] shadow-xs"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-[144px] w-[3px] h-[30px] rounded-l-[2px] bg-gradient-to-b from-[#6b7280] via-[#d1d5db] to-[#4b5563] shadow-xs"
      />

      {/* Right Side Titanium Hardware Pins: Power + Capacitive Camera Control */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-[118px] w-[3px] h-[42px] rounded-r-[2px] bg-gradient-to-b from-[#6b7280] via-[#d1d5db] to-[#4b5563] shadow-xs"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-[196px] w-[2.5px] h-[32px] rounded-r-[2px] bg-gradient-to-b from-[#3f4451] via-[#9ca3af] to-[#2e323d]"
      />

      {/* Grade 5 Titanium Outer Unibody Rim (R_outer = 46px) */}
      <div
        className="relative rounded-[46px] p-[2.5px] shadow-[0_24px_48px_-14px_rgba(15,23,42,0.42),0_4px_12px_-2px_rgba(15,23,42,0.22)]"
        style={{
          backgroundImage:
            'linear-gradient(142deg, #626773 0%, #2b2f38 26%, #181a20 55%, #3f4450 82%, #767b87 100%)',
        }}
      >
        {/* Ultra-Slim Uniform Black Ceramic Shield Bezel (R_bezel = 43.5px) */}
        <div className="rounded-[43.5px] bg-[#060709] p-[5px] ring-1 ring-inset ring-white/[0.12]">
          {/* Active Edge-to-Edge ProMotion OLED Display (R_screen = 38.5px) */}
          <div
            style={screenStyle}
            className={`relative rounded-[38.5px] overflow-hidden flex flex-col justify-between transition-colors duration-300 ${
              compact ? 'min-h-[260px]' : 'min-h-[505px]'
            } ${screenClassName}`}
          >
            {/* iOS Status Bar + Compact Micro Dynamic Island (iPhone 18 Pro) */}
            <div
              style={{ color: statusInkColor }}
              className={`relative z-20 shrink-0 flex items-center justify-between px-5 pt-2.5 pb-1.5 text-[10px] font-semibold tracking-tight tabular-nums ${statusBarClassName}`}
            >
              <span className="w-9 text-left leading-none">9:41</span>

              {/* Compact Under-Display Face ID + Micro Dynamic Island Pill */}
              <div
                aria-hidden="true"
                className="relative mx-auto flex items-center justify-end px-1.5 w-[64px] h-[17px] rounded-full bg-[#060709] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09)]"
              >
                <span className="w-[6px] h-[6px] rounded-full bg-[#131926] ring-1 ring-white/10 flex items-center justify-center">
                  <span className="w-[2.5px] h-[2.5px] rounded-full bg-[#38bdf8]/45" />
                </span>
              </div>

              {/* iOS 5G Signal + Wi-Fi + Battery */}
              <div className="w-11 flex items-center justify-end gap-1 leading-none">
                <svg width="13" height="9" viewBox="0 0 13 9" fill="currentColor" aria-hidden="true">
                  <rect x="0.5" y="6" width="2" height="3" rx="0.6" />
                  <rect x="3.5" y="4.2" width="2" height="4.8" rx="0.6" />
                  <rect x="6.5" y="2.2" width="2" height="6.8" rx="0.6" />
                  <rect x="9.5" y="0.4" width="2" height="8.6" rx="0.6" />
                </svg>
                <svg width="11" height="9" viewBox="0 0 12 9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
                  <path d="M1.2 3C4 0.8 8 0.8 10.8 3" />
                  <path d="M3.2 5.3C4.8 4 7.2 4 8.8 5.3" />
                  <circle cx="6" cy="7.6" r="0.9" fill="currentColor" stroke="none" />
                </svg>
                <span className="inline-flex items-center">
                  <span className="w-[15px] h-[8.5px] rounded-[2.5px] border border-current/70 p-[1px] inline-flex items-center">
                    <span className="w-full h-full rounded-[1px] bg-current" />
                  </span>
                  <span className="w-[1.5px] h-[3.5px] rounded-r-full bg-current/70 ml-[0.5px]" />
                </span>
              </div>
            </div>

            {/* Viewport Content */}
            <div className="flex-1 min-h-0 flex flex-col">{children}</div>

            {/* Bottom iOS Home Indicator */}
            <div className="relative z-20 shrink-0 pt-2 pb-1.5 flex justify-center">
              <span
                aria-hidden="true"
                style={{ backgroundColor: statusInkColor, opacity: 0.28 }}
                className="w-[88px] h-[3.5px] rounded-full"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
