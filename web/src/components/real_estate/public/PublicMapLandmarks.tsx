'use client';

import React, { useMemo, useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Building2,
  Car,
  Clock,
  ExternalLink,
  Heart,
  MapPin,
  Navigation,
  Sparkles
} from 'lucide-react';
import { IProximityItem, RealEstateProject } from '@/types/realEstate';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsEmbedUrl
} from './publicFormatters';
import { PublicMobileAccordion } from './PublicMobileAccordion';
import styles from './publicShowcase.module.css';

interface PublicMapLandmarksProps {
  project: RealEstateProject;
  locationLabel?: string;
}

const TAB_SPRING = { type: 'spring' as const, stiffness: 500, damping: 36 };

export const PublicMapLandmarks: React.FC<PublicMapLandmarksProps> = ({
  project,
  locationLabel
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const landmarks = useMemo(
    () =>
      (project.proximityMatrix || []).filter(
        (item) => item && item.name?.trim() && item.distance?.trim()
      ),
    [project.proximityMatrix]
  );

  const categories = useMemo(() => {
    const unique = Array.from(new Set(landmarks.map((l) => l.category)));
    return unique.length > 1 ? ['All', ...unique] : [];
  }, [landmarks]);

  const filteredLandmarks = useMemo(() => {
    if (selectedCategory === 'All') return landmarks;
    return landmarks.filter((l) => l.category === selectedCategory);
  }, [landmarks, selectedCategory]);

  const addressParts = [locationLabel || project.location, project.city];
  const mapEmbedUrl = buildGoogleMapsEmbedUrl(project.locationCoordinates, addressParts);
  const directionsUrl = buildGoogleMapsDirectionsUrl(project.locationCoordinates, addressParts);

  const renderCategoryIcon = (cat: IProximityItem['category']) => {
    switch (cat) {
      case 'Transit':
        return <Clock className="w-4 h-4" />;
      case 'Airport':
        return <Navigation className="w-4 h-4" />;
      case 'Highway':
        return <Car className="w-4 h-4" />;
      case 'Healthcare':
        return <Heart className="w-4 h-4" />;
      case 'Business':
        return <Building2 className="w-4 h-4" />;
      case 'Leisure':
        return <Sparkles className="w-4 h-4" />;
      default:
        return <MapPin className="w-4 h-4" />;
    }
  };

  const locationSubtitle = addressParts.filter(Boolean).join(', ');
  const mapSummary = [
    locationSubtitle,
    landmarks.length > 0 ? `${landmarks.length} nearby landmarks` : null
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <MotionConfig reducedMotion="user">
      <PublicMobileAccordion
        title="Where you'll be"
        subtitle={locationSubtitle}
        summary={mapSummary}
        defaultOpenMobile={false}
        headerAction={
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.tactileButton} px-4 min-h-[38px] rounded-xl bg-[#F6F5F2] dark:bg-[#16161B] hover:bg-[#ECEAE5] dark:hover:bg-[#1E1F26] text-[13.5px] font-medium text-[#181715] dark:text-[#F5F4F2] inline-flex items-center gap-1.5`}
          >
            <span>Open in Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        }
      >
        <div className="space-y-5">

        {/* Embedded Google Map */}
        <div className="rounded-[20px] overflow-hidden ring-1 ring-black/[0.07] dark:ring-white/10 bg-[#F6F5F2] dark:bg-[#16161B]">
          <iframe
            src={mapEmbedUrl}
            title={`Map of ${project.name}`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="w-full h-[340px] sm:h-[400px] border-0"
          />
        </div>

        {/* Nearest Landmarks List */}
        {landmarks.length > 0 && (
          <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-[16px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
                Nearest Landmarks
              </h3>
              {categories.length > 0 && (
                <div className="flex flex-wrap items-center gap-5 text-[13.5px] border-b border-black/[0.07] dark:border-white/[0.08]">
                  {categories.map((cat) => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`relative pb-2.5 font-medium transition-colors cursor-pointer ${
                          active
                            ? 'text-[#181715] dark:text-[#F5F4F2] font-semibold'
                            : 'text-[#4A4642] dark:text-[#B5B0AA] hover:text-[#181715] dark:hover:text-[#F5F4F2]'
                        }`}
                      >
                        {cat}
                        {active && (
                          <motion.span
                            layoutId="landmark-cat-underline"
                            transition={TAB_SPRING}
                            className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-[#C8410B] dark:bg-[#FB923C]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredLandmarks.map((item, idx) => {
                const landmarkUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  [item.name, project.location, project.city].filter(Boolean).join(', ')
                )}`;
                return (
                  <motion.a
                    key={`${item.category}-${item.name}-${idx}`}
                    href={landmarkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    layout="position"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.2,
                      delay: Math.min(idx * 0.02, 0.12),
                      ease: [0.22, 1, 0.36, 1]
                    }}
                    className={`${styles.interactiveCard} ${styles.tactileButton} group p-4 rounded-2xl bg-[#F6F5F2] dark:bg-[#16161B] hover:bg-[#ECEAE5] dark:hover:bg-[#1E1F26] border border-transparent hover:border-black/[0.07] dark:hover:border-white/[0.08] flex items-center justify-between gap-3`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#1E1F26] shadow-[0_1px_3px_rgba(24,23,21,0.06)] flex items-center justify-center shrink-0 text-[#181715] dark:text-[#F5F4F2]">
                        {renderCategoryIcon(item.category)}
                      </div>
                      <div className="min-w-0">
                        <span className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] block">
                          {item.category}
                        </span>
                        <span className="font-semibold text-[14px] text-[#181715] dark:text-[#F5F4F2] truncate block">
                          {item.name}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 text-[13px] font-medium text-[#4A4642] dark:text-[#B5B0AA] tabular-nums">
                      <span>{item.distance}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150" />
                    </div>
                  </motion.a>
                );
              })}
            </div>
          </div>
        )}

        {project.neighborhoodProfile && (
          <p className="text-[14.5px] text-[#4A4642] dark:text-[#D4D4D8] leading-[1.65]">
            {project.neighborhoodProfile}
          </p>
        )}
        </div>
      </PublicMobileAccordion>
    </MotionConfig>
  );
};
