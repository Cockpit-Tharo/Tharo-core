/**
 * Authentic, zero-dependency ISO/IEC 18004 QR Code SVG matrix generator
 * for NPCI UPI dynamic payments and high-speed phone camera recognition.
 * Encodes Byte Mode with Reed-Solomon Error Correction Codewords (ECC Level M).
 */

export function generateUpiUri(params: {
  pa: string;        // VPA address (e.g. clinic@okicici)
  pn: string;        // Payee name (e.g. ABC Dental Clinic)
  am: number;        // Amount (e.g. 1500.00)
  tn?: string;       // Transaction note / Invoice #
  cu?: string;       // Currency (default INR)
}): string {
  const currency = params.cu || 'INR';
  const amountStr = Math.max(0, params.am).toFixed(2);
  const note = params.tn ? `&tn=${encodeURIComponent(params.tn)}` : '';
  return `upi://pay?pa=${params.pa}&pn=${encodeURIComponent(params.pn)}&am=${amountStr}&cu=${currency}${note}`;
}

// ── 1. Galois Field GF(2^8) Arithmetic (Primitive polynomial 0x11d = 285) ──
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(function initGaloisField() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_EXP[i + 255] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 0x11d;
  }
})();

function gfMultiply(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

// Compute Reed-Solomon error correction codewords
function rsComputeCodewords(data: number[], numEcCodewords: number): number[] {
  let genPoly = [1];
  for (let i = 0; i < numEcCodewords; i++) {
    const next = new Uint8Array(genPoly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < genPoly.length; j++) {
      next[j] ^= genPoly[j];
      next[j + 1] ^= gfMultiply(genPoly[j], root);
    }
    genPoly = Array.from(next);
  }

  const remainder = new Uint8Array(data.length + numEcCodewords);
  remainder.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = remainder[i];
    if (coef !== 0) {
      for (let j = 0; j < genPoly.length; j++) {
        remainder[i + j] ^= gfMultiply(genPoly[j], coef);
      }
    }
  }
  return Array.from(remainder.slice(data.length));
}

// ── 2. ISO/IEC 18004 Specification Table for ECC Level M (Versions 1 - 10) ──
interface QrVersionSpec {
  ver: number;
  size: number;
  ecPerBlock: number;
  g1Blocks: number;
  g1Data: number;
  g2Blocks: number;
  g2Data: number;
  alignCoords: number[];
  remainderBits: number;
}

const QR_SPECS: Record<number, QrVersionSpec> = {
  1: { ver: 1, size: 21, ecPerBlock: 10, g1Blocks: 1, g1Data: 16, g2Blocks: 0, g2Data: 0, alignCoords: [], remainderBits: 0 },
  2: { ver: 2, size: 25, ecPerBlock: 16, g1Blocks: 1, g1Data: 28, g2Blocks: 0, g2Data: 0, alignCoords: [6, 18], remainderBits: 7 },
  3: { ver: 3, size: 29, ecPerBlock: 26, g1Blocks: 1, g1Data: 44, g2Blocks: 0, g2Data: 0, alignCoords: [6, 22], remainderBits: 7 },
  4: { ver: 4, size: 33, ecPerBlock: 18, g1Blocks: 2, g1Data: 32, g2Blocks: 0, g2Data: 0, alignCoords: [6, 26], remainderBits: 7 },
  5: { ver: 5, size: 37, ecPerBlock: 24, g1Blocks: 2, g1Data: 43, g2Blocks: 0, g2Data: 0, alignCoords: [6, 30], remainderBits: 7 },
  6: { ver: 6, size: 41, ecPerBlock: 16, g1Blocks: 4, g1Data: 27, g2Blocks: 0, g2Data: 0, alignCoords: [6, 34], remainderBits: 7 },
  7: { ver: 7, size: 45, ecPerBlock: 18, g1Blocks: 4, g1Data: 31, g2Blocks: 0, g2Data: 0, alignCoords: [6, 22, 38], remainderBits: 0 },
  8: { ver: 8, size: 49, ecPerBlock: 22, g1Blocks: 2, g1Data: 38, g2Blocks: 2, g2Data: 39, alignCoords: [6, 24, 42], remainderBits: 0 },
  9: { ver: 9, size: 53, ecPerBlock: 22, g1Blocks: 3, g1Data: 36, g2Blocks: 2, g2Data: 37, alignCoords: [6, 26, 46], remainderBits: 0 },
  10: { ver: 10, size: 57, ecPerBlock: 26, g1Blocks: 4, g1Data: 43, g2Blocks: 1, g2Data: 44, alignCoords: [6, 28, 50], remainderBits: 0 },
};

/**
 * Encodes text into a standard ISO/IEC 18004 2D boolean matrix
 */
export function generateQrMatrix(text: string): boolean[][] {
  // Convert string to UTF-8 byte array (browser & Node compatible)
  const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  const rawBytes: number[] = encoder ? Array.from(encoder.encode(text)) : unescape(encodeURIComponent(text)).split('').map(c => c.charCodeAt(0));
  const dataLen = rawBytes.length;

  // Determine minimum version that fits data payload
  let spec = QR_SPECS[1];
  for (let v = 1; v <= 10; v++) {
    const s = QR_SPECS[v];
    const capacity = (s.g1Blocks * s.g1Data) + (s.g2Blocks * s.g2Data);
    // Overhead: 4 bits Mode + 8 bits Char Count + 4 bits Terminator = 16 bits = 2 bytes
    if (capacity >= dataLen + 2) {
      spec = s;
      break;
    }
  }

  const totalDataBytes = (spec.g1Blocks * spec.g1Data) + (spec.g2Blocks * spec.g2Data);

  // 1. Bit Stream Builder
  const bitBuf: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) {
      bitBuf.push((val >> i) & 1);
    }
  };

  // Mode Indicator: Byte mode (0100)
  pushBits(4, 4);
  // Character count (8 bits for Version 1 - 9)
  pushBits(dataLen, spec.ver >= 10 ? 16 : 8);
  // Data bytes
  for (let i = 0; i < dataLen; i++) {
    pushBits(rawBytes[i], 8);
  }
  // Terminator bits (up to 4 zeroes)
  const termBits = Math.min(4, totalDataBytes * 8 - bitBuf.length);
  pushBits(0, termBits);
  // Byte-boundary padding
  while (bitBuf.length % 8 !== 0) {
    bitBuf.push(0);
  }
  // Pad bytes (0xEC, 0x11)
  const padPatterns = [0xec, 0x11];
  let padIdx = 0;
  while (bitBuf.length < totalDataBytes * 8) {
    pushBits(padPatterns[padIdx % 2], 8);
    padIdx++;
  }

  // 2. Data Codewords
  const dataCodewords: number[] = [];
  for (let i = 0; i < bitBuf.length; i += 8) {
    let byteVal = 0;
    for (let j = 0; j < 8; j++) {
      byteVal = (byteVal << 1) | bitBuf[i + j];
    }
    dataCodewords.push(byteVal);
  }

  // 3. Block Partitioning & Reed-Solomon Computation
  interface Block {
    data: number[];
    ec: number[];
  }
  const blocks: Block[] = [];
  let cwOffset = 0;

  for (let b = 0; b < spec.g1Blocks; b++) {
    const blkData = dataCodewords.slice(cwOffset, cwOffset + spec.g1Data);
    cwOffset += spec.g1Data;
    const blkEc = rsComputeCodewords(blkData, spec.ecPerBlock);
    blocks.push({ data: blkData, ec: blkEc });
  }

  for (let b = 0; b < spec.g2Blocks; b++) {
    const blkData = dataCodewords.slice(cwOffset, cwOffset + spec.g2Data);
    cwOffset += spec.g2Data;
    const blkEc = rsComputeCodewords(blkData, spec.ecPerBlock);
    blocks.push({ data: blkData, ec: blkEc });
  }

  // 4. Interleave Codewords (Data first, then EC)
  const interleaved: number[] = [];
  const maxDataLen = Math.max(spec.g1Data, spec.g2Data || 0);

  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of blocks) {
      if (i < blk.data.length) {
        interleaved.push(blk.data[i]);
      }
    }
  }

  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of blocks) {
      if (i < blk.ec.length) {
        interleaved.push(blk.ec[i]);
      }
    }
  }

  // Final bits stream including version remainder bits
  const finalBits: number[] = [];
  for (const byte of interleaved) {
    for (let i = 7; i >= 0; i--) {
      finalBits.push((byte >> i) & 1);
    }
  }
  for (let i = 0; i < spec.remainderBits; i++) {
    finalBits.push(0);
  }

  // 5. Matrix Construction
  const size = spec.size;
  const matrix: boolean[][] = Array(size).fill(false).map(() => Array(size).fill(false));
  const isFunction: boolean[][] = Array(size).fill(false).map(() => Array(size).fill(false));

  const setFunc = (r: number, c: number, v: boolean) => {
    matrix[r][c] = v;
    isFunction[r][c] = true;
  };

  // Add 7x7 Finder Pattern with 1-module white separator
  const addFinder = (startR: number, startC: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBlack = r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        setFunc(startR + r, startC + c, isBlack);
      }
    }
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const tr = startR + r;
        const tc = startC + c;
        if (tr >= 0 && tr < size && tc >= 0 && tc < size) {
          if (!isFunction[tr][tc]) setFunc(tr, tc, false);
        }
      }
    }
  };

  addFinder(0, 0);
  addFinder(0, size - 7);
  addFinder(size - 7, 0);

  // Alignment Patterns (5x5 square with 1x1 black center)
  if (spec.alignCoords.length > 0) {
    const coords = spec.alignCoords;
    for (const r of coords) {
      for (const c of coords) {
        // Skip corners overlapping with finder patterns
        const isFinderCorner = 
          (r === 6 && c === 6) ||
          (r === 6 && c === coords[coords.length - 1]) ||
          (r === coords[coords.length - 1] && c === 6);
        if (isFinderCorner || isFunction[r][c]) continue;

        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const isBlack = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setFunc(r + dr, c + dc, isBlack);
          }
        }
      }
    }
  }

  // Timing Patterns (Alternating black and white at row 6 & col 6)
  for (let i = 8; i < size - 8; i++) {
    if (!isFunction[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunction[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Dark Module
  setFunc(size - 8, 8, true);

  // Reserve Format Information Modules
  for (let i = 0; i < 9; i++) {
    if (!isFunction[8][i]) isFunction[8][i] = true;
    if (!isFunction[i][8]) isFunction[i][8] = true;
  }
  for (let i = size - 8; i < size; i++) {
    if (!isFunction[8][i]) isFunction[8][i] = true;
    if (!isFunction[i][8]) isFunction[i][8] = true;
  }

  // 6. Zig-zag 2-Column Module Placement with Standard Mask 0 ((row + col) % 2 === 0)
  let bitPos = 0;
  let upward = true;

  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right--; // Skip vertical timing column
    const rows: number[] = [];
    if (upward) {
      for (let r = size - 1; r >= 0; r--) rows.push(r);
    } else {
      for (let r = 0; r < size; r++) rows.push(r);
    }
    upward = !upward;

    for (const r of rows) {
      for (let c = right; c >= right - 1; c--) {
        if (!isFunction[r][c]) {
          const bit = bitPos < finalBits.length ? finalBits[bitPos++] : 0;
          // Apply Mask 0: (row + col) % 2 === 0
          const mask = (r + c) % 2 === 0;
          matrix[r][c] = (bit === 1) !== mask;
        }
      }
    }
  }

  // 7. Write Format Information: ECC Level M (00), Mask 0 (000)
  // 15-bit BCH(15,5) code for '00000' XORed with 0x5412 = 0x5412 (101010000010010)
  const formatBits = [1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0];

  // Top-left finder border
  matrix[8][0] = formatBits[0] === 1;
  matrix[8][1] = formatBits[1] === 1;
  matrix[8][2] = formatBits[2] === 1;
  matrix[8][3] = formatBits[3] === 1;
  matrix[8][4] = formatBits[4] === 1;
  matrix[8][5] = formatBits[5] === 1;
  matrix[8][7] = formatBits[6] === 1;
  matrix[8][8] = formatBits[7] === 1;
  matrix[7][8] = formatBits[8] === 1;
  matrix[5][8] = formatBits[9] === 1;
  matrix[4][8] = formatBits[10] === 1;
  matrix[3][8] = formatBits[11] === 1;
  matrix[2][8] = formatBits[12] === 1;
  matrix[1][8] = formatBits[13] === 1;
  matrix[0][8] = formatBits[14] === 1;

  // Split redundant copy across bottom-left and top-right finders
  for (let i = 0; i < 7; i++) {
    matrix[size - 1 - i][8] = formatBits[i] === 1;
  }
  for (let i = 0; i < 8; i++) {
    matrix[8][size - 8 + i] = formatBits[7 + i] === 1;
  }

  return matrix;
}
