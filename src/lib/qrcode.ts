/**
 * Zero-dependency ISO/IEC 18004 QR Code generator (Byte mode, Error Correction Level L)
 * supporting Versions 1 through 10 (up to 271 UTF-8 bytes) for crisp, scannable
 * Share Card QR codes rendered locally onto HTML Canvas with zero network calls.
 */

// GF(256) exp/log tables with primitive polynomial 0x11d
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

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

interface VersionSpec {
  version: number;
  size: number;
  totalDataBytes: number;
  ecPerBlock: number;
  blocks: Array<[count: number, dataBytes: number]>;
  align: number[];
}

// Level L specifications for QR Versions 1..10
const VERSION_SPECS: VersionSpec[] = [
  { version: 1, size: 21, totalDataBytes: 19, ecPerBlock: 7, blocks: [[1, 19]], align: [] },
  { version: 2, size: 25, totalDataBytes: 34, ecPerBlock: 10, blocks: [[1, 34]], align: [6, 18] },
  { version: 3, size: 29, totalDataBytes: 55, ecPerBlock: 15, blocks: [[1, 55]], align: [6, 22] },
  { version: 4, size: 33, totalDataBytes: 80, ecPerBlock: 20, blocks: [[1, 80]], align: [6, 26] },
  { version: 5, size: 37, totalDataBytes: 108, ecPerBlock: 26, blocks: [[1, 108]], align: [6, 30] },
  { version: 6, size: 41, totalDataBytes: 136, ecPerBlock: 18, blocks: [[2, 68]], align: [6, 34] },
  { version: 7, size: 45, totalDataBytes: 156, ecPerBlock: 20, blocks: [[2, 78]], align: [6, 22, 38] },
  { version: 8, size: 49, totalDataBytes: 194, ecPerBlock: 24, blocks: [[2, 97]], align: [6, 24, 42] },
  { version: 9, size: 53, totalDataBytes: 232, ecPerBlock: 30, blocks: [[2, 116]], align: [6, 26, 46] },
  { version: 10, size: 57, totalDataBytes: 274, ecPerBlock: 18, blocks: [[2, 68], [2, 69]], align: [6, 28, 50] },
];

// Precomputed 15-bit format info for ECC Level L (01) and masks 0..7 (masked with 0x5412)
const FORMAT_INFO_L = [
  0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
];

// Precomputed 18-bit version info for Versions 7..10
const VERSION_INFO: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

export interface QrMatrix {
  size: number;
  modules: boolean[][];
}

function encodeUtf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/**
 * Generates a scannable QR Code boolean matrix for any URL or text.
 * If the input URL has a very long hash payload exceeding V10 capacity (~270 bytes),
 * gracefully falls back to the base URL without the hash so the QR always stays crisp & scannable.
 */
export function generateQrMatrix(input: string): QrMatrix {
  let bytes = encodeUtf8Bytes(input || 'https://everycitymap.com/');
  if (bytes.length > 268) {
    const hashIdx = input.indexOf('#');
    const shortened = hashIdx > 0 ? input.slice(0, hashIdx) : input.slice(0, 260);
    bytes = encodeUtf8Bytes(shortened);
  }

  // Pick smallest version whose capacity fits 4-bit mode + char-count + payload
  let spec = VERSION_SPECS[VERSION_SPECS.length - 1];
  for (const s of VERSION_SPECS) {
    const countBits = s.version <= 9 ? 8 : 16;
    const totalBits = 4 + countBits + bytes.length * 8;
    if (Math.ceil(totalBits / 8) <= s.totalDataBytes) {
      spec = s;
      break;
    }
  }

  // Build bit buffer: Mode 0100 (Byte), Char Count, Payload, Terminator, Pad Bytes
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4);
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

  const maxDataBits = spec.totalDataBytes * 8;
  const termLen = Math.min(4, maxDataBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(spec.totalDataBytes);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataBytes[byteIdx++] = b;
  }
  const padPatterns = [0xec, 0x11];
  let pIdx = 0;
  while (byteIdx < spec.totalDataBytes) {
    dataBytes[byteIdx++] = padPatterns[pIdx++ & 1];
  }

  // Split into RS blocks & interleave data + ECC codewords
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const [count, len] of spec.blocks) {
    for (let b = 0; b < count; b++) {
      const slice = dataBytes.subarray(offset, offset + len);
      offset += len;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeRemainder(slice, spec.ecPerBlock));
    }
  }

  const codewords: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) codewords.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      codewords.push(ec[i]);
    }
  }

  // Create matrix & function-pattern mask
  const size = spec.size;
  const modules: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );
  const isFunc: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark;
    isFunc[r][c] = true;
  };

  // Finder patterns + 1-module white separators
  const drawFinder = (topR: number, leftC: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = topR + dr;
        const c = leftC + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (onRing || inCore));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const align = spec.align;
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      const cr = align[i];
      const cc = align[j];
      // Skip corners overlapping finders
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === align.length - 1) ||
        (i === align.length - 1 && j === 0)
      ) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist === 0 || dist === 2);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Reserve format info cells & dark module
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = size - 8; i < size; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  setFunc(size - 8, 8, true);

  // Version info for Version >= 7
  const vBits = VERSION_INFO[spec.version];
  if (vBits !== undefined) {
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data + ECC bits in standard upward/downward zigzag
  let cwBitIdx = 0;
  const totalCwBits = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunc[r][c]) continue;
        let bit = false;
        if (cwBitIdx < totalCwBits) {
          bit = ((codewords[cwBitIdx >> 3] >> (7 - (cwBitIdx & 7))) & 1) === 1;
          cwBitIdx++;
        }
        modules[r][c] = bit;
      }
    }
    upward = !upward;
  }

  // Apply Mask 0 ((r + c) % 2 === 0) vs Mask 2 (c % 3 === 0) vs Mask 3 ((r + c) % 3 === 0) and pick cleanest
  const maskFns: Array<(r: number, c: number) => boolean> = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  let bestMask = 0;
  let bestScore = Infinity;
  let bestGrid: boolean[][] = modules;

  for (let m = 0; m < 8; m++) {
    const grid = modules.map((row, r) =>
      row.map((val, c) => (isFunc[r][c] ? val : maskFns[m](r, c) ? !val : val))
    );
    // Write format info for mask m
    const fmt = FORMAT_INFO_L[m];
    for (let i = 0; i <= 5; i++) grid[8][i] = ((fmt >> (14 - i)) & 1) === 1;
    grid[8][7] = ((fmt >> 8) & 1) === 1;
    grid[8][8] = ((fmt >> 7) & 1) === 1;
    grid[7][8] = ((fmt >> 6) & 1) === 1;
    for (let i = 0; i <= 5; i++) grid[5 - i][8] = ((fmt >> (5 - i)) & 1) === 1;
    for (let i = 0; i <= 7; i++) grid[8][size - 1 - i] = ((fmt >> i) & 1) === 1;
    for (let i = 0; i <= 6; i++) grid[size - 7 + i][8] = ((fmt >> (14 - i)) & 1) === 1;

    // Quick penalty score (adjacent runs + balance)
    let score = 0;
    let darkCount = 0;
    for (let r = 0; r < size; r++) {
      let runLen = 1;
      for (let c = 0; c < size; c++) {
        if (grid[r][c]) darkCount++;
        if (c > 0 && grid[r][c] === grid[r][c - 1]) {
          runLen++;
          if (runLen === 5) score += 3;
          else if (runLen > 5) score += 1;
        } else {
          runLen = 1;
        }
      }
    }
    for (let c = 0; c < size; c++) {
      let runLen = 1;
      for (let r = 1; r < size; r++) {
        if (grid[r][c] === grid[r - 1][c]) {
          runLen++;
          if (runLen === 5) score += 3;
          else if (runLen > 5) score += 1;
        } else {
          runLen = 1;
        }
      }
    }
    const pct = Math.abs((darkCount * 100) / (size * size) - 50);
    score += Math.floor(pct / 5) * 10;

    if (score < bestScore) {
      bestScore = score;
      bestMask = m;
      bestGrid = grid;
    }
  }
  void bestMask;

  return { size, modules: bestGrid };
}

export function drawQrCodeOnCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  boxSize: number,
  darkColor = '#181c24',
  lightColor = '#ffffff'
): void {
  const { size, modules } = generateQrMatrix(text);
  const quiet = 2;
  const totalMods = size + quiet * 2;
  const cell = boxSize / totalMods;

  ctx.save();
  ctx.fillStyle = lightColor;
  ctx.fillRect(x, y, boxSize, boxSize);

  ctx.fillStyle = darkColor;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!modules[r][c]) continue;
      const rx = x + (c + quiet) * cell;
      const ry = y + (r + quiet) * cell;
      // Overlap by 0.25px to prevent subpixel hairline gaps on retina/print canvases
      ctx.fillRect(rx, ry, cell + 0.25, cell + 0.25);
    }
  }
  ctx.restore();
}
