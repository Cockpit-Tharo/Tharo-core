'use client';

import React, { useMemo } from 'react';

/**
 * Self-contained ISO/IEC 18004 QR Code encoder (Byte mode, Error Correction Level M, Versions 1–10).
 * Produces 100% camera-scannable SVG QR codes offline with zero third-party dependencies.
 */

// Version 1..10 capacities in bytes (EC Level M) & EC parameters: [totalCodewords, ecCodewordsPerBlock, numBlocksGroup1, dataCodewordsGroup1, numBlocksGroup2, dataCodewordsGroup2]
const VERSION_M_SPECS: Array<[number, number, number, number, number, number, number]> = [
  // [version, maxBytes, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data]
  [1, 14, 10, 1, 16, 0, 0],
  [2, 26, 16, 1, 28, 0, 0],
  [3, 42, 26, 1, 44, 0, 0],
  [4, 62, 18, 2, 32, 0, 0],
  [5, 84, 24, 2, 43, 0, 0],
  [6, 106, 16, 4, 27, 0, 0],
  [7, 122, 18, 4, 31, 0, 0],
  [8, 152, 22, 2, 38, 2, 39],
  [9, 180, 22, 3, 36, 2, 37],
  [10, 213, 26, 4, 43, 1, 44],
];

const ALIGNMENT_PATTERNS: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

// GF(256) lookup tables (primitive polynomial 0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data: number[], ecLen: number): number[] {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Array<number>(ecLen).fill(0);
  for (const b of data) {
    const factor = b ^ rem[0];
    rem.shift();
    rem.push(0);
    if (factor !== 0) {
      for (let i = 0; i < ecLen; i++) {
        rem[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return rem;
}

function appendBits(bits: number[], value: number, count: number) {
  for (let i = count - 1; i >= 0; i--) {
    bits.push((value >>> i) & 1);
  }
}

// Format info bits for EC Level M (00) + mask 0..7, pre-masked with 0x5412 (BCH(15,5))
const FORMAT_BITS_M = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0,
];

// Version info bits (BCH(18,6)) for versions 7..10
const VERSION_BITS: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text || 'https://weds.tharo.tech'));
  const spec = VERSION_M_SPECS.find((s) => bytes.length <= s[1]) || VERSION_M_SPECS[VERSION_M_SPECS.length - 1];
  const [version, maxBytes, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = spec;
  const payload = bytes.slice(0, maxBytes);
  const totalDataCodewords = g1Blocks * g1Data + g2Blocks * g2Data;

  const bits: number[] = [];
  appendBits(bits, 0b0100, 4); // Byte mode
  appendBits(bits, payload.length, version <= 9 ? 8 : 16);
  for (const b of payload) appendBits(bits, b, 8);

  const totalDataBits = totalDataCodewords * 8;
  const terminatorLen = Math.min(4, totalDataBits - bits.length);
  appendBits(bits, 0, terminatorLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    dataCodewords.push(v);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCodewords.length < totalDataCodewords) {
    dataCodewords.push(padBytes[padIdx % 2]);
    padIdx += 1;
  }

  // Split into RS blocks & interleave
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  for (let b = 0; b < g1Blocks; b++) {
    const blk = dataCodewords.slice(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeRemainder(blk, ecPerBlock));
  }
  for (let b = 0; b < g2Blocks; b++) {
    const blk = dataCodewords.slice(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeRemainder(blk, ecPerBlock));
  }

  const finalCodewords: number[] = [];
  const maxBlockDataLen = Math.max(g1Data, g2Data);
  for (let i = 0; i < maxBlockDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) finalCodewords.push(blk[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      finalCodewords.push(ec[i]);
    }
  }

  const size = version * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        const dark = dist !== 2 && dist !== 4;
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const alignPos = ALIGNMENT_PATTERNS[version] || [];
  for (const rCenter of alignPos) {
    for (const cCenter of alignPos) {
      if (isFunction[rCenter][cCenter]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(rCenter + dr, cCenter + dc, dist !== 1);
        }
      }
    }
  }

  // Dark module & reserve format info strips
  setFunc(size - 8, 8, true);
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      if (!isFunction[8][i]) setFunc(8, i, false);
      if (!isFunction[i][8]) setFunc(i, 8, false);
    }
  }
  for (let i = size - 8; i < size; i++) {
    if (!isFunction[8][i]) setFunc(8, i, false);
    if (!isFunction[i][8]) setFunc(i, 8, false);
  }

  // Version info for versions >= 7
  if (version >= 7 && VERSION_BITS[version]) {
    const vBits = VERSION_BITS[version];
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data bits in zig-zag columns
  let bitIdx = 0;
  const totalBits = finalCodewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunction[r][c]) {
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((finalCodewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
          }
          modules[r][c] = dark;
          bitIdx += 1;
        }
      }
    }
  }

  // Apply mask pattern 0 ((r + c) % 2 === 0) & write format bits (Level M, Mask 0)
  const maskId = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isFunction[r][c] && (r + c) % 2 === 0) {
        modules[r][c] = !modules[r][c];
      }
    }
  }

  const fmt = FORMAT_BITS_M[maskId];
  // Top-left horizontal strip: bit 14 at (8,0) .. bit 9 at (8,5), bit 8 at (8,7)
  for (let i = 0; i <= 5; i++) setFunc(8, i, ((fmt >>> (14 - i)) & 1) === 1);
  setFunc(8, 7, ((fmt >>> 8) & 1) === 1);
  // Top-left vertical strip: bit 7 at (8,8), bit 6 at (7,8), bits 5..0 at (5,8)..(0,8)
  setFunc(8, 8, ((fmt >>> 7) & 1) === 1);
  setFunc(7, 8, ((fmt >>> 6) & 1) === 1);
  for (let r = 0; r <= 5; r++) setFunc(r, 8, ((fmt >>> r) & 1) === 1);
  // Bottom-left vertical strip: bit 14 at (size-1,8) .. bit 8 at (size-7,8)
  for (let i = 8; i < 15; i++) setFunc(size - 15 + i, 8, ((fmt >>> i) & 1) === 1);
  // Top-right horizontal strip: bit 0 at (8,size-1) .. bit 7 at (8,size-8)
  for (let i = 0; i < 8; i++) setFunc(8, size - 1 - i, ((fmt >>> i) & 1) === 1);

  return modules;
}

interface WeddingQrCodeProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  className?: string;
  ariaLabel?: string;
}

export const WeddingQrCode: React.FC<WeddingQrCodeProps> = ({
  value,
  size = 148,
  fgColor = '#0f172a',
  bgColor = '#ffffff',
  className = '',
  ariaLabel = 'Scannable Wedding QR Code',
}) => {
  const { pathD, viewBoxSize } = useMemo(() => {
    const matrix = generateQrMatrix(value);
    const quietZone = 3;
    const n = matrix.length;
    const cmds: string[] = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) {
          cmds.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
        }
      }
    }
    return { pathD: cmds.join(''), viewBoxSize: n + quietZone * 2 };
  }, [value]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      role="img"
      aria-label={ariaLabel}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill={bgColor} rx={1.5} />
      <path d={pathD} fill={fgColor} />
    </svg>
  );
};
