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
  const { fgPath, accentPath, total } = useMemo(() => {
    const matrix = generateQrMatrix(value);
    const n = matrix.length;
    const quietZone = 4;
    let fg = '';
    let acc = '';
    for (let r = 0; r < n; r += 1) {
      const row = matrix[r];
      const y = r + quietZone;
      for (let c = 0; c < n; c += 1) {
        if (!row[c]) continue;
        const x = c + quietZone;
        const cmd = `M${x} ${y}h1v1h-1z`;
        const isFinderEdge =
          accentColor &&
          ((r >= 2 && r <= 4 && c >= 2 && c <= 4) ||
            (r >= 2 && r <= 4 && c >= n - 5 && c <= n - 3) ||
            (r >= n - 5 && r <= n - 3 && c >= 2 && c <= 4));
        if (isFinderEdge) acc += cmd;
        else fg += cmd;
      }
    }
    return { fgPath: fg, accentPath: acc, total: n + quietZone * 2 };
  }, [value, accentColor]);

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
      {fgPath && <path d={fgPath} fill={fgColor} />}
      {accentPath && <path d={accentPath} fill={accentColor} />}
    </svg>
  );
};
