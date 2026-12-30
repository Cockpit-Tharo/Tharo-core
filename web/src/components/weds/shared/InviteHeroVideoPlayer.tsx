'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';

export interface InviteHeroVideoPlayerProps {
  videoUrl: string;
  posterUrl?: string;
  hasAudio?: boolean;
  aspectRatio?: '9:16' | '4:5' | '16:9';
  autoPlay?: boolean;
  className?: string;
}

export const InviteHeroVideoPlayer: React.FC<InviteHeroVideoPlayerProps> = ({
  videoUrl,
  posterUrl,
  hasAudio = true,
  aspectRatio = '9:16',
  autoPlay = true,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [ended, setEnded] = useState(false);
  const [progress, setProgress] = useState(0);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);

  const aspectClass =
    aspectRatio === '16:9'
      ? 'aspect-video'
      : aspectRatio === '4:5'
      ? 'aspect-[4/5]'
      : 'aspect-[9/16]';

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !videoUrl) return;
    setEnded(false);
    setProgress(0);
    setNeedsTapToPlay(false);
    setIsMuted(true);
    el.muted = true;
    if (!autoPlay) return;

    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        setIsPlaying(true);
        setNeedsTapToPlay(false);
      }).catch(() => {
        setIsPlaying(false);
        setNeedsTapToPlay(true);
      });
    }
  }, [videoUrl, autoPlay]);

  const handleTogglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (ended) {
      el.currentTime = 0;
      setEnded(false);
      void el.play().then(() => {
        setIsPlaying(true);
        setNeedsTapToPlay(false);
      }).catch(() => setNeedsTapToPlay(true));
      return;
    }
    if (el.paused) {
      void el.play().then(() => {
        setIsPlaying(true);
        setNeedsTapToPlay(false);
      }).catch(() => setNeedsTapToPlay(true));
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }, [ended]);

  const handleToggleMute = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    const nextMuted = !el.muted;
    el.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && el.paused) {
      void el.play().then(() => {
        setIsPlaying(true);
        setNeedsTapToPlay(false);
      }).catch(() => {});
    }
  }, []);

  const handleScrub = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    const pct = Number(e.target.value);
    el.currentTime = (pct / 100) * el.duration;
    setProgress(pct);
    setEnded(false);
  }, []);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl bg-[#0d0e12] select-none ${aspectClass} ${className}`}
      onClick={handleTogglePlay}
      role="button"
      tabIndex={0}
      aria-label={isPlaying ? 'Pause invitation video' : 'Play invitation video'}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleTogglePlay();
        }
      }}
    >
      <video
        ref={videoRef}
        src={videoUrl}
        poster={posterUrl || undefined}
        muted={isMuted}
        playsInline
        preload="metadata"
        onPlay={() => {
          setIsPlaying(true);
          setEnded(false);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setEnded(true);
          setProgress(100);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setProgress(Math.min(100, Math.round((el.currentTime / el.duration) * 100)));
          }
        }}
        className="w-full h-full object-cover"
      />

      {hasAudio && (
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={isMuted ? 'Tap for Music' : 'Mute music'}
          className="absolute top-3 right-3 z-20 min-h-[44px] px-3.5 rounded-full bg-black/65 hover:bg-black/80 text-white text-xs font-semibold backdrop-blur-md inline-flex items-center gap-1.5 border border-white/20 cursor-pointer transition-colors"
        >
          {isMuted ? (
            <>
              <VolumeX className="w-4 h-4 shrink-0" />
              <span>Tap for Music</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 shrink-0" />
              <span>Mute</span>
            </>
          )}
        </button>
      )}

      {(needsTapToPlay || (!isPlaying && !ended)) && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/20">
          <div className="w-14 h-14 rounded-full bg-white/90 text-slate-950 shadow-lg flex items-center justify-center">
            <Play className="w-6 h-6 ml-0.5 fill-current" />
          </div>
        </div>
      )}

      {ended && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/45 text-white">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleTogglePlay();
            }}
            className="min-h-[44px] px-4 rounded-full bg-white/95 text-slate-950 text-xs font-semibold inline-flex items-center gap-2 shadow-lg cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Replay Invitation</span>
          </button>
        </div>
      )}

      <div
        className="absolute bottom-0 left-0 right-0 z-20 px-3 pt-6 pb-2.5 bg-gradient-to-t from-black/75 via-black/35 to-transparent flex items-center gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="min-w-[36px] min-h-[36px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
        </button>
        <input
          type="range"
          min={0}
          max={100}
          value={progress}
          onChange={handleScrub}
          aria-label="Seek video"
          className="flex-1 h-1 accent-white cursor-pointer"
        />
      </div>
    </div>
  );
};
