import Svg, { Path, Rect } from 'react-native-svg';

/**
 * Self-contained ISO/IEC 18004 QR Code Version 2-L (25x25 modules, up to 32 bytes)
 * rendered with react-native-svg — requires zero native rebuilds or external packages.
 */
const SIZE = 25;
const TOTAL_CODEWORDS = 44;
const DATA_CODEWORDS = 34;
const ECC_CODEWORDS = 10;

// Precompute GF(256) log/exp tables with primitive polynomial 0x11d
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
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function reedSolomonGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

const RS_GEN_10 = reedSolomonGenerator(ECC_CODEWORDS);

function computeEcc(data) {
  const rem = new Uint8Array(ECC_CODEWORDS);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    for (let i = 0; i < ECC_CODEWORDS - 1; i++) {
      rem[i] = rem[i + 1] ^ gfMul(RS_GEN_10[i + 1], factor);
    }
    rem[ECC_CODEWORDS - 1] = gfMul(RS_GEN_10[ECC_CODEWORDS], factor);
  }
  return rem;
}

function encodeCodewords(text) {
  const bytes = Array.from(String(text).slice(0, 32)).map((c) => c.charCodeAt(0) & 0xff);
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  // Byte mode indicator (0100) + 8-bit character count
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  // Terminator (up to 4 zeros) + pad to byte boundary
  const maxBits = DATA_CODEWORDS * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(DATA_CODEWORDS);
  for (let i = 0; i < bits.length / 8; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
    data[i] = b;
  }
  const pads = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < DATA_CODEWORDS; i++, p ^= 1) {
    data[i] = pads[p];
  }

  const ecc = computeEcc(data);
  const all = new Uint8Array(TOTAL_CODEWORDS);
  all.set(data, 0);
  all.set(ecc, DATA_CODEWORDS);
  return all;
}

function buildMatrix(text) {
  const grid = Array.from({ length: SIZE }, () => new Uint8Array(SIZE));
  const reserved = Array.from({ length: SIZE }, () => new Uint8Array(SIZE));

  const setModule = (r, c, val) => {
    grid[r][c] = val ? 1 : 0;
    reserved[r][c] = 1;
  };

  const placeFinder = (row, col) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = row + r;
        const cc = col + c;
        if (rr < 0 || rr >= SIZE || cc < 0 || cc >= SIZE) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6);
        const inInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setModule(rr, cc, inOuter || inInner ? 1 : 0);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, SIZE - 7);
  placeFinder(SIZE - 7, 0);

  // Version 2 alignment pattern at center (18, 18)
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
      setModule(18 + r, 18 + c, dark ? 1 : 0);
    }
  }

  // Timing patterns
  for (let i = 8; i < SIZE - 8; i++) {
    if (!reserved[6][i]) setModule(6, i, i % 2 === 0 ? 1 : 0);
    if (!reserved[i][6]) setModule(i, 6, i % 2 === 0 ? 1 : 0);
  }

  // Dark module & reserve format info areas
  setModule(SIZE - 8, 8, 1);
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) reserved[8][i] = 1;
    if (!reserved[i][8]) reserved[i][8] = 1;
  }
  for (let i = 0; i < 8; i++) {
    if (!reserved[8][SIZE - 1 - i]) reserved[8][SIZE - 1 - i] = 1;
    if (!reserved[SIZE - 1 - i][8]) reserved[SIZE - 1 - i][8] = 1;
  }

  // Place data bits with mask 0 ((r + c) % 2 === 0)
  const codewords = encodeCodewords(text);
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < SIZE; vert++) {
      const r = upward ? SIZE - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (reserved[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        if ((r + c) % 2 === 0) bit ^= 1;
        grid[r][c] = bit;
      }
    }
    upward = !upward;
  }

  // Format bits for ECC Level L (01) + Mask 0 (000) => 0x77c4
  const formatBits = 0x77c4;
  const fCoords1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  for (let i = 0; i < 15; i++) {
    const bit = (formatBits >> i) & 1;
    const [r, c] = fCoords1[i];
    grid[r][c] = bit;
    if (i < 7) grid[SIZE - 1 - i][8] = bit;
    else grid[8][SIZE - 15 + i] = bit;
  }

  return grid;
}

export default function QrCodeSvg({ value = 'PETCARE', size = 168, fg = '#231F1B', bg = '#FFFFFF' }) {
  const matrix = buildMatrix(value);
  let d = '';
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (matrix[r][c]) {
        d += `M${c},${r}h1v1h-1z`;
      }
    }
  }

  return (
    <Svg width={size} height={size} viewBox={`-2 -2 ${SIZE + 4} ${SIZE + 4}`}>
      <Rect x="-2" y="-2" width={SIZE + 4} height={SIZE + 4} rx="2" fill={bg} />
      <Path d={d} fill={fg} />
    </Svg>
  );
}
