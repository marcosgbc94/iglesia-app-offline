/**
 * Compact, 100% offline ISO/IEC 18004 QR Code (Byte mode, ECC Level L, Versions 1..4)
 * SVG generator for local LAN URLs (e.g. `http://192.168.1.50:8765/stage`).
 */

// Version 1..4 parameters for ECC Level L: [size, dataCodewords, eccCodewords, alignPos]
const QR_VERSIONS: {
  version: number;
  size: number;
  dataCw: number;
  eccCw: number;
  align: number[];
}[] = [
  { version: 1, size: 21, dataCw: 19, eccCw: 7, align: [] },
  { version: 2, size: 25, dataCw: 34, eccCw: 10, align: [6, 18] },
  { version: 3, size: 29, dataCw: 55, eccCw: 15, align: [6, 22] },
  { version: 4, size: 33, dataCw: 80, eccCw: 20, align: [6, 26] },
];

// Format info bits for ECC Level L (01) and Mask 0 (000) -> 01000, BCH(15,5) + XOR 101010000010010 = 0x77C4
const FORMAT_BITS_L_MASK0 = 0x77c4;

// GF(256) multiplication for Reed-Solomon (primitive polynomial 0x11d)
function gfMul(a: number, b: number): number {
  let res = 0;
  let x = a;
  let y = b;
  while (y > 0) {
    if (y & 1) res ^= x;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
    y >>= 1;
  }
  return res;
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  let root = 1;
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
    root = gfMul(root, 2);
  }
  return poly;
}

function rsRemainder(data: number[], eccLen: number): number[] {
  const gen = rsGeneratorPoly(eccLen);
  const rem = new Array<number>(eccLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.shift();
    rem.push(0);
    for (let i = 0; i < eccLen; i++) {
      rem[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return rem;
}

export function buildQrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  const cfg =
    QR_VERSIONS.find((v) => bytes.length + 2 <= v.dataCw) ??
    QR_VERSIONS[QR_VERSIONS.length - 1];
  const payloadBytes = bytes.slice(0, cfg.dataCw - 2);

  // Bit buffer: mode 0100 (byte), 8-bit length, payload, terminator, padding
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(payloadBytes.length, 8);
  for (const b of payloadBytes) pushBits(b, 8);

  const totalDataBits = cfg.dataCw * 8;
  pushBits(0, Math.min(4, totalDataBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i + b];
    dataCw.push(byte);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCw.length < cfg.dataCw) {
    dataCw.push(padBytes[padIdx % 2]);
    padIdx += 1;
  }

  const eccCw = rsRemainder(dataCw, cfg.eccCw);
  const allCodewords = [...dataCw, ...eccCw];

  const n = cfg.size;
  const grid: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const reserved: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));

  const setModule = (r: number, c: number, dark: boolean, isFunction = true) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    grid[r][c] = dark;
    if (isFunction) reserved[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark =
          inOuter &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setModule(top + r, left + c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setModule(6, i, i % 2 === 0);
    setModule(i, 6, i % 2 === 0);
  }

  // Alignment pattern (Versions 2..4)
  if (cfg.align.length >= 2) {
    const center = cfg.align[cfg.align.length - 1];
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
        setModule(center + r, center + c, dark);
      }
    }
  }

  // Dark module + format info areas (ISO/IEC 18004: all 15 bits in both copies)
  setModule(n - 8, 8, true);
  // Copy 1 (top-left) & Copy 2 bottom-left: bits 14..9 -> (8,0..5) and (n-1..n-6, 8)
  for (let i = 0; i <= 5; i++) {
    const bit = ((FORMAT_BITS_L_MASK0 >> (14 - i)) & 1) === 1;
    setModule(8, i, bit);
    setModule(n - 1 - i, 8, bit);
  }
  // Bit 8 -> (8, 7) AND (n - 7, 8)
  const bit8 = ((FORMAT_BITS_L_MASK0 >> 8) & 1) === 1;
  setModule(8, 7, bit8);
  setModule(n - 7, 8, bit8);

  // Bits 7 & 6 -> (8, 8) and (7, 8)
  setModule(8, 8, ((FORMAT_BITS_L_MASK0 >> 7) & 1) === 1);
  setModule(7, 8, ((FORMAT_BITS_L_MASK0 >> 6) & 1) === 1);

  // Bits 5..0 -> (5..0, 8)
  for (let i = 0; i < 6; i++) {
    const bit = ((FORMAT_BITS_L_MASK0 >> (5 - i)) & 1) === 1;
    setModule(5 - i, 8, bit);
  }

  // Copy 2 top-right: bits 7..0 -> (8, n-8..n-1)
  for (let i = 0; i < 8; i++) {
    const bit = ((FORMAT_BITS_L_MASK0 >> (7 - i)) & 1) === 1;
    setModule(8, n - 8 + i, bit);
  }

  // Place data + ECC bits in zigzag columns with Mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  let upward = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let i = 0; i < n; i++) {
      const r = upward ? n - 1 - i : i;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (reserved[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          const cw = allCodewords[bitIdx >> 3];
          dark = ((cw >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx += 1;
        }
        if ((r + c) % 2 === 0) dark = !dark;
        grid[r][c] = dark;
      }
    }
    upward = !upward;
  }

  return grid;
}

export function buildQrSvgDataUrl(text: string): string {
  const matrix = buildQrMatrix(text);
  const n = matrix.length;
  // ISO/IEC 18004 standard 4-module quiet zone for reliable phone camera scanning
  const quiet = 4;
  const total = n + quiet * 2;
  const rects: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`);
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><g fill="#000000">${rects.join("")}</g></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
