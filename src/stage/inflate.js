/** Unpacks gzip data where the browser has no DecompressionStream (Safari before 16.4). */
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const LENGTH = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
];
const LENGTH_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DISTANCE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145,
  8193, 12289, 16385, 24577,
];
const DISTANCE_BITS = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];
const damaged = () => new Error("model file is damaged");

/** Canonical Huffman code: how many codes each length has, and the symbols in code order. */
function tree(lengths) {
  const count = new Uint16Array(16),
    next = new Uint16Array(16),
    symbols = new Uint16Array(lengths.length);
  for (const l of lengths) count[l]++;
  count[0] = 0;
  for (let l = 1, sum = 0; l < 16; l++) {
    next[l] = sum;
    sum += count[l];
  }
  lengths.forEach((l, s) => {
    if (l) symbols[next[l]++] = s;
  });
  return { count, symbols };
}
const filled = (n, ...runs) => {
  const lengths = new Uint8Array(n);
  for (const [from, to, l] of runs) lengths.fill(l, from, to);
  return lengths;
};
const FIXED = {
  lit: tree(filled(288, [0, 144, 8], [144, 256, 9], [256, 280, 7], [280, 288, 8])),
  dist: tree(filled(30, [0, 30, 5])),
};

/** @param {Uint8Array} src gzip data  @param {number} bytes length of the unpacked data */
export function gunzip(src, bytes) {
  if (src[0] !== 0x1f || src[1] !== 0x8b || src[2] !== 8) throw damaged();
  const flags = src[3];
  let pos = 10;
  if (flags & 4) pos += 2 + (src[pos] | (src[pos + 1] << 8));
  if (flags & 8) while (src[pos++]);
  if (flags & 16) while (src[pos++]);
  if (flags & 2) pos += 2;

  const out = new Uint8Array(bytes);
  let at = 0,
    hold = 0,
    have = 0;
  const bits = (need) => {
    let v = hold;
    while (have < need) {
      v |= src[pos++] << have;
      have += 8;
    }
    hold = v >>> need;
    have -= need;
    return v & ((1 << need) - 1);
  };
  const symbol = ({ count, symbols }) => {
    for (let len = 1, code = 0, first = 0, index = 0; len < 16; len++) {
      code |= bits(1);
      const n = count[len];
      if (code - n < first) return symbols[index + code - first];
      index += n;
      first = (first + n) << 1;
      code <<= 1;
    }
    throw damaged();
  };
  const dynamic = () => {
    const lits = bits(5) + 257,
      dists = bits(5) + 1,
      codes = bits(4) + 4,
      first = new Uint8Array(19);
    for (let i = 0; i < codes; i++) first[ORDER[i]] = bits(3);
    const code = tree(first),
      lengths = new Uint8Array(lits + dists);
    for (let i = 0; i < lengths.length;) {
      const s = symbol(code);
      if (s < 16) lengths[i++] = s;
      else {
        const l = s === 16 ? lengths[i - 1] : 0;
        for (let n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); n--;) lengths[i++] = l;
      }
    }
    return { lit: tree(lengths.subarray(0, lits)), dist: tree(lengths.subarray(lits)) };
  };

  for (let last = 0; !last;) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      hold = have = 0; // the rest of the byte is padding
      const n = src[pos] | (src[pos + 1] << 8);
      out.set(src.subarray(pos + 4, pos + 4 + n), at);
      at += n;
      pos += 4 + n;
      continue;
    }
    if (type === 3) throw damaged();
    const { lit, dist } = type === 1 ? FIXED : dynamic();
    for (;;) {
      const s = symbol(lit);
      if (s === 256) break;
      if (s < 256) {
        out[at++] = s;
        continue;
      }
      let n = LENGTH[s - 257] + bits(LENGTH_BITS[s - 257]);
      const d = symbol(dist);
      for (let from = at - DISTANCE[d] - bits(DISTANCE_BITS[d]); n--;) out[at++] = out[from++];
    }
  }
  if (at !== bytes) throw new Error("model file is incomplete");
  return out;
}
