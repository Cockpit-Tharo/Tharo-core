'use client';

import React, { useId } from 'react';

interface PipoAIIconProps {
  className?: string;
  isRotated?: boolean;
}

/**
 * Pixel-exact, infinite-resolution (4K/Retina) vector mark for Pipo AI:
 * - Outer sphere: deep navy (#002066) -> royal indigo (#345ab2) -> bright periwinkle (#6894fa)
 * - 3 inner depth circles (inverted triangle): top-lit pearl white (#fdfdfd) -> soft silver (#c6c6c6)
 * - Closed state rests at 0°; opening sweeps smoothly 0° -> 90° -> 180° (1 dot top, light-to-dark sphere)
 * Uses React useId() so multiple simultaneous instances (Header + Pipo Drawer) never share gradient IDs.
 */
export const PipoAIIcon: React.FC<PipoAIIconProps> = ({
  className = 'w-4 h-4 shrink-0',
  isRotated = false
}) => {
  const uid = useId().replace(/:/g, '');
  const outerGradId = `pipo-orb-outer-${uid}`;
  const dotGradId = `pipo-orb-dot-${uid}`;

  return (
    <span
      className={`inline-flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="geometricPrecision"
        className="w-full h-full will-change-transform transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ transform: `rotate(${isRotated ? 180 : 0}deg)` }}
      >
        <defs>
          <linearGradient id={outerGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#002066" />
            <stop offset="16%" stopColor="#11327e" />
            <stop offset="35%" stopColor="#24489a" />
            <stop offset="50%" stopColor="#345ab2" />
            <stop offset="65%" stopColor="#446cc7" />
            <stop offset="84%" stopColor="#5782e5" />
            <stop offset="100%" stopColor="#6894fa" />
          </linearGradient>

          <linearGradient id={dotGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fdfdfd" />
            <stop offset="30%" stopColor="#eeeeee" />
            <stop offset="50%" stopColor="#e2e2e2" />
            <stop offset="75%" stopColor="#d4d4d4" />
            <stop offset="100%" stopColor="#c6c6c6" />
          </linearGradient>
        </defs>

        {/* Outer gradient sphere */}
        <circle cx="50" cy="50" r="49.5" fill={`url(#${outerGradId})`} />

        {/* Three symmetrically positioned pearl-silver depth circles */}
        <circle cx="37.5" cy="37.65" r="6.1" fill={`url(#${dotGradId})`} />
        <circle cx="62.5" cy="37.65" r="6.1" fill={`url(#${dotGradId})`} />
        <circle cx="50" cy="62.35" r="6.1" fill={`url(#${dotGradId})`} />
      </svg>
    </span>
  );
};

export default PipoAIIcon;
