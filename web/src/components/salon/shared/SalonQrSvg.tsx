'use client';

import React, { useMemo } from 'react';
import { generateQrMatrix } from '../../../lib/qrMatrix';

interface SalonQrSvgProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  accentColor?: string;
  className?: string;
  ariaLabel?: string;
}

/**
 * Crisp ISO 18004 scannable SVG QR Code component.
 */
export const SalonQrSvg: React.FC<SalonQrSvgProps> = ({
  value,
  size = 168,
  fgColor = '#0f172a',
  bgColor = '#ffffff',
  accentColor,
  className = '',
  ariaLabel = 'Scannable QR Code',
}) => {
  const matrix = useMemo(() => generateQrMatrix(value), [value]);
  const n = matrix.length;
  const quietZone = 4;
  const total = n + quietZone * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={ariaLabel}
      className={className}
    >
      <rect x={0} y={0} width={total} height={total} fill={bgColor} />
      {matrix.map((row, r) =>
        row.map((dark, c) => {
          if (!dark) return null;
          const isFinderEdge =
            accentColor &&
            ((r >= 2 && r <= 4 && c >= 2 && c <= 4) ||
              (r >= 2 && r <= 4 && c >= n - 5 && c <= n - 3) ||
              (r >= n - 5 && r <= n - 3 && c >= 2 && c <= 4));
          return (
            <rect
              key={`${r}-${c}`}
              x={c + quietZone}
              y={r + quietZone}
              width={1}
              height={1}
              fill={isFinderEdge ? accentColor : fgColor}
            />
          );
        })
      )}
    </svg>
  );
};
