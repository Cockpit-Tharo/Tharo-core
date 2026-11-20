/**
 * Lightweight zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level L)
 * supporting Versions 1 through 10 (up to ~271 UTF-8 bytes) for crisp scannable SVG QRs.
 */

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

function getReedSolomonDivisor(degree: number): number[] {
  let coeffs = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(coeffs.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < coeffs.length; j++) {
      next[j] ^= coeffs[j];
      next[j + 1] ^= gfMul(coeffs[j], root);
    }
    coeffs = next;
  }
  return coeffs;
}

function computeReedSolomonRemainder(data: number[], eccCount: number): number[] {
  const divisor = getReedSolomonDivisor(eccCount);
  const result = new Array(eccCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ result.shift()!;
    result.push(0);
    if (factor !== 0) {
      for (let i = 0; i < eccCount; i++) {
        result[i] ^= gfMul(divisor[i + 1], factor);
      }
    }
  }
  return result;
}

interface QrVersionSpec {
  version: number;
  size: number;
  totalDataBytes: number;
  eccPerBlock: number;
  blocksGroup1: number;
  dataBytesGroup1: number;
  blocksGroup2: number;
  dataBytesGroup2: number;
  alignmentCenters: number[];
}

// ISO/IEC 18004 ECC Level L specs for Versions 1..10
const QR_SPECS_L: QrVersionSpec[] = [
  { version: 1, size: 21, totalDataBytes: 19, eccPerBlock: 7, blocksGroup1: 1, dataBytesGroup1: 19, blocksGroup2: 0, dataBytesGroup2: 0, alignmentCenters: [] },
  { version: 2, size: 25, totalDataBytes: 34, eccPerBlock: 10, blocksGroup1: 1, dataBytesGroup1: 34, blocksGroup2: 0, dataBytesGroup2: 0, alignmentCenters: [6, 18] },
  { version: 3, size: 29, totalDataBytes: 55, eccPerBlock: 15, blocksGroup1: 1, dataBytesGroup1: 55, blocksGroup2: 0, dataBytesGroup2: 0, alignmentCenters: [6, 22] },
  { version: 4, size: 33, totalDataBytes: 80, eccPerBlock: 20, blocksGroup1: 1, dataBytesGroup1: 80, blocksGroup2: 0, dataBytesGroup2: 0, alignmentCenters: [6, 26] },
  { version: 5, size: 37, totalDataBytes: 108, eccPerBlock: 26, blocksGroup1: 1, dataBytesGroup1: 108, blocksGroup2: 0, dataBytesGroup2: 0, alignmentCenters: [6, 30] },
  { version: 6, size: 41, totalDataBytes: 136, eccPerBlock: 18, blocksGroup1: 2, dataBytesGroup1: 68, blocksGroup2: 0, dataBytesGroup2: 0, alignmentCenters: [6, 34] },
  { version: 7, size: 45, totalDataBytes: 156, eccPerBlock: 20, blocksGroup1: 2, dataBytesGroup1: 78, blocksGroup2: 0, dataBytesGroup2: 0, alignmentCenters: [6, 22, 38] },
  { version: 8, size: 49, totalDataBytes: 194, eccPerBlock: 24, blocksGroup1: 2, dataBytesGroup1: 97, blocksGroup2: 0, dataBytesGroup2: 0, alignmentCenters: [6, 24, 42] },
  { version: 9, size: 53, totalDataBytes: 232, eccPerBlock: 30, blocksGroup1: 2, dataBytesGroup1: 116, blocksGroup2: 0, dataBytesGroup2: 0, alignmentCenters: [6, 26, 46] },
  { version: 10, size: 57, totalDataBytes: 274, eccPerBlock: 18, blocksGroup1: 2, dataBytesGroup1: 68, blocksGroup2: 2, dataBytesGroup2: 69, alignmentCenters: [6, 28, 50] },
];

function computeFormatBits(ecLevelBits: number, maskPattern: number): number {
  const data = (ecLevelBits << 3) | maskPattern;
  let rem = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  const poly = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) rem ^= poly << (i - 12);
  }
  return (version << 12) | rem;
}

function drawFinderPattern(modules: number[][], reserved: boolean[][], r: number, c: number) {
  const n = modules.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
      const isDark =
        (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
        (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
        (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
      modules[nr][nc] = isDark ? 1 : 0;
      reserved[nr][nc] = true;
    }
  }
}

function drawAlignmentPattern(modules: number[][], reserved: boolean[][], r: number, c: number) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const isDark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      modules[r + dr][c + dc] = isDark ? 1 : 0;
      reserved[r + dr][c + dc] = true;
    }
  }
}

export function generateQrMatrix(value: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(value || 'https://tharo.in'));
  const spec =
    QR_SPECS_L.find((s) => {
      const lenBits = s.version <= 9 ? 8 : 16;
      const neededBits = 4 + lenBits + bytes.length * 8;
      return Math.ceil(neededBits / 8) <= s.totalDataBytes;
    }) || QR_SPECS_L[QR_SPECS_L.length - 1];

  const maxPayloadBytes = Math.min(bytes.length, spec.totalDataBytes - 3);
  const payload = bytes.slice(0, maxPayloadBytes);

  const bitBuffer: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bitBuffer.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(payload.length, spec.version <= 9 ? 8 : 16);
  for (const b of payload) pushBits(b, 8);

  const totalDataBits = spec.totalDataBytes * 8;
  const terminatorLen = Math.min(4, totalDataBits - bitBuffer.length);
  pushBits(0, terminatorLen);
  while (bitBuffer.length % 8 !== 0) bitBuffer.push(0);

  const dataBytes: number[] = [];
  for (let i = 0; i < bitBuffer.length; i += 8) {
    let byteVal = 0;
    for (let j = 0; j < 8; j++) byteVal = (byteVal << 1) | (bitBuffer[i + j] || 0);
    dataBytes.push(byteVal);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataBytes.length < spec.totalDataBytes) {
    dataBytes.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  // Split blocks & compute ECC
  const dataBlocks: number[][] = [];
  const eccBlocks: number[][] = [];
  let offset = 0;
  for (let i = 0; i < spec.blocksGroup1; i++) {
    const slice = dataBytes.slice(offset, offset + spec.dataBytesGroup1);
    offset += spec.dataBytesGroup1;
    dataBlocks.push(slice);
    eccBlocks.push(computeReedSolomonRemainder(slice, spec.eccPerBlock));
  }
  for (let i = 0; i < spec.blocksGroup2; i++) {
    const slice = dataBytes.slice(offset, offset + spec.dataBytesGroup2);
    offset += spec.dataBytesGroup2;
    dataBlocks.push(slice);
    eccBlocks.push(computeReedSolomonRemainder(slice, spec.eccPerBlock));
  }

  // Interleave codewords
  const codewords: number[] = [];
  const maxDataLen = Math.max(spec.dataBytesGroup1, spec.dataBytesGroup2);
  for (let i = 0; i < maxDataLen; i++) {
    for (const b of dataBlocks) if (i < b.length) codewords.push(b[i]);
  }
  for (let i = 0; i < spec.eccPerBlock; i++) {
    for (const b of eccBlocks) if (i < b.length) codewords.push(b[i]);
  }

  const streamBits: number[] = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) streamBits.push((cw >> i) & 1);
  }

  const n = spec.size;
  const baseModules = Array.from({ length: n }, () => new Array(n).fill(0));
  const reserved = Array.from({ length: n }, () => new Array(n).fill(false));

  drawFinderPattern(baseModules, reserved, 0, 0);
  drawFinderPattern(baseModules, reserved, 0, n - 7);
  drawFinderPattern(baseModules, reserved, n - 7, 0);

  // Alignment patterns
  const centers = spec.alignmentCenters;
  for (const r of centers) {
    for (const c of centers) {
      if ((r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6)) continue;
      drawAlignmentPattern(baseModules, reserved, r, c);
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    const dark = i % 2 === 0 ? 1 : 0;
    baseModules[6][i] = dark;
    baseModules[i][6] = dark;
    reserved[6][i] = true;
    reserved[i][6] = true;
  }

  // Dark module & reserve format info areas
  baseModules[n - 8][8] = 1;
  reserved[n - 8][8] = true;
  for (let i = 0; i < 9; i++) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 1 - i] = true;
    reserved[n - 1 - i][8] = true;
  }

  if (spec.version >= 7) {
    const vBits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >> i) & 1;
      const r = Math.floor(i / 3);
      const c = n - 11 + (i % 3);
      baseModules[r][c] = bit;
      baseModules[c][r] = bit;
      reserved[r][c] = true;
      reserved[c][r] = true;
    }
  }

  // Place data bits zigzag
  let bitIdx = 0;
  let upward = true;
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const row = upward ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[row][c]) {
          baseModules[row][c] = bitIdx < streamBits.length ? streamBits[bitIdx++] : 0;
        }
      }
    }
    upward = !upward;
  }

  // Evaluate best mask (0..3 for quick high quality)
  const maskFns: Array<(r: number, c: number) => boolean> = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
  ];

  let bestGrid = baseModules;
  let bestPenalty = Infinity;

  for (let m = 0; m < maskFns.length; m++) {
    const grid = baseModules.map((row) => [...row]);
    const fn = maskFns[m];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!reserved[r][c] && fn(r, c)) grid[r][c] ^= 1;
      }
    }

    // Write Format Information (EC Level L = 0b01)
    const fmt = computeFormatBits(0b01, m);
    for (let i = 0; i <= 5; i++) grid[8][i] = (fmt >> i) & 1;
    grid[8][7] = (fmt >> 6) & 1;
    grid[8][8] = (fmt >> 7) & 1;
    grid[7][8] = (fmt >> 8) & 1;
    for (let i = 9; i < 15; i++) grid[14 - i][8] = (fmt >> i) & 1;
    for (let i = 0; i <= 7; i++) grid[n - 1 - i][8] = (fmt >> i) & 1;
    for (let i = 8; i < 15; i++) grid[8][n - 15 + i] = (fmt >> i) & 1;

    // Simple penalty estimation (run lengths + 2x2 blocks)
    let penalty = 0;
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (grid[r][c] === grid[r][c - 1]) {
          run++;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          run = 1;
        }
      }
    }
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const s = grid[r][c] + grid[r][c + 1] + grid[r + 1][c] + grid[r + 1][c + 1];
        if (s === 0 || s === 4) penalty += 3;
      }
    }
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestGrid = grid;
    }
  }

  return bestGrid.map((row) => row.map((v) => v === 1));
}
