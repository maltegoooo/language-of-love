// petalCoordinates.js
// Procedurally builds the 22,186 particles of the rose.
//
// Every particle has:
//   aStart  – scattered position it flies in from
//   aBud    – position in the closed bud
//   aTarget – position in the fully bloomed rose
//   aColor  – pink petals / emerald stem & leaves
//   aMeta   – (type, appearDelay, bloomDelay, seed)
//   aCell   – which phrase cell of the 6×6 text atlas is drawn
//   aSize   – world-space word size
//
// The rose is 100% procedural: no models, no textures, just maths.

import { TOTAL_SENTENCES } from "./languageData.js";

export const FLOWER_Y = 0.35; // where the flower head sits
export const ATLAS_GRID = 6;  // 6×6 phrase atlas
export const ATLAS_CELLS = ATLAS_GRID * ATLAS_GRID;

const TAU = Math.PI * 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;

// --- deterministic RNG so the flower is identical on every load -----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Petal layers, outer → inner.
const PETAL_LAYERS = [
  { n: 5, L: 1.86, W: 1.14, tilt: 1.27, cup: 0.36, curl: 0.30, baseR: 0.14, y: 0.02, twist: 0.0 },
  { n: 5, L: 1.64, W: 1.01, tilt: 1.08, cup: 0.36, curl: 0.22, baseR: 0.11, y: 0.04, twist: 0.7 },
  { n: 4, L: 1.42, W: 0.89, tilt: 0.87, cup: 0.38, curl: 0.12, baseR: 0.09, y: 0.06, twist: 1.3 },
  { n: 4, L: 1.19, W: 0.77, tilt: 0.66, cup: 0.41, curl: 0.03, baseR: 0.07, y: 0.08, twist: 1.9 },
  { n: 3, L: 0.97, W: 0.64, tilt: 0.44, cup: 0.43, curl: -0.06, baseR: 0.05, y: 0.10, twist: 2.4 },
  { n: 3, L: 0.77, W: 0.51, tilt: 0.26, cup: 0.46, curl: -0.10, baseR: 0.04, y: 0.12, twist: 2.9 },
];

const LEAVES = [
  { t: 0.36, az: 0.9, L: 0.98, W: 0.22, droop: 0.50, cup: 0.06 },
  { t: 0.60, az: 3.95, L: 0.82, W: 0.19, droop: 0.52, cup: 0.05 },
  { t: 0.22, az: 2.35, L: 0.56, W: 0.14, droop: 0.40, cup: 0.04 },
];

const PETAL_DEEP = [0.52, 0.035, 0.19];
const PETAL_LIGHT = [1.0, 0.44, 0.66];
const GREEN_DEEP = [0.05, 0.36, 0.17];
const GREEN_LIGHT = [0.46, 1.12, 0.68];
const CORE_DEEP = [0.44, 0.03, 0.16];
const CORE_LIGHT = [0.95, 0.28, 0.50];

// --- allocation helper (exact totals, remainder by largest fraction) -----
function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let rem = total - out.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < rem; k++) out[order[k % order.length].i]++;
  return out;
}

// Stem centre line. t=0 at the flower, t=1 at the bottom.
function stemPoint(t) {
  return [
    0.10 * Math.sin(t * 2.2 + 0.4) - 0.06 * t,
    FLOWER_Y - 0.05 - t * 2.62,
    0.09 * Math.sin(t * 1.7 + 0.9),
  ];
}

export function buildRoseParticles() {
  const rng = mulberry32(0x5eed1e);
  const N = TOTAL_SENTENCES;

  const aStart = new Float32Array(N * 3);
  const aBud = new Float32Array(N * 3);
  const aTarget = new Float32Array(N * 3);
  const aColor = new Float32Array(N * 3);
  const aMeta = new Float32Array(N * 4);
  const aCell = new Float32Array(N);
  const aSize = new Float32Array(N);

  let index = 0;

  const startPos = () => {
    // Most words stream in horizontally from the left / right of the frame,
    // like rivers of text converging on the flower; the rest come from a halo.
    if (rng() < 0.72) {
      const side = rng() < 0.5 ? -1 : 1;
      const x = side * (3.2 + Math.pow(rng(), 0.8) * 6.4);
      const y = 0.75 + (rng() + rng() - 1) * 2.3;
      const z = (rng() * 2 - 1) * 2.6;
      return [x, y, z];
    }
    const ang = rng() * TAU;
    const rad = 3.8 + rng() * 6.2;
    return [Math.cos(ang) * rad * 1.35, -0.9 + rng() * 5.0, Math.sin(ang) * rad];
  };

  const push = ({ bud, target, color, delay, bloomDelay, size, type = 0 }) => {
    const i = index++;
    const s = startPos();
    aStart.set(s, i * 3);
    aBud.set(bud, i * 3);
    aTarget.set(target, i * 3);
    aColor.set(color, i * 3);
    aMeta.set([type, delay, bloomDelay, rng()], i * 4);
    aCell[i] = Math.floor(rng() * ATLAS_CELLS);
    aSize[i] = size;
  };

  const mixColor = (a, b, f) => [
    lerp(a[0], b[0], f),
    lerp(a[1], b[1], f),
    lerp(a[2], b[2], f),
  ];

  // --- allocation of the 22,186 sentences --------------------------------
  const counts = allocate(N, [16400, 2400, 2100, 700, 586]);
  const [PETAL_COUNT, STEM_COUNT, LEAF_COUNT, SEPAL_COUNT, CORE_COUNT] = counts;

  // ------------------------------------------------------------------ petals
  const petals = [];
  PETAL_LAYERS.forEach((layer, li) => {
    const offset = li * 0.37 + (li % 2) * 0.21;
    for (let i = 0; i < layer.n; i++) {
      petals.push({
        ...layer,
        layer: li,
        az: offset + (i * TAU) / layer.n + (rng() - 0.5) * 0.10,
        L: layer.L * (0.97 + rng() * 0.07),
        W: layer.W * (0.95 + rng() * 0.10),
      });
    }
  });

  const petalWeights = petals.map((p) => p.L * p.W);
  const petalCounts = allocate(PETAL_COUNT, petalWeights);
  const totalPetalWeight = petalWeights.reduce((a, b) => a + b, 0);

  petals.forEach((p, pi) => {
    const li = p.layer;
    const k = li / (PETAL_LAYERS.length - 1); // 0 outer → 1 inner
    const n = petalCounts[pi];

    for (let j = 0; j < n; j++) {
      // biased sampling — most fill the petal, a few trace its rim
      const rim = rng() < 0.15;
      const u = rim
        ? (rng() < 0.5 ? -1 : 1) * (0.90 + rng() * 0.10)
        : rng() * 2 - 1;
      const v = clamp01(rng());

      const wv = Math.pow(
        Math.sin(Math.PI * Math.min(0.985, Math.max(0.02, 0.025 + v * 0.95))),
        0.72
      );
      const x = u * p.W * wv;
      const y = v * p.L;
      const z =
        -p.cup * p.W * u * u * Math.sin(Math.PI * v) +
        p.curl * v * v * p.L;

      // tilt the petal outward, then spin it around the flower axis
      const ct = Math.cos(p.tilt);
      const st = Math.sin(p.tilt);
      const y1 = y * ct - z * st;
      const z1 = y * st + z * ct;
      const ca = Math.cos(p.az);
      const sa = Math.sin(p.az);
      const tx = x * ca + z1 * sa + sa * p.baseR;
      const tz = -x * sa + z1 * ca + ca * p.baseR;
      const ty = FLOWER_Y + p.y + y1;

      // closed bud: wrap every petal tightly into a teardrop
      const prof = Math.pow(
        Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, 0.08 + v * 0.86))),
        0.78
      );
      const radScale = 1.0 - 0.55 * k;
      const wrapHalf = 1.15 - 0.50 * k;
      const angle = p.az + li * 0.45 + u * wrapHalf + v * 0.55;
      const r = 0.68 * prof * radScale;
      const bx = Math.sin(angle) * r;
      const bz = Math.cos(angle) * r;
      const by = FLOWER_Y + 0.02 + v * 1.52 - 0.04 * li;

      // colour — deep crimson near the base, rosy light at the rim
      const f = clamp01(
        0.16 +
          0.46 * v +
          0.30 * Math.abs(u) +
          0.10 * k +
          (rng() - 0.5) * 0.22
      );
      const color = mixColor(PETAL_DEEP, PETAL_LIGHT, f);

      const hueRoll = rng();
      const size =
        0.060 * (0.72 + rng() * 0.62) * (hueRoll < 0.055 ? 2.1 : 1.0);

      push({
        bud: [bx, by, bz],
        target: [tx, ty, tz],
        color,
        delay: rng() * 0.60,
        bloomDelay: k * 0.30 + rng() * 0.08,
        size,
      });
    }
  });

  // ------------------------------------------------------------------- stem
  for (let j = 0; j < STEM_COUNT; j++) {
    const t = rng(); // 0 flower → 1 bottom
    const base = stemPoint(t);
    const strand = rng() < 0.5 ? 0 : 1;
    const ang = t * 46 + strand * Math.PI + (rng() - 0.5) * 0.4;
    const braidR = 0.040 + rng() * 0.012;
    const px = base[0] + Math.cos(ang) * braidR + (rng() - 0.5) * 0.012;
    const pz = base[2] + Math.sin(ang) * braidR + (rng() - 0.5) * 0.012;
    const py = base[1] + (rng() - 0.5) * 0.02;

    const f = clamp01(
      0.30 + 0.45 * rng() + (strand === 0 ? 0.18 : 0.0) + 0.15 * (1 - t)
    );
    const color = mixColor(GREEN_DEEP, GREEN_LIGHT, f);

    push({
      bud: [px, py, pz],
      target: [px, py, pz],
      color,
      delay: 0.28 + t * 0.50 + rng() * 0.04,
      bloomDelay: 0.3,
      size: 0.052 * (0.78 + rng() * 0.55),
    });
  }

  // ------------------------------------------------------------------ leaves
  const leafWeights = LEAVES.map((l) => l.L * l.W);
  const leafCounts = allocate(LEAF_COUNT, leafWeights);

  LEAVES.forEach((leaf, li) => {
    const base = stemPoint(leaf.t);
    const dirx = Math.cos(leaf.az);
    const dirz = Math.sin(leaf.az);
    const sidex = -dirz;
    const sidez = dirx;

    for (let j = 0; j < leafCounts[li]; j++) {
      const midrib = rng() < 0.10;
      const rim = rng() < 0.20;
      const u = midrib
        ? (rng() - 0.5) * 0.08
        : rim
        ? (rng() < 0.5 ? -1 : 1) * (0.88 + rng() * 0.12)
        : rng() * 2 - 1;
      const v = rng();

      const wv = Math.pow(
        Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, 0.04 + v * 0.92))),
        0.75
      );
      const radial = v * leaf.L;
      const px =
        base[0] + dirx * radial + sidex * u * leaf.W * wv;
      const pz =
        base[2] + dirz * radial + sidez * u * leaf.W * wv;
      const py =
        base[1] -
        leaf.droop * v * v * leaf.L +
        leaf.cup * leaf.W * u * u * Math.sin(Math.PI * v) +
        0.02;

      const f = clamp01(
        (midrib ? 0.9 : 0.30) +
          0.34 * Math.abs(u) +
          0.24 * v +
          (rng() - 0.5) * 0.20
      );
      const color = mixColor(GREEN_DEEP, GREEN_LIGHT, f);

      push({
        bud: [px, py, pz],
        target: [px, py, pz],
        color,
        delay: 0.52 + rng() * 0.24 + leaf.t * 0.08,
        bloomDelay: 0.3,
        size: 0.056 * (0.78 + rng() * 0.55),
      });
    }
  });

  // ------------------------------------------------------------------ sepals
  const SEPALS = 5;
  const sepalCounts = allocate(SEPAL_COUNT, new Array(SEPALS).fill(1));
  for (let s = 0; s < SEPALS; s++) {
    const az = 0.4 + (s * TAU) / SEPALS + (rng() - 0.5) * 0.12;
    const L = 0.66 + rng() * 0.08;
    const W = 0.18 + rng() * 0.03;
    for (let j = 0; j < sepalCounts[s]; j++) {
      const u = rng() * 2 - 1;
      const v = rng();

      // bloom: thin green leaf-like petal drooping under the flower
      const wv = Math.pow(
        Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, 0.05 + v * 0.90))),
        0.75
      );
      const lx = u * W * wv;
      const ly = v * L;
      const lz = -0.25 * W * u * u * Math.sin(Math.PI * v) + 0.46 * v * v * L;
      const tilt = 1.5;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const y1 = ly * ct - lz * st;
      const z1 = ly * st + lz * ct;
      const ca = Math.cos(az);
      const sa = Math.sin(az);
      const tx = lx * ca + z1 * sa + sa * 0.11;
      const tz = -lx * sa + z1 * ca + ca * 0.11;
      const ty = FLOWER_Y - 0.03 + y1;

      // bud: hugging the teardrop, tips flaring out
      const bangle = az + u * 0.55 + v * 0.16;
      const br = 0.56 + 0.24 * v;
      const bx = Math.sin(bangle) * br;
      const bz = Math.cos(bangle) * br;
      const by = FLOWER_Y - 0.02 + v * 1.05;

      const f = clamp01(0.32 + 0.34 * Math.abs(u) + 0.28 * v + (rng() - 0.5) * 0.2);
      const color = mixColor(GREEN_DEEP, GREEN_LIGHT, f);

      push({
        bud: [bx, by, bz],
        target: [tx, ty, tz],
        color,
        delay: 0.36 + rng() * 0.20,
        bloomDelay: rng() * 0.08,
        size: 0.054 * (0.78 + rng() * 0.5),
      });
    }
  }

  // ------------------------------------------------------------------- heart
  for (let j = 0; j < CORE_COUNT; j++) {
    const t = rng();
    const a = t * Math.PI * 7 + (rng() - 0.5) * 0.8;
    const rr = 0.05 + 0.30 * t;
    const ox = Math.cos(a) * rr;
    const oz = Math.sin(a) * rr;
    const oy = FLOWER_Y + 0.10 + t * 0.72 + (rng() - 0.5) * 0.05;

    const f = clamp01(0.25 + 0.45 * rng());
    const color = mixColor(CORE_DEEP, CORE_LIGHT, f);

    push({
      bud: [ox * 0.9, oy, oz * 0.9],
      target: [ox, oy, oz],
      color,
      delay: rng() * 0.5,
      bloomDelay: 0.25 + rng() * 0.12,
      size: 0.044 * (0.78 + rng() * 0.5),
    });
  }

  return {
    count: index,
    aStart,
    aBud,
    aTarget,
    aColor,
    aMeta,
    aCell,
    aSize,
  };
}
