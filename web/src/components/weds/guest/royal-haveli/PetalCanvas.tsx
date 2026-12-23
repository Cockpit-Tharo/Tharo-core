'use client';

import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { ROYAL_HAVELI_ASSETS } from './assets';

export interface PetalCanvasHandle {
  triggerPushpaVarsha: () => void;
}

interface PetalParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vr: number;
  wobblePhase: number;
  wobbleAmp: number;
  opacity: number;
  spriteIdx: number;
  isBurst: boolean;
}

/**
 * Lightweight 60fps Canvas Petal Overlay using sliced flower sprites.
 * Supports ambient drift + `triggerPushpaVarsha()` celebratory shower.
 */
export const PetalCanvas = forwardRef<
  PetalCanvasHandle,
  { active: boolean; subtleBehindFinale?: boolean }
>(function PetalCanvas({ active, subtleBehindFinale = false }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const spritesRef = useRef<HTMLImageElement[]>([]);
    const particlesRef = useRef<PetalParticle[]>([]);
    const reducedMotionRef = useRef(false);
    const safeRectsRef = useRef<Array<{ left: number; top: number; right: number; bottom: number }>>([]);
    const lastSafeMeasureRef = useRef(0);

    const spawnBurst = () => {
      if (reducedMotionRef.current) return;
      const canvas = canvasRef.current;
      const w = canvas ? canvas.clientWidth || window.innerWidth : window.innerWidth;
      const burstCount = w < 640 ? 34 : 52;
      for (let i = 0; i < burstCount; i++) {
        particlesRef.current.push({
          x: Math.random() * w,
          y: -20 - Math.random() * 140,
          vx: (Math.random() - 0.5) * 1.6,
          vy: 2.1 + Math.random() * 2.4,
          size: 16 + Math.random() * 16,
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.08,
          wobblePhase: Math.random() * Math.PI * 2,
          wobbleAmp: 0.7 + Math.random() * 1.2,
          opacity: 0.88 + Math.random() * 0.12,
          spriteIdx: i % ROYAL_HAVELI_ASSETS.particles.length,
          isBurst: true,
        });
      }
      // Keep pool safely bounded
      if (particlesRef.current.length > 90) {
        particlesRef.current = particlesRef.current.slice(-90);
      }
    };

    useImperativeHandle(ref, () => ({
      triggerPushpaVarsha: spawnBurst,
    }));

    useEffect(() => {
      if (typeof window === 'undefined') return;
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      reducedMotionRef.current = mql.matches;
      const onChange = () => {
        reducedMotionRef.current = mql.matches;
      };
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }, []);

    useEffect(() => {
      let mounted = true;
      const loaded: HTMLImageElement[] = [];
      ROYAL_HAVELI_ASSETS.particles.forEach((src) => {
        const img = new Image();
        img.src = src;
        loaded.push(img);
      });
      spritesRef.current = loaded;
      return () => {
        mounted = false;
        void mounted;
      };
    }, []);

    useEffect(() => {
      if (!active || typeof window === 'undefined') return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      let width = window.innerWidth;
      let height = window.innerHeight;
      const resize = () => {
        width = window.innerWidth;
        height = window.innerHeight;
        // Cap mobile canvas DPR to 1.0 to avoid 4x pixel fill overhead during mobile scroll
        const dpr = width < 768 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resize();
      window.addEventListener('resize', resize, { passive: true });

      const ambientCount = width < 640 ? 8 : 16;
      if (particlesRef.current.length === 0 && !reducedMotionRef.current) {
        for (let i = 0; i < ambientCount; i++) {
          particlesRef.current.push({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.45,
            vy: 0.6 + Math.random() * 0.8,
            size: 13 + Math.random() * 11,
            rotation: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.03,
            wobblePhase: Math.random() * Math.PI * 2,
            wobbleAmp: 0.4 + Math.random() * 0.7,
            opacity: 0.48 + Math.random() * 0.35,
            spriteIdx: i % ROYAL_HAVELI_ASSETS.particles.length,
            isBurst: false,
          });
        }
      }

      let rafId = 0;
      const SAFE_FEATHER_MARGIN_PX = 20;

      const refreshSafeRects = () => {
        const els = document.querySelectorAll('[data-rh-petal-safe]');
        const next: Array<{ left: number; top: number; right: number; bottom: number }> = [];
        els.forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.bottom >= 0 && r.top <= height) {
            next.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
          }
        });
        safeRectsRef.current = next;
      };
      refreshSafeRects();

      const tick = () => {
        if (document.hidden) {
          rafId = window.requestAnimationFrame(tick);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        const nowTs = performance.now();
        // Throttle DOM rect polling cleanly (skip entirely when petals sit behind Finale Hub)
        if (!subtleBehindFinale && nowTs - lastSafeMeasureRef.current > 450) {
          lastSafeMeasureRef.current = nowTs;
          refreshSafeRects();
        } else if (subtleBehindFinale && safeRectsRef.current.length > 0) {
          safeRectsRef.current = [];
        }

        if (!reducedMotionRef.current) {
          const nextPool: PetalParticle[] = [];
          for (const p of particlesRef.current) {
            p.wobblePhase += 0.028;
            p.x += p.vx + Math.sin(p.wobblePhase) * p.wobbleAmp;
            p.y += p.vy;
            p.rotation += p.vr;

            if (p.y > height + 36) {
              if (p.isBurst) continue; // drop expired burst particles
              p.y = -24;
              p.x = Math.random() * width;
            }
            nextPool.push(p);

            // Refinement #2: Smoothly feather petal alpha over 20px margin around `data-rh-petal-safe` rects
            let alphaFactor = 1;
            for (const r of safeRectsRef.current) {
              const dx = p.x < r.left ? r.left - p.x : p.x > r.right ? p.x - r.right : 0;
              const dy = p.y < r.top ? r.top - p.y : p.y > r.bottom ? p.y - r.bottom : 0;
              const dist = Math.hypot(dx, dy);
              if (dist <= 0) {
                alphaFactor = 0;
                break;
              }
              if (dist < SAFE_FEATHER_MARGIN_PX) {
                const t = dist / SAFE_FEATHER_MARGIN_PX;
                const smooth = t * t * (3 - 2 * t);
                if (smooth < alphaFactor) alphaFactor = smooth;
              }
            }
            if (alphaFactor <= 0.015) continue;

            const sprite = spritesRef.current[p.spriteIdx];
            if (sprite && sprite.complete && sprite.naturalWidth > 0) {
              ctx.save();
              ctx.globalAlpha = p.opacity * alphaFactor;
              ctx.translate(p.x, p.y);
              ctx.rotate(p.rotation);
              ctx.drawImage(sprite, -p.size / 2, -p.size / 2, p.size, p.size);
              ctx.restore();
            }
          }
          particlesRef.current = nextPool;
        }
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);

      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
      };
    }, [active]);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 w-full h-[100lvh] transition-opacity duration-500 ${
          subtleBehindFinale ? 'z-[1] opacity-20' : 'z-[25] opacity-100'
        }`}
      />
    );
  }
);
