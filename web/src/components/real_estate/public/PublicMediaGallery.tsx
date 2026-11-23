'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Film, Grid, Globe, X } from 'lucide-react';
import { normalizeVideoEmbedUrl } from './publicFormatters';
import styles from './publicShowcase.module.css';

interface PublicMediaGalleryProps {
  title: string;
  photos: string[];
  videoWalkthroughUrl?: string;
  virtualTour360Url?: string;
}

const TAB_SPRING = { type: 'spring' as const, stiffness: 500, damping: 36 };

export const PublicMediaGallery: React.FC<PublicMediaGalleryProps> = ({
  title,
  photos,
  videoWalkthroughUrl,
  virtualTour360Url
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'photos' | 'video' | 'tour'>('photos');
  const [activeIndex, setActiveIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const videoEmbed = normalizeVideoEmbedUrl(videoWalkthroughUrl);
  const tourEmbed = normalizeVideoEmbedUrl(virtualTour360Url);

  const openModalAt = (tab: 'photos' | 'video' | 'tour', photoIdx = 0) => {
    setActiveTab(tab);
    setSlideDirection(1);
    setActiveIndex(photoIdx);
    setModalOpen(true);
  };

  const photoCount = photos.length;

  const stepPhoto = useCallback(
    (delta: 1 | -1) => {
      if (photoCount <= 1) return;
      setSlideDirection(delta);
      setActiveIndex((prev) => {
        if (delta > 0) return prev < photoCount - 1 ? prev + 1 : 0;
        return prev > 0 ? prev - 1 : photoCount - 1;
      });
    },
    [photoCount]
  );

  const selectPhotoIndex = (nextIdx: number) => {
    setSlideDirection(nextIdx >= activeIndex ? 1 : -1);
    setActiveIndex(nextIdx);
  };

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
      } else if (activeTab === 'photos' && photoCount > 1) {
        if (e.key === 'ArrowLeft') {
          stepPhoto(-1);
        } else if (e.key === 'ArrowRight') {
          stepPhoto(1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, activeTab, photoCount, stepPhoto]);

  useEffect(() => {
    if (!modalOpen || activeTab !== 'photos') return;
    thumbRefs.current[activeIndex]?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest'
    });
  }, [modalOpen, activeTab, activeIndex]);

  const modalTabs: Array<{ id: 'photos' | 'video' | 'tour'; label: string }> = [
    { id: 'photos', label: `Photos (${photoCount})` },
    ...(videoEmbed ? [{ id: 'video' as const, label: 'Video Walkthrough' }] : []),
    ...(tourEmbed ? [{ id: 'tour' as const, label: '360° Tour' }] : [])
  ];

  const handleTileKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openModalAt('photos', idx);
    }
  };

  const renderPhotoTile = (src: string, idx: number, alt: string, className: string) => (
    <div
      key={`${src}-${idx}`}
      role="button"
      tabIndex={0}
      aria-label={`Open ${alt} in gallery`}
      onClick={() => openModalAt('photos', idx)}
      onKeyDown={(e) => handleTileKeyDown(e, idx)}
      className={`${className} relative cursor-pointer group overflow-hidden focus-visible:outline-2 focus-visible:outline-white focus-visible:-outline-offset-2`}
    >
      <img
        src={src}
        alt={alt}
        className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.025]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-black/0 group-hover:bg-black/[0.08] transition-colors duration-300"
      />
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <section className="relative rounded-[20px] overflow-hidden ring-1 ring-black/[0.07] dark:ring-white/10 bg-[#F6F5F2] dark:bg-[#16161B]">
        {photoCount <= 1 && (
          <div className="h-[320px] sm:h-[420px] md:h-[470px]">
            {renderPhotoTile(photos[0], 0, title, 'w-full h-full')}
          </div>
        )}

        {photoCount === 2 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 h-[320px] sm:h-[420px] md:h-[460px]">
            {renderPhotoTile(photos[0], 0, `${title} photo 1`, 'w-full h-full')}
            {renderPhotoTile(photos[1], 1, `${title} photo 2`, 'hidden md:block w-full h-full')}
          </div>
        )}

        {photoCount === 3 && (
          <div className="grid grid-cols-1 md:grid-cols-4 md:grid-rows-2 gap-2 h-[320px] sm:h-[420px] md:h-[460px]">
            {renderPhotoTile(photos[0], 0, `${title} main view`, 'md:col-span-2 md:row-span-2')}
            {photos.slice(1, 3).map((src, idx) =>
              renderPhotoTile(src, idx + 1, `${title} photo ${idx + 2}`, 'hidden md:block md:col-span-2')
            )}
          </div>
        )}

        {photoCount === 4 && (
          <div className="grid grid-cols-1 md:grid-cols-4 md:grid-rows-2 gap-2 h-[320px] sm:h-[420px] md:h-[460px]">
            {renderPhotoTile(photos[0], 0, `${title} main view`, 'md:col-span-2 md:row-span-2')}
            {renderPhotoTile(photos[1], 1, `${title} photo 2`, 'hidden md:block md:col-span-2')}
            {photos.slice(2, 4).map((src, idx) =>
              renderPhotoTile(src, idx + 2, `${title} photo ${idx + 3}`, 'hidden md:block')
            )}
          </div>
        )}

        {photoCount >= 5 && (
          <div className="grid grid-cols-1 md:grid-cols-4 md:grid-rows-2 gap-2 h-[320px] sm:h-[420px] md:h-[480px]">
            {renderPhotoTile(photos[0], 0, `${title} main view`, 'md:col-span-2 md:row-span-2')}
            {photos.slice(1, 5).map((src, idx) =>
              renderPhotoTile(src, idx + 1, `${title} photo ${idx + 2}`, 'hidden md:block')
            )}
          </div>
        )}

        {/* Floating Smoked Clear Liquid Glass Media Controls (transform: none preserved) */}
        <div className="absolute bottom-4 right-4 flex flex-wrap items-center gap-2 z-10">
          {videoEmbed && (
            <button
              type="button"
              onClick={() => openModalAt('video')}
              className={`${styles.glassMediaControl} relative px-3.5 min-h-[36px] rounded-xl text-[13px] font-medium flex items-center gap-1.5 cursor-pointer`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Watch Video</span>
            </button>
          )}
          {tourEmbed && (
            <button
              type="button"
              onClick={() => openModalAt('tour')}
              className={`${styles.glassMediaControl} relative px-3.5 min-h-[36px] rounded-xl text-[13px] font-medium flex items-center gap-1.5 cursor-pointer`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>360° Tour</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openModalAt('photos', 0)}
            className={`${styles.glassMediaControl} relative px-3.5 min-h-[36px] rounded-xl text-[13px] font-medium flex items-center gap-2 cursor-pointer`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>{photoCount === 1 ? 'Inspect Photo' : `Show All ${photoCount} Photos`}</span>
          </button>
        </div>
      </section>

      {/* Fullscreen Media & Tour Lightbox */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/95 flex flex-col"
          >
            {/* Top Bar */}
            <div className="px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 text-white">
              <div className="text-[14px] font-medium truncate">
                {title}
                {activeTab === 'photos' && photoCount > 1 && (
                  <span className="ml-2.5 text-[#B5B0AA] tabular-nums">
                    {activeIndex + 1} / {photoCount}
                  </span>
                )}
              </div>

              {modalTabs.length > 1 && (
                <div className="inline-flex items-center p-1 rounded-xl bg-white/10 border border-white/15">
                  {modalTabs.map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className="relative px-3 min-h-[30px] rounded-lg text-[12.5px] font-medium cursor-pointer"
                      >
                        {active && (
                          <motion.span
                            layoutId="media-lightbox-tab"
                            transition={TAB_SPRING}
                            className="absolute inset-0 rounded-lg bg-white text-[#181715]"
                          />
                        )}
                        <span
                          className={`relative z-10 ${
                            active ? 'text-[#181715] font-semibold' : 'text-zinc-200'
                          }`}
                        >
                          {tab.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close media viewer"
                className={`${styles.glassOverlayChrome} relative w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body (click backdrop to close; swipe horizontally on touch) */}
            <div
              onClick={(e) => {
                if (e.target === e.currentTarget) setModalOpen(false);
              }}
              className="flex-1 relative flex items-center justify-center p-4 overflow-hidden"
            >
              {activeTab === 'photos' && (
                <>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.img
                      key={photos[activeIndex] || photos[0]}
                      src={photos[activeIndex] || photos[0]}
                      alt={`${title} image ${activeIndex + 1}`}
                      initial={{ opacity: 0, x: slideDirection * 28, scale: 0.99 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      exit={{ opacity: 0, x: slideDirection * -28, scale: 0.99 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      drag={photoCount > 1 ? 'x' : false}
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.18}
                      onDragEnd={(_, info) => {
                        if (info.offset.x < -55 || info.velocity.x < -400) {
                          stepPhoto(1);
                        } else if (info.offset.x > 55 || info.velocity.x > 400) {
                          stepPhoto(-1);
                        }
                      }}
                      className="max-h-[78vh] max-w-full object-contain rounded-xl select-none cursor-grab active:cursor-grabbing"
                    />
                  </AnimatePresence>
                  {photoCount > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => stepPhoto(-1)}
                        aria-label="Previous photo"
                        className={`${styles.glassOverlayChrome} absolute left-4 w-10 h-10 rounded-full flex items-center justify-center cursor-pointer`}
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepPhoto(1)}
                        aria-label="Next photo"
                        className={`${styles.glassOverlayChrome} absolute right-4 w-10 h-10 rounded-full flex items-center justify-center cursor-pointer`}
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </>
                  )}
                </>
              )}

              {activeTab === 'video' && videoEmbed && (
                <div className="w-full max-w-4xl aspect-video rounded-2xl overflow-hidden bg-black border border-white/15">
                  {videoEmbed.kind === 'video' ? (
                    <video src={videoEmbed.src} controls autoPlay className="w-full h-full object-contain" />
                  ) : (
                    <iframe
                      src={videoEmbed.src}
                      title={`${title} Video Walkthrough`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  )}
                </div>
              )}

              {activeTab === 'tour' && tourEmbed && (
                <div className="w-full max-w-5xl h-[75vh] rounded-2xl overflow-hidden bg-black border border-white/15">
                  <iframe
                    src={tourEmbed.src}
                    title={`${title} 360° Virtual Tour`}
                    allow="fullscreen; xr-spatial-tracking"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                </div>
              )}
            </div>

            {activeTab === 'photos' && photoCount > 1 && (
              <div className="p-3 bg-black/50 flex items-center justify-center gap-2 overflow-x-auto border-t border-white/10">
                {photos.map((photo, i) => (
                  <button
                    key={`${photo}-thumb-${i}`}
                    ref={(el) => {
                      thumbRefs.current[i] = el;
                    }}
                    type="button"
                    onClick={() => selectPhotoIndex(i)}
                    aria-label={`Select photo ${i + 1}`}
                    aria-current={activeIndex === i ? 'true' : undefined}
                    className={`w-14 h-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-opacity ${
                      activeIndex === i ? 'border-white opacity-100' : 'border-transparent opacity-55 hover:opacity-90'
                    }`}
                  >
                    <img src={photo} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
