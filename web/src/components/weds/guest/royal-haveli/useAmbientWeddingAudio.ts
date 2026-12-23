'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ROYAL_HAVELI_ASSETS } from './assets';

interface UseAmbientWeddingAudioOptions {
  audioUrl?: string;
}

/**
 * Reliable Royal Wedding Ambient Music engine:
 * - Supports custom backend `wedding.audioUrl` or built-in Raag Bhupali santoor/tanpura `.mp3`.
 * - Starts synchronously on the Beat 0 `Open Invitation` gesture with a smooth 1.2s fade-in.
 * - Includes gentle Web Audio drone harmonic fallback if `<audio>` fails in restricted environments.
 * - Pauses automatically on background tab / WhatsApp WebView hide and resumes when visible.
 */
export function useAmbientWeddingAudio(options?: UseAmbientWeddingAudioOptions) {
  const src = options?.audioUrl?.trim() || ROYAL_HAVELI_ASSETS.audio.ambient;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeRafRef = useRef<number>(0);
  const delayTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const webAudioCtxRef = useRef<AudioContext | null>(null);
  const webAudioMasterRef = useRef<GainNode | null>(null);

  const [hasStarted, setHasStarted] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const isMutedRef = useRef(isMuted);
  const hasStartedRef = useRef(hasStarted);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    hasStartedRef.current = hasStarted;
  }, [hasStarted]);

  const cancelFade = useCallback(() => {
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (fadeRafRef.current) {
      window.cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = 0;
    }
  }, []);

  const stopWebAudioFallback = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (webAudioCtxRef.current) {
      const ctx = webAudioCtxRef.current;
      webAudioCtxRef.current = null;
      webAudioMasterRef.current = null;
      void ctx.close().catch(() => {});
    }
  }, []);

  const startWebAudioFallback = useCallback(() => {
    if (typeof window === 'undefined' || !('AudioContext' in window)) return;
    try {
      stopWebAudioFallback();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 1.2);
      master.connect(ctx.destination);

      // Gentle low-pass filter for warm tanpura & santoor harmonics (never harsh)
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(860, ctx.currentTime);
      filter.connect(master);

      // Soft Sa-Pa tanpura drone
      [146.83, 220.0, 293.66].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        g.gain.setValueAtTime(idx === 0 ? 0.14 : 0.08, ctx.currentTime);
        osc.connect(g);
        g.connect(filter);
        osc.start();
      });

      const scale = [293.66, 369.99, 440.0, 493.88, 587.33];
      let step = 0;
      fallbackTimerRef.current = window.setInterval(() => {
        if (ctx.state !== 'running') return;
        const now = ctx.currentTime;
        const f = scale[step % scale.length];
        step += 1;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.12, now + 0.05);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
        osc.connect(env);
        env.connect(filter);
        osc.start(now);
        osc.stop(now + 2.3);
      }, 2400);

      webAudioCtxRef.current = ctx;
      webAudioMasterRef.current = master;
      setIsPlaying(true);
    } catch {
      // Safe no-op
    }
  }, [stopWebAudioFallback]);

  const fadeAudioTo = useCallback(
    (audio: HTMLAudioElement, targetVol: number, durationMs: number, onComplete?: () => void) => {
      cancelFade();
      const startVol = audio.volume;
      const startTs = performance.now();
      const step = (now: number) => {
        const elapsed = now - startTs;
        const t = Math.min(1, elapsed / durationMs);
        audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
        if (t < 1) {
          fadeRafRef.current = window.requestAnimationFrame(step);
        } else {
          fadeRafRef.current = 0;
          onComplete?.();
        }
      };
      fadeRafRef.current = window.requestAnimationFrame(step);
    },
    [cancelFade]
  );

  // Initialize HTMLAudioElement once (re-uses src updates gracefully)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const audio = new Audio(src);
    audio.loop = true;
    audio.preload = 'auto';
    audio.setAttribute('playsinline', 'true');
    audio.volume = 0;
    audioRef.current = audio;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    return () => {
      cancelFade();
      audio.pause();
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audioRef.current = null;
      stopWebAudioFallback();
    };
  }, [src, cancelFade, stopWebAudioFallback]);

  const playWithFade = useCallback(
    (delayMs = 0) => {
      const audio = audioRef.current;
      if (!audio) {
        startWebAudioFallback();
        return;
      }
      cancelFade();
      audio.muted = false;
      audio.volume = 0;
      const beginFade = () => {
        if (isMutedRef.current) return;
        setIsPlaying(true);
        if (delayMs > 0) {
          delayTimerRef.current = window.setTimeout(() => {
            delayTimerRef.current = null;
            if (isMutedRef.current || !audioRef.current) return;
            try {
              audioRef.current.currentTime = 0;
            } catch {
              // Ignore seek errors on streaming sources
            }
            fadeAudioTo(audioRef.current, 1, 1100);
          }, delayMs);
        } else {
          fadeAudioTo(audio, 1, 1100);
        }
      };

      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(beginFade).catch(() => {
          startWebAudioFallback();
        });
      } else {
        beginFade();
      }
    },
    [cancelFade, fadeAudioTo, startWebAudioFallback]
  );

  const pauseSmoothly = useCallback(() => {
    stopWebAudioFallback();
    const audio = audioRef.current;
    if (!audio) {
      setIsPlaying(false);
      return;
    }
    fadeAudioTo(audio, 0, 260, () => {
      audio.pause();
      setIsPlaying(false);
    });
  }, [fadeAudioTo, stopWebAudioFallback]);

  const startOnGesture = useCallback(() => {
    setHasStarted(true);
    hasStartedRef.current = true;
    setIsMuted(false);
    isMutedRef.current = false;
    // Unlock audio synchronously on tap, then wait ~1s until gates open & courtyard arrives before swelling in
    playWithFade(1000);
  }, [playWithFade]);

  const toggleMute = useCallback(() => {
    setHasStarted(true);
    hasStartedRef.current = true;
    const nextMuted = !isMutedRef.current;
    setIsMuted(nextMuted);
    isMutedRef.current = nextMuted;
    if (nextMuted) {
      pauseSmoothly();
    } else {
      playWithFade();
    }
  }, [pauseSmoothly, playWithFade]);

  // Background visibility guard (WhatsApp In-App Browser / iOS app switch)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisChange = () => {
      if (document.hidden) {
        pauseSmoothly();
      } else if (hasStartedRef.current && !isMutedRef.current) {
        playWithFade();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [pauseSmoothly, playWithFade]);

  return {
    hasStarted,
    isMuted,
    isPlaying,
    startOnGesture,
    toggleMute,
  };
}
