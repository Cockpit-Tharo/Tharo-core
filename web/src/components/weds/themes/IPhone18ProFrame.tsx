'use client';

import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface IPhone18ProFrameProps {
  children: React.ReactNode;
  /** CSS style object passed directly to the inner OLED viewport (e.g. --wed-bg / --wed-ink variables) */
  screenStyle?: React.CSSProperties;
  /** Extra classes applied to the inner OLED viewport */
  screenClassName?: string;
  /** Outer wrapper max-width (defaults to 294px matching Figma 6204:9 439x916 proportions) */
  maxWidthClass?: string;
  /** Compact mode trims outer height for narrow right-split inspector drawers */
  compact?: boolean;
  /** Explicit status-bar ink color when not driven by CSS custom properties */
  statusTone?: 'auto' | 'light' | 'dark';
  /** Optional status bar / safe-area background utility class (e.g. bg-[#075e54] for WhatsApp) */
  statusBarClassName?: string;
}

/**
 * Exact Figma cornerSmoothing = 0.6 continuous superellipse (squircle) cubic-Bezier coefficients
 * extracted verbatim from node 6204:9 ("iPhone 18 Pro Glacier"):
 *   Aluminum (432x904, r=76), Rim+Shading (420x892, r=70), Bezel (416x888, r=68), Screen (402x874, r=63).
 */
const SQ_P = 1.6;
const SQ_C1 = 1.039947;
const SQ_C2 = 0.759921;
const SQ_P1 = 0.546009;
const SQ_C3 = 0.357847;
const SQ_C4 = 0.204867;
const SQ_P2 = 0.108993;

const f = (n: number) => n.toFixed(3);

/** Builds a closed Figma cornerSmoothing=0.6 squircle SVG path in absolute coordinates. */
function buildSquirclePath(x: number, y: number, w: number, h: number, radius: number): string {
  const safeW = Math.max(0, w);
  const safeH = Math.max(0, h);
  const maxR = Math.min(safeW / 2, safeH / 2) / SQ_P;
  const r = Math.max(0, Math.min(radius, maxR));

  const p = SQ_P * r;
  const c1 = SQ_C1 * r;
  const c2 = SQ_C2 * r;
  const p1 = SQ_P1 * r;
  const c3 = SQ_C3 * r;
  const c4 = SQ_C4 * r;
  const p2 = SQ_P2 * r;

  const rX = x + safeW;
  const bY = y + safeH;

  return [
    `M ${f(x + p)} ${f(y)}`,
    `H ${f(rX - p)}`,
    `C ${f(rX - c1)} ${f(y)} ${f(rX - c2)} ${f(y)} ${f(rX - p1)} ${f(y + p2)}`,
    `C ${f(rX - c3)} ${f(y + c4)} ${f(rX - c4)} ${f(y + c3)} ${f(rX - p2)} ${f(y + p1)}`,
    `C ${f(rX)} ${f(y + c2)} ${f(rX)} ${f(y + c1)} ${f(rX)} ${f(y + p)}`,
    `V ${f(bY - p)}`,
    `C ${f(rX)} ${f(bY - c1)} ${f(rX)} ${f(bY - c2)} ${f(rX - p2)} ${f(bY - p1)}`,
    `C ${f(rX - c4)} ${f(bY - c3)} ${f(rX - c3)} ${f(bY - c4)} ${f(rX - p1)} ${f(bY - p2)}`,
    `C ${f(rX - c2)} ${f(bY)} ${f(rX - c1)} ${f(bY)} ${f(rX - p)} ${f(bY)}`,
    `H ${f(x + p)}`,
    `C ${f(x + c1)} ${f(bY)} ${f(x + c2)} ${f(bY)} ${f(x + p1)} ${f(bY - p2)}`,
    `C ${f(x + c3)} ${f(bY - c4)} ${f(x + c4)} ${f(bY - c3)} ${f(x + p2)} ${f(bY - p1)}`,
    `C ${f(x)} ${f(bY - c2)} ${f(x)} ${f(bY - c1)} ${f(x)} ${f(bY - p)}`,
    `V ${f(y + p)}`,
    `C ${f(x)} ${f(y + c1)} ${f(x)} ${f(y + c2)} ${f(x + p2)} ${f(y + p1)}`,
    `C ${f(x + c4)} ${f(y + c3)} ${f(x + c3)} ${f(y + c4)} ${f(x + p1)} ${f(y + p2)}`,
    `C ${f(x + c2)} ${f(y)} ${f(x + c1)} ${f(y)} ${f(x + p)} ${f(y)}`,
    'Z',
  ].join(' ');
}

/** Normalized 0..1 objectBoundingBox squircle path for crisp OLED viewport clipping before/after resize. */
function buildUnitSquirclePath(w: number, h: number, radius: number): string {
  const safeW = Math.max(1, w);
  const safeH = Math.max(1, h);
  const maxR = Math.min(safeW / 2, safeH / 2) / SQ_P;
  const r = Math.max(0, Math.min(radius, maxR));

  const px = (SQ_P * r) / safeW;
  const c1x = (SQ_C1 * r) / safeW;
  const c2x = (SQ_C2 * r) / safeW;
  const p1x = (SQ_P1 * r) / safeW;
  const c3x = (SQ_C3 * r) / safeW;
  const c4x = (SQ_C4 * r) / safeW;
  const p2x = (SQ_P2 * r) / safeW;

  const py = (SQ_P * r) / safeH;
  const c1y = (SQ_C1 * r) / safeH;
  const c2y = (SQ_C2 * r) / safeH;
  const p1y = (SQ_P1 * r) / safeH;
  const c3y = (SQ_C3 * r) / safeH;
  const c4y = (SQ_C4 * r) / safeH;
  const p2y = (SQ_P2 * r) / safeH;

  const n = (v: number) => v.toFixed(5);

  return [
    `M ${n(px)} 0`,
    `H ${n(1 - px)}`,
    `C ${n(1 - c1x)} 0 ${n(1 - c2x)} 0 ${n(1 - p1x)} ${n(p2y)}`,
    `C ${n(1 - c3x)} ${n(c4y)} ${n(1 - c4x)} ${n(c3y)} ${n(1 - p2x)} ${n(p1y)}`,
    `C 1 ${n(c2y)} 1 ${n(c1y)} 1 ${n(py)}`,
    `V ${n(1 - py)}`,
    `C 1 ${n(1 - c1y)} 1 ${n(1 - c2y)} ${n(1 - p2x)} ${n(1 - p1y)}`,
    `C ${n(1 - c4x)} ${n(1 - c3y)} ${n(1 - c3x)} ${n(1 - c4y)} ${n(1 - p1x)} ${n(1 - p2y)}`,
    `C ${n(1 - c2x)} 1 ${n(1 - c1x)} 1 ${n(1 - px)} 1`,
    `H ${n(px)}`,
    `C ${n(c1x)} 1 ${n(c2x)} 1 ${n(p1x)} ${n(1 - p2y)}`,
    `C ${n(c3x)} ${n(1 - c4y)} ${n(c4x)} ${n(1 - c3y)} ${n(p2x)} ${n(1 - p1y)}`,
    `C 0 ${n(1 - c2y)} 0 ${n(1 - c1y)} 0 ${n(1 - py)}`,
    `V ${n(py)}`,
    `C 0 ${n(c1y)} 0 ${n(c2y)} ${n(p2x)} ${n(p1y)}`,
    `C ${n(c4x)} ${n(c3y)} ${n(c3x)} ${n(c4y)} ${n(p1x)} ${n(p2y)}`,
    `C ${n(c2x)} 0 ${n(c1x)} 0 ${n(px)} 0`,
    'Z',
  ].join(' ');
}

/**
 * Exact Figma node 6204:9 ("iPhone 18 Pro Glacier") hardware chassis:
 * - Source proportions: 440x916 symmetric outer canvas (432x904 Glacier Aluminum band, 402x874 OLED screen)
 * - True continuous cornerSmoothing=0.6 superellipse paths across Aluminum, Band Highlight, Rim, Bezel & Screen
 * - Brushed Glacier Aluminum multi-stop edge shading, 4 corner radial vignettes, 4 antenna breaks & top speaker cutout
 * - Side hardware keys (Action, Volume Up, Volume Down, Power) with exact vertical specular gradients & chamfer shading
 * - Proportional Dynamic Island (94/402 width, 36/402 height) with 5-layer TrueDepth sapphire camera optics
 * - Crisp iOS status bar (9:41, cellular bars, Wi-Fi, rounded capsule battery) + bottom Home Indicator
 * - Dynamic ResizeObserver geometry so both full previews and compact drawers keep razor-sharp concentric corners
 */
export function IPhone18ProFrame({
  children,
  screenStyle,
  screenClassName = '',
  maxWidthClass = 'max-w-[294px]',
  compact = false,
  statusTone = 'auto',
  statusBarClassName = '',
}: IPhone18ProFrameProps) {
  const reactId = useId();
  const uid = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
  const shellRef = useRef<HTMLDivElement>(null);

  const [shellSize, setShellSize] = useState<{ w: number; h: number }>(() =>
    compact ? { w: 288, h: 310 } : { w: 294, h: 628 }
  );

  // Measure unscaled CSS layout box via offsetWidth/offsetHeight (NEVER getBoundingClientRect),
  // because preview stages wrap this component in CSS `transform: scale(...)`.
  // useLayoutEffect runs before paint so the z-30 inner bezel seam never lags by a frame.
  useIsomorphicLayoutEffect(() => {
    const el = shellRef.current;
    if (!el) return;

    const measure = () => {
      const rawW = el.offsetWidth;
      const rawH = el.offsetHeight;
      if (rawW <= 0 || rawH <= 0) return;
      const nextW = Math.max(160, Math.round(rawW * 10) / 10);
      const nextH = Math.max(180, Math.round(rawH * 10) / 10);
      setShellSize((prev) =>
        Math.abs(prev.w - nextW) > 0.4 || Math.abs(prev.h - nextH) > 0.4
          ? { w: nextW, h: nextH }
          : prev
      );
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const statusInkColor =
    statusTone === 'light'
      ? '#ffffff'
      : statusTone === 'dark'
      ? '#0f172a'
      : (screenStyle as Record<string, string> | undefined)?.color || 'currentColor';

  // Scale factor anchored to Figma 6204:9 symmetric 440-unit outer width (Aluminum 4..436, Screen 19..421).
  const s = shellSize.w / 440;
  const screenPadX = Number((19 * s).toFixed(2));
  const screenPadY = Number((21 * s).toFixed(2));

  const geom = useMemo(() => {
    const w = shellSize.w;
    const h = shellSize.h;
    const scale = w / 440;

    const bodyX = 4 * scale;
    const bodyY = 6 * scale;
    const bodyW = Math.max(40, w - 8 * scale);
    const bodyH = Math.max(60, h - 12 * scale);

    const rimX = bodyX + 6 * scale;
    const rimY = bodyY + 6 * scale;
    const rimW = Math.max(30, bodyW - 12 * scale);
    const rimH = Math.max(50, bodyH - 12 * scale);

    const bezelX = bodyX + 8 * scale;
    const bezelY = bodyY + 8 * scale;
    const bezelW = Math.max(26, bodyW - 16 * scale);
    const bezelH = Math.max(46, bodyH - 16 * scale);

    const screenX = screenPadX;
    const screenY = screenPadY;
    const screenW = Math.max(20, w - 2 * screenPadX);
    const screenH = Math.max(40, h - 2 * screenPadY);

    // Clamp radii harmoniously on shorter compact frames so corners never flatten or kink.
    const rAluminum = Math.min(76 * scale, bodyW * 0.175, bodyH * 0.175);
    const rRim = Math.max(4, rAluminum - 6 * scale);
    const rBezel = Math.max(3, rAluminum - 8 * scale);
    const rScreen = Math.max(2, Math.min(63 * scale, rBezel - 5 * scale));

    // Exact Figma 6204:25 hardware button placement; gracefully fits straight side edge on compact frames.
    const isShort = bodyH < 440;
    const straightTop = bodyY + Math.min(rAluminum * 1.18, bodyH * 0.24);
    const btnW = 5 * scale;
    const btnR = Math.max(0.8, 1.6 * scale);
    const leftBtnX = 1 * scale;
    const rightBtnX = w - 6 * scale;

    const buttons = isShort
      ? [
          {
            id: 'action',
            x: leftBtnX,
            y: straightTop + 6 * scale,
            w: btnW,
            h: 26 * scale,
            side: 'left' as const,
            grad: `${uid}-btn-action`,
          },
          {
            id: 'vol-up',
            x: leftBtnX,
            y: straightTop + 44 * scale,
            w: btnW,
            h: 42 * scale,
            side: 'left' as const,
            grad: `${uid}-btn-vol`,
          },
          {
            id: 'vol-down',
            x: leftBtnX,
            y: straightTop + 96 * scale,
            w: btnW,
            h: 42 * scale,
            side: 'left' as const,
            grad: `${uid}-btn-vol`,
          },
          {
            id: 'power',
            x: rightBtnX,
            y: straightTop + 58 * scale,
            w: btnW,
            h: 66 * scale,
            side: 'right' as const,
            grad: `${uid}-btn-power`,
          },
        ]
      : [
          {
            id: 'action',
            x: leftBtnX,
            y: h * 0.2085,
            w: btnW,
            h: 42 * scale,
            side: 'left' as const,
            grad: `${uid}-btn-action`,
          },
          {
            id: 'vol-up',
            x: leftBtnX,
            y: h * 0.2882,
            w: btnW,
            h: 67.5 * scale,
            side: 'left' as const,
            grad: `${uid}-btn-vol`,
          },
          {
            id: 'vol-down',
            x: leftBtnX,
            y: h * 0.381,
            w: btnW,
            h: 67.5 * scale,
            side: 'left' as const,
            grad: `${uid}-btn-vol`,
          },
          {
            id: 'power',
            x: rightBtnX,
            y: h * 0.3133,
            w: btnW,
            h: 107 * scale,
            side: 'right' as const,
            grad: `${uid}-btn-power`,
          },
        ];

    // Speaker cutout centered along top inner Rim/Bezel lip (Figma 6204:44: w=178.85, h=4, y=12).
    const spkW = Math.min(178.85 * scale, rimW * 0.44);
    const spkH = Math.max(1.8, 4 * scale);
    const spkX = (w - spkW) / 2;
    const spkY = rimY;
    const spkPath = `M ${f(spkX + spkW)} ${f(spkY)} C ${f(spkX + spkW - 3.25 * scale)} ${f(
      spkY
    )} ${f(spkX + spkW - 6.46 * scale)} ${f(spkY + 0.68 * scale)} ${f(
      spkX + spkW - 9.42 * scale
    )} ${f(spkY + spkH * 0.5)} C ${f(spkX + spkW - 12.39 * scale)} ${f(
      spkY + spkH * 0.83
    )} ${f(spkX + spkW - 15.6 * scale)} ${f(spkY + spkH)} ${f(
      spkX + spkW - 18.85 * scale
    )} ${f(spkY + spkH)} H ${f(spkX + 18.85 * scale)} C ${f(
      spkX + 15.6 * scale
    )} ${f(spkY + spkH)} ${f(spkX + 12.39 * scale)} ${f(spkY + spkH * 0.83)} ${f(
      spkX + 9.42 * scale
    )} ${f(spkY + spkH * 0.5)} C ${f(spkX + 6.46 * scale)} ${f(
      spkY + 0.68 * scale
    )} ${f(spkX + 3.25 * scale)} ${f(spkY)} ${f(spkX)} ${f(spkY)} Z`;

    const antH = Math.max(3, 9 * scale);
    const antW = Math.max(2.5, 6 * scale);
    const antennaTopY = h * 0.107;
    const antennaBottomY = h * 0.8821;

    return {
      w,
      h,
      scale,
      bodyX,
      bodyY,
      bodyW,
      bodyH,
      rimX,
      rimY,
      rimW,
      rimH,
      bezelX,
      bezelY,
      bezelW,
      bezelH,
      screenX,
      screenY,
      screenW,
      screenH,
      aluminumPath: buildSquirclePath(bodyX, bodyY, bodyW, bodyH, rAluminum),
      rimPath: buildSquirclePath(rimX, rimY, rimW, rimH, rRim),
      bezelPath: buildSquirclePath(bezelX, bezelY, bezelW, bezelH, rBezel),
      screenPath: buildSquirclePath(screenX, screenY, screenW, screenH, rScreen),
      unitScreenPath: buildUnitSquirclePath(screenW, screenH, rScreen),
      buttons: buttons.map((b) => ({
        ...b,
        path: buildSquirclePath(b.x, b.y, b.w, b.h, btnR),
      })),
      spkPath,
      antW,
      antH,
      antennaTopY,
      antennaBottomY,
      showAntenna: !isShort,
      bandStrokeW: Math.max(2, 12 * scale),
      bandHighlightW: Math.max(1.5, 8 * scale),
      bandEdgeShadeW: Math.max(0.7, 1.6 * scale),
      screenBorderW: Math.max(1.05, 1.4 * scale),
    };
  }, [shellSize.w, shellSize.h, uid]);

  // Exact Figma Dynamic Island proportions (94x36 at top 14 on 402px screen).
  const islandW = Math.round(94 * s);
  const islandH = Math.round(36 * s);
  const lensOuterBox = Math.round(23 * s * 10) / 10;
  // Camera lens center sits 18.1 Figma units from pill right edge (267 - 248.9 = 18.1).
  const lensRightOffset = Number(((18.1 - 11.5) * s).toFixed(2));
  const statusPadTop = compact ? Math.max(6, Math.round(10 * s)) : Math.max(8, Math.round(14 * s));
  const statusPadBottom = compact ? 5 : 6;
  const statusSidePad = Math.max(14, Math.round(26 * s));

  return (
    <div className={`relative mx-auto w-full ${maxWidthClass} select-none`}>
      <div
        ref={shellRef}
        className="relative w-full box-border"
        style={{
          paddingLeft: `${screenPadX}px`,
          paddingRight: `${screenPadX}px`,
          paddingTop: `${screenPadY}px`,
          paddingBottom: `${screenPadY}px`,
        }}
      >
        {/* Hardware Chassis SVG — Exact Figma 6204:9 "iPhone 18 Pro Glacier" Layers */}
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${geom.w} ${geom.h}`}
          className="pointer-events-none absolute inset-0 w-full h-full z-0 [filter:drop-shadow(0_0_22px_rgba(15,23,42,0.21))_drop-shadow(0_3px_12px_rgba(15,23,42,0.16))] dark:[filter:drop-shadow(0_0_27px_rgba(0,0,0,0.76))_drop-shadow(0_3px_14px_rgba(0,0,0,0.56))]"
        >
          <defs>
            {/* Outer Aluminum Body Clip (strictly constrains band strokes & antenna lines) */}
            <clipPath id={`${uid}-al-clip`}>
              <path d={geom.aluminumPath} />
            </clipPath>

            {/* Inverse Rim Mask keeps Band Highlight gleaming strictly on the outer aluminum band */}
            <mask id={`${uid}-band-mask`}>
              <rect x="0" y="0" width={geom.w} height={geom.h} fill="white" />
              <path d={geom.rimPath} fill="black" />
            </mask>

            {/* Glacier Aluminum Vertical Gradient (aluminum.svg paint0_linear_0_64) */}
            <linearGradient
              id={`${uid}-al-grad`}
              x1={geom.w / 2}
              y1={geom.bodyY}
              x2={geom.w / 2}
              y2={geom.bodyY + geom.bodyH}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#747F90" />
              <stop offset="6%" stopColor="#7D8899" />
              <stop offset="60%" stopColor="#7D8899" />
              <stop offset="70%" stopColor="#798597" />
              <stop offset="80%" stopColor="#768294" />
              <stop offset="92%" stopColor="#6D7A8E" />
              <stop offset="100%" stopColor="#5B687C" />
            </linearGradient>

            {/* Corner Vignettes & Gravity Shading (corner_shading.svg) */}
            <radialGradient
              id={`${uid}-corner-tl`}
              cx="0"
              cy="0"
              r="1"
              gradientUnits="userSpaceOnUse"
              gradientTransform={`translate(${geom.bodyX - 6.25 * geom.scale} ${
                geom.bodyY - 10.02 * geom.scale
              }) rotate(90) scale(${110.76 * geom.scale} ${53.26 * geom.scale})`}
            >
              <stop stopColor="#1E2836" stopOpacity="0.32" />
              <stop offset="1" stopColor="#1E2836" stopOpacity="0" />
            </radialGradient>
            <radialGradient
              id={`${uid}-corner-tr`}
              cx="0"
              cy="0"
              r="1"
              gradientUnits="userSpaceOnUse"
              gradientTransform={`translate(${geom.bodyX + geom.bodyW - 12.16 * geom.scale} ${
                geom.bodyY + 6.26 * geom.scale
              }) rotate(90) scale(${90.73 * geom.scale} ${43.62 * geom.scale})`}
            >
              <stop stopColor="#1E2836" stopOpacity="0.28" />
              <stop offset="1" stopColor="#1E2836" stopOpacity="0" />
            </radialGradient>
            <radialGradient
              id={`${uid}-corner-br`}
              cx="0"
              cy="0"
              r="1"
              gradientUnits="userSpaceOnUse"
              gradientTransform={`matrix(${5.04 * geom.scale} ${83.58 * geom.scale} ${
                -40.18 * geom.scale
              } ${10.48 * geom.scale} ${geom.bodyX + geom.bodyW - 7 * geom.scale} ${
                geom.bodyY + geom.bodyH - 20 * geom.scale
              })`}
            >
              <stop stopColor="#1E2836" stopOpacity="0.3" />
              <stop offset="1" stopColor="#1E2836" stopOpacity="0" />
            </radialGradient>
            <radialGradient
              id={`${uid}-corner-bl`}
              cx="0"
              cy="0"
              r="1"
              gradientUnits="userSpaceOnUse"
              gradientTransform={`matrix(${9.03 * geom.scale} ${90.07 * geom.scale} ${
                -43.31 * geom.scale
              } ${18.79 * geom.scale} ${geom.bodyX - 1 * geom.scale} ${
                geom.bodyY + geom.bodyH - 20 * geom.scale
              })`}
            >
              <stop stopColor="#1E2836" stopOpacity="0.3" />
              <stop offset="1" stopColor="#1E2836" stopOpacity="0" />
            </radialGradient>
            <linearGradient
              id={`${uid}-bottom-shade`}
              x1={geom.w / 2}
              y1={geom.bodyY}
              x2={geom.w / 2}
              y2={geom.bodyY + geom.bodyH}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#000000" stopOpacity="0" />
              <stop offset="60%" stopColor="#000000" stopOpacity="0" />
              <stop offset="70%" stopColor="#000000" stopOpacity="0.039" />
              <stop offset="80%" stopColor="#000000" stopOpacity="0.077" />
              <stop offset="92%" stopColor="#000000" stopOpacity="0.154" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.157" />
            </linearGradient>

            {/* Hardware Button Vertical Specular Gradients (buttons.svg) */}
            <linearGradient id={`${uid}-btn-action`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#A1AEC1" />
              <stop offset="2.9%" stopColor="#A1AEC1" />
              <stop offset="5.2%" stopColor="#FFFFFF" />
              <stop offset="8.6%" stopColor="#FFFFFF" />
              <stop offset="11.9%" stopColor="#BCC8DD" />
              <stop offset="15.5%" stopColor="#A3AEC0" />
              <stop offset="86.9%" stopColor="#A3AEC0" />
              <stop offset="89%" stopColor="#79869B" />
              <stop offset="92.1%" stopColor="#E5F2FF" />
              <stop offset="94.8%" stopColor="#C3CED9" />
              <stop offset="96.7%" stopColor="#79869B" />
              <stop offset="100%" stopColor="#79869B" />
            </linearGradient>
            <linearGradient id={`${uid}-btn-vol`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#A1AEC1" />
              <stop offset="1.8%" stopColor="#A1AEC1" />
              <stop offset="3.3%" stopColor="#FFFFFF" />
              <stop offset="5.3%" stopColor="#FFFFFF" />
              <stop offset="7.4%" stopColor="#BCC8DD" />
              <stop offset="9.6%" stopColor="#A3AEC0" />
              <stop offset="91.9%" stopColor="#A3AEC0" />
              <stop offset="93.2%" stopColor="#79869B" />
              <stop offset="95.1%" stopColor="#E5F2FF" />
              <stop offset="96.7%" stopColor="#C3CED9" />
              <stop offset="97.9%" stopColor="#79869B" />
              <stop offset="100%" stopColor="#79869B" />
            </linearGradient>
            <linearGradient id={`${uid}-btn-power`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#A1AEC1" />
              <stop offset="1.1%" stopColor="#A1AEC1" />
              <stop offset="2.1%" stopColor="#FFFFFF" />
              <stop offset="3.4%" stopColor="#FFFFFF" />
              <stop offset="4.7%" stopColor="#BCC8DD" />
              <stop offset="6.1%" stopColor="#A3AEC0" />
              <stop offset="94.9%" stopColor="#A3AEC0" />
              <stop offset="95.7%" stopColor="#79869B" />
              <stop offset="96.9%" stopColor="#E5F2FF" />
              <stop offset="97.9%" stopColor="#C3CED9" />
              <stop offset="98.7%" stopColor="#79869B" />
              <stop offset="100%" stopColor="#79869B" />
            </linearGradient>

            {/* Antenna Break Metallic Gradients (6204:35..38) */}
            <linearGradient id={`${uid}-ant-lt`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#697287" />
              <stop offset="25%" stopColor="#949CB0" />
              <stop offset="53%" stopColor="#BAC2D5" />
              <stop offset="69%" stopColor="#CFD7E9" />
              <stop offset="81%" stopColor="#ADB4C6" />
              <stop offset="92%" stopColor="#575D6F" />
              <stop offset="100%" stopColor="#474C5F" />
            </linearGradient>
            <linearGradient id={`${uid}-ant-rt`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#494F61" />
              <stop offset="19%" stopColor="#AAB1C3" />
              <stop offset="28%" stopColor="#C7CFE1" />
              <stop offset="53%" stopColor="#ADB5C8" />
              <stop offset="75%" stopColor="#939BAF" />
              <stop offset="100%" stopColor="#6A7388" />
            </linearGradient>
            <linearGradient id={`${uid}-ant-lb`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#596378" />
              <stop offset="25%" stopColor="#727B90" />
              <stop offset="58%" stopColor="#939BAF" />
              <stop offset="75%" stopColor="#9FA7BA" />
              <stop offset="86%" stopColor="#5C6377" />
              <stop offset="100%" stopColor="#383E50" />
            </linearGradient>
            <linearGradient id={`${uid}-ant-rb`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#414759" />
              <stop offset="19%" stopColor="#99A1B4" />
              <stop offset="25%" stopColor="#ADB5C7" />
              <stop offset="58%" stopColor="#919AAE" />
              <stop offset="81%" stopColor="#798296" />
              <stop offset="100%" stopColor="#5D667B" />
            </linearGradient>

            {/* Lightweight Hardware Blur Filters (sRGB interpolation matches Figma 6204:9) */}
            <filter
              id={`${uid}-band-blur`}
              x="-4%"
              y="-2%"
              width="108%"
              height="104%"
              colorInterpolationFilters="sRGB"
            >
              <feGaussianBlur stdDeviation={Math.max(0.5, 1.5 * geom.scale)} />
            </filter>
            <filter
              id={`${uid}-edge-blur`}
              x="-2%"
              y="-1%"
              width="104%"
              height="102%"
              colorInterpolationFilters="sRGB"
            >
              <feGaussianBlur stdDeviation={Math.max(0.25, 0.5 * geom.scale)} />
            </filter>
            <filter
              id={`${uid}-rim-in`}
              x="-2%"
              y="-2%"
              width="104%"
              height="104%"
              colorInterpolationFilters="sRGB"
            >
              <feColorMatrix
                in="SourceAlpha"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 127 0"
                result="hardAlpha1"
              />
              <feOffset />
              <feGaussianBlur stdDeviation={Math.max(0.5, 1.5 * geom.scale)} />
              <feComposite in2="hardAlpha1" operator="arithmetic" k2="-1" k3="1" />
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0.564706  0 0 0 0 0.564706  0 0 0 0 0.564706  0 0 0 1 0"
              />
              <feBlend mode="normal" in2="SourceGraphic" result="rimHighlight" />
              <feColorMatrix
                in="SourceAlpha"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 127 0"
                result="hardAlpha2"
              />
              <feOffset />
              <feGaussianBlur stdDeviation={Math.max(0.2, 0.4 * geom.scale)} />
              <feComposite in2="hardAlpha2" operator="arithmetic" k2="-1" k3="1" />
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
              />
              <feBlend mode="normal" in2="rimHighlight" />
            </filter>
            <filter
              id={`${uid}-bezel-in`}
              x="-2%"
              y="-2%"
              width="104%"
              height="104%"
              colorInterpolationFilters="sRGB"
            >
              <feColorMatrix
                in="SourceAlpha"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 127 0"
                result="hardAlpha"
              />
              <feOffset />
              <feGaussianBlur stdDeviation={Math.max(0.8, 3 * geom.scale)} />
              <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1" />
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0.188235  0 0 0 0 0.188235  0 0 0 0 0.188235  0 0 0 1 0"
              />
              <feBlend mode="normal" in2="SourceGraphic" />
            </filter>
            <filter
              id={`${uid}-spk-fx`}
              x="-2%"
              y="-40%"
              width="104%"
              height="220%"
              colorInterpolationFilters="sRGB"
            >
              <feDropShadow
                dx="0"
                dy={0.75 * geom.scale}
                stdDeviation={0.45 * geom.scale}
                floodColor="#FFFFFF"
                floodOpacity="0.25"
              />
            </filter>

            {/* Normalized Screen Squircle ClipPath */}
            <clipPath id={`${uid}-screen-clip`} clipPathUnits="objectBoundingBox">
              <path d={geom.unitScreenPath} />
            </clipPath>
          </defs>

          {/* 1. Side Hardware Buttons (Action, Volume Up, Volume Down, Power) */}
          <g>
            {geom.buttons.map((b) => (
              <g key={b.id}>
                <path d={b.path} fill={`url(#${b.grad})`} />
                {/* Crisp outer metallic rim glint on exposed button edge */}
                <line
                  x1={b.side === 'left' ? b.x + 0.5 * geom.scale : b.x + b.w - 0.5 * geom.scale}
                  y1={b.y + 1.5 * geom.scale}
                  x2={b.side === 'left' ? b.x + 0.5 * geom.scale : b.x + b.w - 0.5 * geom.scale}
                  y2={b.y + b.h - 1.5 * geom.scale}
                  stroke="#E2EAF6"
                  strokeWidth={Math.max(0.4, 0.7 * geom.scale)}
                  strokeLinecap="round"
                  opacity="0.85"
                />
                {/* Recessed seam shadow where button meets aluminum band */}
                <line
                  x1={b.side === 'left' ? b.x + b.w - 1.5 * geom.scale : b.x + 1.5 * geom.scale}
                  y1={b.y + 0.5 * geom.scale}
                  x2={b.side === 'left' ? b.x + b.w - 1.5 * geom.scale : b.x + 1.5 * geom.scale}
                  y2={b.y + b.h - 0.5 * geom.scale}
                  stroke="#000000"
                  strokeWidth={Math.max(0.5, 0.9 * geom.scale)}
                  opacity="0.32"
                />
              </g>
            ))}
          </g>

          {/* 2. Brushed Glacier Aluminum Outer Chassis Band */}
          <g clipPath={`url(#${uid}-al-clip)`}>
            <path d={geom.aluminumPath} fill={`url(#${uid}-al-grad)`} />

            {/* 3. Specular Band Highlight (#FBFEFF icy sheen masked to outer band, then softly blurred) */}
            <g filter={`url(#${uid}-band-blur)`}>
              <path
                d={geom.rimPath}
                fill="none"
                stroke="#FBFEFF"
                strokeWidth={geom.bandHighlightW}
                mask={`url(#${uid}-band-mask)`}
              />
            </g>

            {/* 4. Subtle Outer-Band Chamfer Crease */}
            <path
              d={geom.rimPath}
              fill="none"
              stroke="#555E6C"
              strokeWidth={geom.bandEdgeShadeW}
              filter={`url(#${uid}-edge-blur)`}
            />

            {/* 5. 4-Corner Radial Shading + Bottom Gravity Darkening */}
            <path d={geom.aluminumPath} fill={`url(#${uid}-corner-tl)`} />
            <path d={geom.aluminumPath} fill={`url(#${uid}-corner-tr)`} />
            <path d={geom.aluminumPath} fill={`url(#${uid}-corner-br)`} />
            <path d={geom.aluminumPath} fill={`url(#${uid}-corner-bl)`} />
            <path d={geom.aluminumPath} fill={`url(#${uid}-bottom-shade)`} />

            {/* 6. Precision Antenna Lines on Left & Right Aluminum Band */}
            {geom.showAntenna && (
              <g>
                <rect
                  x={geom.bodyX}
                  y={geom.antennaTopY}
                  width={geom.antW}
                  height={geom.antH}
                  fill={`url(#${uid}-ant-lt)`}
                />
                <line
                  x1={geom.bodyX}
                  y1={geom.antennaTopY}
                  x2={geom.bodyX + geom.antW}
                  y2={geom.antennaTopY}
                  stroke="#9098A9"
                  strokeWidth="0.4"
                />
                <line
                  x1={geom.bodyX}
                  y1={geom.antennaTopY + geom.antH}
                  x2={geom.bodyX + geom.antW}
                  y2={geom.antennaTopY + geom.antH}
                  stroke="#9098A9"
                  strokeWidth="0.4"
                />

                <rect
                  x={geom.bodyX + geom.bodyW - geom.antW}
                  y={geom.antennaTopY}
                  width={geom.antW}
                  height={geom.antH}
                  fill={`url(#${uid}-ant-rt)`}
                />
                <line
                  x1={geom.bodyX + geom.bodyW - geom.antW}
                  y1={geom.antennaTopY}
                  x2={geom.bodyX + geom.bodyW}
                  y2={geom.antennaTopY}
                  stroke="#8C93A3"
                  strokeWidth="0.4"
                />
                <line
                  x1={geom.bodyX + geom.bodyW - geom.antW}
                  y1={geom.antennaTopY + geom.antH}
                  x2={geom.bodyX + geom.bodyW}
                  y2={geom.antennaTopY + geom.antH}
                  stroke="#8C93A3"
                  strokeWidth="0.4"
                />

                <rect
                  x={geom.bodyX}
                  y={geom.antennaBottomY}
                  width={geom.antW}
                  height={geom.antH}
                  fill={`url(#${uid}-ant-lb)`}
                />
                <line
                  x1={geom.bodyX}
                  y1={geom.antennaBottomY}
                  x2={geom.bodyX + geom.antW}
                  y2={geom.antennaBottomY}
                  stroke="#6D7586"
                  strokeWidth="0.4"
                />
                <line
                  x1={geom.bodyX}
                  y1={geom.antennaBottomY + geom.antH}
                  x2={geom.bodyX + geom.antW}
                  y2={geom.antennaBottomY + geom.antH}
                  stroke="#6D7586"
                  strokeWidth="0.4"
                />

                <rect
                  x={geom.bodyX + geom.bodyW - geom.antW}
                  y={geom.antennaBottomY}
                  width={geom.antW}
                  height={geom.antH}
                  fill={`url(#${uid}-ant-rb)`}
                />
                <line
                  x1={geom.bodyX + geom.bodyW - geom.antW}
                  y1={geom.antennaBottomY}
                  x2={geom.bodyX + geom.bodyW}
                  y2={geom.antennaBottomY}
                  stroke="#788090"
                  strokeWidth="0.4"
                />
                <line
                  x1={geom.bodyX + geom.bodyW - geom.antW}
                  y1={geom.antennaBottomY + geom.antH}
                  x2={geom.bodyX + geom.bodyW}
                  y2={geom.antennaBottomY + geom.antH}
                  stroke="#788090"
                  strokeWidth="0.4"
                />
              </g>
            )}

            {/* Outer hairline perimeter crispness */}
            <path
              d={geom.aluminumPath}
              fill="none"
              stroke="#475569"
              strokeWidth={Math.max(0.5, 0.8 * geom.scale)}
              opacity="0.45"
            />
          </g>

          {/* 7. Rim + Shading Step */}
          <path d={geom.rimPath} fill="#262626" filter={`url(#${uid}-rim-in)`} />

          {/* 8. Ceramic Shield Black Bezel */}
          <path d={geom.bezelPath} fill="#000000" filter={`url(#${uid}-bezel-in)`} />

          {/* 9. Top-Center Acoustic Speaker Cutout */}
          <path d={geom.spkPath} fill="#1F1F1F" filter={`url(#${uid}-spk-fx)`} />
        </svg>

        {/* Active Edge-to-Edge ProMotion OLED Display (Continuous Squircle Clipped) */}
        <div
          style={{
            ...screenStyle,
            clipPath: `url(#${uid}-screen-clip)`,
            WebkitClipPath: `url(#${uid}-screen-clip)`,
          }}
          className={`relative z-10 overflow-hidden flex flex-col justify-between transition-colors duration-300 ${
            compact ? 'min-h-[260px]' : 'min-h-[585px]'
          } ${screenClassName}`}
        >
          {/* iOS Status Bar + Exact Figma 6204:9 Dynamic Island (non-overlapping flex header) */}
          <div
            style={{
              color: statusInkColor,
              paddingTop: `${statusPadTop}px`,
              paddingBottom: `${statusPadBottom}px`,
              paddingLeft: `${statusSidePad}px`,
              paddingRight: `${statusSidePad}px`,
            }}
            className={`relative z-20 shrink-0 flex items-center justify-between text-[10.5px] font-semibold tracking-[-0.02em] tabular-nums leading-none ${statusBarClassName}`}
          >
            <span className="flex-1 text-left">9:41</span>

            {/* Dynamic Island Pill + 5-Layer TrueDepth Camera Optics */}
            <div
              aria-hidden="true"
              style={{
                width: `${islandW}px`,
                height: `${islandH}px`,
              }}
              className="relative mx-auto rounded-full bg-[#000000] shrink-0 flex items-center justify-end"
            >
              <svg
                width={lensOuterBox}
                height={lensOuterBox}
                viewBox="0 0 23 23"
                fill="none"
                style={{
                  right: `${lensRightOffset}px`,
                }}
                className="pointer-events-none absolute top-1/2 -translate-y-[48%]"
              >
                <defs>
                  <filter
                    id={`${uid}-lens-halo-f`}
                    x="-30%"
                    y="-30%"
                    width="160%"
                    height="160%"
                    colorInterpolationFilters="sRGB"
                  >
                    <feGaussianBlur stdDeviation="2" />
                  </filter>
                  <filter
                    id={`${uid}-lens-soft-f`}
                    x="-25%"
                    y="-25%"
                    width="150%"
                    height="150%"
                    colorInterpolationFilters="sRGB"
                  >
                    <feGaussianBlur stdDeviation="0.25" />
                  </filter>
                  <linearGradient id={`${uid}-lens-glint-g`} x1="11.5" y1="6.2" x2="11.5" y2="16.8" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#16404F" />
                    <stop offset="7%" stopColor="#043646" />
                    <stop offset="13%" stopColor="#01223C" stopOpacity="0.4" />
                    <stop offset="19%" stopColor="#0C1729" stopOpacity="0" />
                    <stop offset="100%" stopColor="#0C1729" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id={`${uid}-lens-glass-g`} x1="11.5" y1="8" x2="11.5" y2="15" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#4242A6" />
                    <stop offset="10%" stopColor="#323190" />
                    <stop offset="20%" stopColor="#1F1E69" />
                    <stop offset="30%" stopColor="#121253" />
                    <stop offset="40%" stopColor="#0C0C3D" />
                    <stop offset="47%" stopColor="#080823" />
                    <stop offset="53%" stopColor="#060B18" />
                    <stop offset="60%" stopColor="#0B1E33" />
                    <stop offset="70%" stopColor="#0E2948" />
                    <stop offset="80%" stopColor="#142C5A" />
                    <stop offset="87%" stopColor="#2B025E" />
                    <stop offset="93%" stopColor="#3B0173" />
                    <stop offset="100%" stopColor="#2A2551" />
                  </linearGradient>
                  <radialGradient id={`${uid}-lens-pupil-g`} cx="11.5" cy="11.5" r="2.7" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#050A16" />
                    <stop offset="55%" stopColor="#060B1A" stopOpacity="0.9" />
                    <stop offset="100%" stopColor="#080A20" stopOpacity="0" />
                  </radialGradient>
                </defs>
                {/* Layer 1: Lens halo */}
                <circle cx="11.5" cy="11.5" r="7.5" fill="#0B0F1A" filter={`url(#${uid}-lens-halo-f)`} />
                {/* Layer 2: Lens ring */}
                <circle cx="11.5" cy="11.5" r="4.8" stroke="#121622" strokeWidth="0.7" filter={`url(#${uid}-lens-soft-f)`} />
                {/* Layer 3: Lens glint */}
                <circle cx="11.5" cy="11.5" r="4.5" stroke={`url(#${uid}-lens-glint-g)`} strokeWidth="1.6" filter={`url(#${uid}-lens-soft-f)`} />
                {/* Layer 4: Multi-layer coated optical glass */}
                <circle cx="11.5" cy="11.5" r="3.5" fill={`url(#${uid}-lens-glass-g)`} filter={`url(#${uid}-lens-soft-f)`} />
                {/* Layer 5: Deep recessed pupil */}
                <circle cx="11.5" cy="11.5" r="2.7" fill={`url(#${uid}-lens-pupil-g)`} />
              </svg>
            </div>

            {/* iOS Cellular + Wi-Fi + Rounded Capsule Battery */}
            <div className="flex-1 flex items-center justify-end gap-[3.5px]">
              <svg width="13" height="9" viewBox="0 0 14 10" fill="currentColor" aria-hidden="true">
                <rect x="0.5" y="6.2" width="2.2" height="3.3" rx="0.9" />
                <rect x="3.9" y="4.4" width="2.2" height="5.1" rx="0.9" />
                <rect x="7.3" y="2.4" width="2.2" height="7.1" rx="0.9" />
                <rect x="10.7" y="0.5" width="2.2" height="9" rx="0.9" />
              </svg>
              <svg width="11.5" height="9" viewBox="0 0 13 10" fill="currentColor" aria-hidden="true">
                <path
                  d="M6.5 2.1C8.6 2.1 10.5 2.9 11.9 4.3C12.1 4.5 12.1 4.8 11.9 5L11.2 5.7C11 5.9 10.7 5.9 10.5 5.7C9.4 4.6 8 4 6.5 4C5 4 3.6 4.6 2.5 5.7C2.3 5.9 2 5.9 1.8 5.7L1.1 5C0.9 4.8 0.9 4.5 1.1 4.3C2.5 2.9 4.4 2.1 6.5 2.1Z"
                />
                <path
                  d="M6.5 5.1C7.8 5.1 9 5.6 9.8 6.5C10 6.7 10 7 9.8 7.2L9.1 7.9C8.9 8.1 8.6 8.1 8.4 7.9C7.9 7.4 7.2 7.1 6.5 7.1C5.8 7.1 5.1 7.4 4.6 7.9C4.4 8.1 4.1 8.1 3.9 7.9L3.2 7.2C3 7 3 6.7 3.2 6.5C4 5.6 5.2 5.1 6.5 5.1Z"
                />
                <circle cx="6.5" cy="8.9" r="1.1" />
              </svg>
              <svg width="19" height="9.5" viewBox="0 0 21 10.5" fill="none" aria-hidden="true">
                <rect
                  x="0.6"
                  y="0.6"
                  width="17.2"
                  height="9.3"
                  rx="2.9"
                  stroke="currentColor"
                  strokeWidth="1.05"
                  strokeOpacity="0.45"
                />
                <rect x="2.2" y="2.2" width="14" height="6.1" rx="1.6" fill="currentColor" />
                <path
                  d="M19.1 3.6C19.8 3.85 20.2 4.5 20.2 5.25C20.2 6 19.8 6.65 19.1 6.9V3.6Z"
                  fill="currentColor"
                  fillOpacity="0.45"
                />
              </svg>
            </div>
          </div>

          {/* Viewport Content Slot (scroll-contained, never obscured by status bar or Dynamic Island) */}
          <div className="flex-1 min-h-0 flex flex-col overscroll-contain">{children}</div>

          {/* Bottom iOS Home Indicator */}
          <div className="relative z-20 shrink-0 pt-[6px] pb-[5px] flex justify-center">
            <span
              aria-hidden="true"
              style={{ backgroundColor: statusInkColor, opacity: 0.28 }}
              className={`${compact ? 'w-[84px] h-[3px]' : 'w-[96px] h-[3.5px]'} rounded-full`}
            />
          </div>
        </div>

        {/* Crisp Inner Bezel Hairline Seam (eliminates bright-screen anti-alias fringes on curves) */}
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${geom.w} ${geom.h}`}
          className="pointer-events-none absolute inset-0 w-full h-full z-30"
        >
          <path
            d={geom.screenPath}
            fill="none"
            stroke="#000000"
            strokeWidth={geom.screenBorderW}
          />
        </svg>
      </div>
    </div>
  );
}
