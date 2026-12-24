// The flowers and kitchen plants people grow, for the same sheet the meadow's are on (herbs.ts): each a kind
// that can be named, painted whole, leaf and bud and all, three cells of it. What is a color in a border (a
// red hollyhock, a white one) is a cell of its own, so whoever plants it says which. When each is up is the
// client's (render/flora.ts).
import type { Easel, P2 } from './easel';
import { mixHex, vary } from './geometry';
import {
  along,
  blades,
  fullHead,
  goblet,
  hand,
  LEAF,
  LEAF_DEEP,
  rosette,
  saucer,
  STEM,
  STEM_DEEP,
  stem,
  sway,
  TAU,
  UP,
  type Herb,
  type Ink,
  type Rnd,
} from './herbBrushes';

/** The gray green of what comes from dry hills: lavender, pinks, sage. */
const SAGE = 0x9db193;
const SAGE_DEEP = 0x647f6c;

// Spring.

function snowdrop(e: Easel, r: Rnd, v: number): void {
  blades(e, r, 7 + v, 0.62, 0.34, 0x55806a, 0x9dba94, 0.034);
  for (let k = 0; k < 6; k++) {
    const x = -0.36 + (0.72 * k) / 5 + sway(r, 0.05);
    const y = 0.62 + r() * 0.3;
    // Over at the top like a shepherd's crook, the flower hanging from it.
    const d = k % 2 ? 1 : -1;
    e.line(
      [
        [x * 0.55, 0],
        [x * 0.85, y * 0.6],
        [x, y],
        [x + d * 0.045, y + 0.012],
        [x + d * 0.066, y - 0.04],
      ],
      0.02,
      0.014,
      0x55806a,
      0x8fb07c,
    );
    const fx = x + d * 0.07;
    e.petal = true;
    e.leaf(fx - 0.012, y - 0.05, -UP - 0.32, 0.17, 0.075, 0xd8e0ea, 0xfffffb, 0.6);
    e.leaf(fx + 0.012, y - 0.05, -UP + 0.32, 0.17, 0.075, 0xdfe6ef, 0xfffffb, 0.6);
    e.leaf(fx, y - 0.045, -UP, 0.175, 0.07, 0xe9eef2, 0xfffffb, 0.62);
    e.petal = false;
    e.oval(fx, y - 0.05, 0.024, 0.02, 0x7fa457);
  }
}

function crocus(e: Easel, r: Rnd, v: number): void {
  blades(e, r, 9, 0.5, 0.36, STEM_DEEP, 0x8fb668, 0.022);
  const ink: Ink = (
    [
      [0xa97fdb, 0x5c3a9c],
      [0xffcf3a, 0xd98f1c],
      [0xfbf6ff, 0xb9a6dc],
    ] as const
  )[v]!;
  const heads: P2[] = [
    [-0.32, 0.32],
    [0.3, 0.4],
    [-0.1, 0.52],
    [0.12, 0.24],
    [-0.2, 0.16],
  ];
  for (const [x, y] of heads) {
    e.line(
      [
        [x * 0.6, 0],
        [x, y],
      ],
      0.026,
      0.03,
      0xcfd9c0,
      ink[0],
    );
    e.petal = true;
    goblet(e, r, x, y, 0.2, 0.36, ink);
    e.petal = false;
    e.line(
      [
        [x, y + 0.24],
        [x + 0.01, y + 0.37],
      ],
      0.018,
      0.026,
      0xf6a21d,
    );
  }
}

function daffodil(e: Easel, r: Rnd, v: number): void {
  blades(e, r, 9, 0.68, 0.3, 0x4d7d56, 0x93b771, 0.032);
  const petal: Ink = (
    [
      [0xffe04a, 0xe0a81f],
      [0xfdf3cf, 0xdcc98c],
      [0xfffdf2, 0xcfd3cf],
    ] as const
  )[v]!;
  const trumpet: Ink = (
    [
      [0xffc21f, 0xd98a12],
      [0xff9a2e, 0xd5641a],
      [0xffd63a, 0xdf9f1c],
    ] as const
  )[v]!;
  const heads: P2[] = [
    [-0.24, 0.84],
    [0.14, 0.9],
    [0.33, 0.66],
    [-0.06, 0.66],
  ];
  for (const [x, y] of heads) stem(e, r, x * 0.35, x, y, 0.018, 0x4d7d56, 0x86ac62);
  for (const [x, y] of heads) {
    const d = x < 0 ? -1 : 1;
    e.petal = true;
    e.petals(x, y, 0.13, 6, 0.085, 0.92, petal[0], petal[1], r(), 0.55);
    // The trumpet, looking a little down and to its side.
    const [tx, ty] = [x + d * 0.03, y - 0.012];
    e.oval(tx, ty, 0.056, 0.05, trumpet[0], trumpet[1]);
    e.oval(tx + d * 0.012, ty - 0.002, 0.032, 0.028, trumpet[1], mixHex(trumpet[1], 0x7a3a10, 0.5));
    e.petal = false;
  }
}

function tulip(e: Easel, r: Rnd, v: number): void {
  const ink: Ink = (
    [
      [0xf2503c, 0xa31f2c],
      [0xffd54a, 0xe08a28],
      [0xfbdfe2, 0xd9698c],
    ] as const
  )[v]!;
  const heads: P2[] = v
    ? [
        [-0.27, 0.6],
        [0.27, 0.68],
        [-0.03, 0.74],
        [0.1, 0.5],
      ]
    : [
        [0.26, 0.58],
        [-0.22, 0.72],
        [0.05, 0.66],
        [-0.36, 0.48],
      ];
  // Broad leaves that fold round the stems.
  for (let k = 0; k < 6; k++) {
    const x = sway(r, 0.26);
    e.leaf(x, 0, UP - x * 1.5 + sway(r, 0.2), 0.42 + 0.14 * r(), 0.1, 0x4c7c5c, vary(0x8db47c, r, 1), 0.45);
  }
  for (const [x, y] of heads) stem(e, r, x * 0.5, x, y, 0.02, 0x4c7c5c, 0x8db47c);
  e.petal = true;
  for (const [x, y] of heads) {
    goblet(e, r, x, y - 0.01, 0.17, 0.24, ink);
    if (v === 0) e.oval(x - 0.03, y + 0.13, 0.012, 0.04, 0xff8a62, ink[0]);
  }
  e.petal = false;
}

function forgetMeNot(e: Easel, r: Rnd, v: number): void {
  rosette(e, r, 13, 0.4, 0.12, LEAF_DEEP, 0x82a865);
  for (let k = 0; k < 26; k++) {
    const x = sway(r, 0.4);
    const y = 0.04 + r() * 0.42 * (1 - x * x * 2.6);
    e.leaf(x, y, UP - x * 1.6 + sway(r, 0.5), 0.2, 0.082, LEAF_DEEP, vary(0x8db36c, r, 1), 0.55);
  }
  const ink: Ink = (
    [
      [0x86b2f0, 0x4a74c4],
      [0x9cc0f6, 0x5c84cf],
      [0xf2b7d2, 0xc4749f],
    ] as const
  )[v]!;
  for (let k = 0; k < 40; k++) {
    const a = Math.PI * r();
    const d = 0.3 + 0.62 * Math.sqrt(r());
    const [x, y] = [Math.cos(a) * d * 0.44, 0.18 + Math.sin(a) * d * 0.72];
    e.petal = true;
    e.petals(x, y, 0.045, 5, 0.044, 0.85, ink[0], ink[1], r() * 6, 0.7);
    e.oval(x, y, 0.012, 0.011, 0xffe26a);
    e.petal = false;
  }
}

// Early summer.

function iris(e: Easel, r: Rnd, v: number): void {
  // A fan of swords.
  for (let k = 0; k < 9; k++) {
    const a = UP + (k - 4) * 0.13 + sway(r, 0.05);
    e.leaf((k - 4) * 0.045, 0, a, 0.52 + 0.2 * r(), 0.07, 0x4d7d63, vary(0x92b487, r, 1), 0.4);
  }
  const ink: Ink = (
    [
      [0x9c86e0, 0x4c3a9e],
      [0xffdf6a, 0xc98a2a],
      [0xe8ecfb, 0x93a5dc],
    ] as const
  )[v]!;
  const heads: P2[] = [
    [-0.2, 0.7],
    [0.19, 0.84],
    [0.0, 0.54],
  ];
  for (const [x, y] of heads) stem(e, r, x * 0.45, x, y, 0.02, 0x4d7d63, 0x8caf72);
  for (const [x, y] of heads) {
    e.petal = true;
    // Three falls hang, two standards stand and arch together.
    e.leaf(x - 0.01, y, Math.PI + 0.5, 0.15, 0.1, ink[1], ink[0], 0.62);
    e.leaf(x + 0.01, y, -0.5, 0.15, 0.1, ink[1], ink[0], 0.62);
    e.leaf(x - 0.035, y, UP + 0.2, 0.17, 0.085, ink[1], ink[0], 0.6);
    e.leaf(x + 0.035, y, UP - 0.2, 0.17, 0.085, ink[1], mixHex(ink[0], 0xffffff, 0.2), 0.6);
    e.leaf(x, y + 0.012, -UP, 0.16, 0.105, mixHex(ink[1], ink[0], 0.3), ink[0], 0.62);
    e.oval(x, y - 0.03, 0.012, 0.036, 0xffd95a, 0xe0a030);
    e.petal = false;
  }
}

function peony(e: Easel, r: Rnd, v: number): void {
  // A shoulder of broad leaves to lie on.
  for (let k = 0; k < 16; k++) {
    const x = sway(r, 0.34);
    e.leaf(x, 0.02 + r() * 0.32, UP - x * 2 + sway(r, 0.4), 0.26, 0.11, 0x386447, vary(0x6f9a5a, r, 1), 0.5);
  }
  const ink: Ink = (
    [
      [0xf9b6cb, 0xd65f88],
      [0xcf3d5c, 0x7e1a38],
      [0xfff3e2, 0xe7b9a6],
    ] as const
  )[v]!;
  const heads: P2[] = [
    [-0.23, 0.6],
    [0.22, 0.52],
    [0.01, 0.82],
  ];
  for (const [x, y] of heads) stem(e, r, x * 0.4, x, y, 0.022, 0x386447, 0x7fa05c);
  e.oval(0.37, 0.72, 0.05, 0.052, mixHex(ink[0], 0x9db572, 0.4), 0x5d8350);
  stem(e, r, 0.2, 0.37, 0.69, 0.014, 0x386447, 0x7fa05c);
  e.petal = true;
  for (const [x, y] of heads) fullHead(e, r, x, y, 0.155, ink, 9, 3);
  e.petal = false;
}

function lupin(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 9; k++)
    hand(e, r, sway(r, 0.3), 0.06 + r() * 0.26, 0.15, 7, 0x44754f, k % 3 ? LEAF : 0x8fb468);
  const ink: Ink = (
    [
      [0xf58fb0, 0xc94a7c],
      [0x8a7be0, 0x4b3fa6],
      [0xffe08a, 0xe0a13c],
    ] as const
  )[v]!;
  const tip = ([0xfdf0d8, 0xd9d6fb, 0xfff6d2] as const)[v]!;
  const spires: P2[] = [
    [-0.3, 0.68],
    [0.27, 0.78],
    [-0.04, 0.96],
    [0.11, 0.6],
  ];
  for (const [x, top] of spires) {
    const p = stem(e, r, x * 0.5, x, top, 0.022, 0x44754f, STEM);
    e.petal = true;
    const rows = 12;
    for (let k = rows; k >= 0; k--) {
      const q = k / rows;
      const [cx, cy] = along(p, 0.4 + 0.59 * q);
      const w = 0.05 * (1 - 0.76 * q) + 0.007;
      // A whorl of little sails, their backs in shade, the next one clear of it.
      for (const d of [-1, 1, -0.45, 0.45])
        e.oval(
          cx + d * w + sway(r, 0.004),
          cy - Math.abs(d) * 0.007 + sway(r, 0.004),
          w * 0.46 + 0.004,
          0.017,
          mixHex(ink[0], tip, (Math.abs(d) < 0.5 ? 0.35 : 0.08) + 0.5 * q),
          mixHex(ink[1], ink[0], 0.8 * q),
          d * 0.7,
        );
    }
    e.petal = false;
  }
}

function delphinium(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 8; k++)
    hand(e, r, sway(r, 0.22), 0.03 + r() * 0.26, 0.13, 5, 0x40704c, k % 2 ? LEAF : 0x86ab62);
  const ink: Ink = (
    [
      [0x5f86ea, 0x2b43a8],
      [0xa7c6fb, 0x6a8fdc],
      [0xb79cec, 0x6a4bb4],
    ] as const
  )[v]!;
  const spires: P2[] = v
    ? [
        [-0.2, 0.8],
        [0.05, 0.98],
        [0.26, 0.7],
      ]
    : [
        [0.18, 0.96],
        [-0.08, 0.84],
        [-0.3, 0.64],
      ];
  for (const [x, top] of spires) {
    const p = stem(e, r, x * 0.45, x, top, 0.018, 0x40704c, STEM);
    const n = 15;
    for (let k = n; k >= 0; k--) {
      const q = k / n;
      const [cx, cy] = along(p, 0.36 + 0.63 * q);
      const w = 0.052 * (1 - q * 0.75);
      const d = [0, 1, -1][k % 3]!;
      e.petal = true;
      if (q > 0.86) e.oval(cx + d * w * 0.5, cy, 0.013, 0.015, mixHex(ink[1], 0x8caf72, 0.35), ink[1]);
      else {
        e.petals(cx + d * w, cy, 0.05 * (1 - q * 0.45), 5, 0.045, 0.85, ink[0], ink[1], r() * 6, 0.66);
        // The bee in the middle of each.
        e.oval(cx + d * w, cy, 0.011, 0.01, v === 1 ? 0x3d3a5c : 0xfdfbf0);
      }
      e.petal = false;
    }
  }
}

function lavender(e: Easel, r: Rnd, v: number): void {
  // A gray cushion, clipped once a year; its last cell is the cushion alone.
  const n = v === 2 ? 46 : 26;
  for (let k = 0; k < n; k++) {
    const a = 0.12 + (Math.PI - 0.24) * r();
    const l = (v === 2 ? 0.36 : 0.34) * (0.7 + 0.4 * r());
    e.leaf(Math.cos(a) * 0.1, 0.02, a, l, 0.036, SAGE_DEEP, vary(SAGE, r, 1), 0.6);
  }
  if (v === 2) return;
  const ink: Ink = v ? [0xb79be8, 0x7a5cc0] : [0x9a7fdc, 0x5b3fa8];
  for (let k = 0; k < 17; k++) {
    const x = -0.42 + (0.84 * k) / 16 + sway(r, 0.03);
    const y = 0.92 - 0.55 * x * x - 0.24 * r();
    const p = stem(e, r, x * 0.3, x, y, 0.011, SAGE_DEEP, 0xa9bd92);
    e.petal = true;
    for (let j = 0; j < 6; j++) {
      const [cx, cy] = along(p, 0.76 + 0.045 * j);
      e.oval(cx + (j % 2 ? 0.007 : -0.007), cy, 0.021 - j * 0.0016, 0.02, ink[0], ink[1]);
    }
    e.petal = false;
  }
}

function catmint(e: Easel, r: Rnd, v: number): void {
  // It never stands up straight: out over the edge of the path on every side.
  for (let k = 0; k < 26; k++) {
    const x = sway(r, 0.42);
    e.oval(
      x,
      0.05 + r() * 0.3 * (1 - x * x * 2.4),
      0.05,
      0.036,
      vary(0x9ab583, r, 1),
      0x5f8263,
      sway(r, 0.6),
    );
  }
  const ink: Ink = v === 1 ? [0xb9a7ec, 0x8468c4] : [0x96a0ee, 0x5a62bd];
  for (let k = 0; k < 13; k++) {
    const x = -0.46 + (0.92 * k) / 12 + sway(r, 0.03);
    const y = 0.86 - 2.3 * x * x + sway(r, 0.08);
    const p = stem(e, r, x * 0.45, x, Math.max(0.18, y), 0.014, 0x5f8263, 0x9ab583);
    e.petal = true;
    for (let j = 0; j < 8; j++) {
      const [cx, cy] = along(p, 0.45 + 0.078 * j);
      const s = 0.024 - j * 0.0017;
      e.oval(cx - s * 0.7, cy, s, 0.017, ink[0], ink[1]);
      e.oval(cx + s * 0.7, cy + 0.008, s, 0.017, mixHex(ink[0], 0xffffff, 0.18), ink[1]);
    }
    e.petal = false;
  }
}

function pinks(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 34; k++) {
    const a = 0.1 + (Math.PI - 0.2) * r();
    e.leaf(sway(r, 0.2), 0.01, a, 0.24 + 0.16 * r(), 0.028, 0x5f8578, vary(0xa3bdac, r, 1), 0.5);
  }
  const ink: Ink = (
    [
      [0xff8fb6, 0xd1447c],
      [0xfff4f4, 0xe59ab4],
      [0xd9376a, 0x861a40],
    ] as const
  )[v]!;
  for (let k = 0; k < 9; k++) {
    const x = -0.38 + (0.76 * k) / 8 + sway(r, 0.04);
    const y = 0.56 + 0.34 * r() - x * x * 0.7;
    stem(e, r, x * 0.4, x, y, 0.013, 0x5f8578, 0xa3bdac);
    e.petal = true;
    e.petals(x, y, 0.095, 7, 0.08, 0.72, ink[0], ink[1], r() * 6, 0.78);
    e.oval(x, y, 0.02, 0.016, v === 2 ? 0xf6c4d4 : 0x9c1f4c);
    e.petal = false;
  }
}

// High summer.

function geranium(e: Easel, r: Rnd, v: number): void {
  // Round leaves, each with its darker ring, and balls of flowers on stalks over them.
  for (let k = 0; k < 15; k++) {
    const x = sway(r, 0.38);
    const y = 0.08 + r() * 0.42 * (1 - x * x * 2);
    const s = 0.09 + r() * 0.03;
    e.oval(x, y, s, s * 0.8, vary(0x7faa52, r, 1), LEAF_DEEP);
    e.oval(x, y - s * 0.08, s * 0.55, s * 0.36, 0x4f7f47, 0x5d8c4c);
    e.oval(x, y - s * 0.12, s * 0.28, s * 0.18, 0x86b158);
  }
  const ink: Ink = (
    [
      [0xff4f3c, 0xb51f28],
      [0xff93b0, 0xd44a7e],
      [0xfffaf0, 0xe3b9b4],
    ] as const
  )[v]!;
  const heads: P2[] =
    v === 1
      ? [
          [-0.27, 0.7],
          [0.06, 0.86],
          [0.31, 0.66],
          [-0.04, 0.58],
        ]
      : [
          [0.27, 0.76],
          [-0.12, 0.84],
          [-0.34, 0.6],
          [0.08, 0.6],
        ];
  for (const [x, y] of heads) stem(e, r, x * 0.45, x, y - 0.05, 0.016, STEM_DEEP, 0x8fb45c);
  e.petal = true;
  for (const [x, y] of heads) {
    e.oval(x, y, 0.105, 0.09, mixHex(ink[0], ink[1], 0.4), ink[1]);
    for (let k = 0; k < 13; k++) {
      const a = k * 2.4;
      const d = 0.088 * Math.sqrt((k + 0.5) / 13);
      e.petals(
        x + Math.cos(a) * d,
        y + 0.008 + Math.sin(a) * d * 0.85,
        0.036,
        5,
        0.034,
        0.9,
        ink[0],
        ink[1],
        r() * 6,
        0.7,
      );
    }
  }
  e.petal = false;
}

function marigold(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 24; k++) {
    const x = sway(r, 0.3);
    e.leaf(
      x,
      0.02 + r() * 0.36,
      UP - x * 2.2 + sway(r, 0.5),
      0.2,
      0.062,
      LEAF_DEEP,
      vary(0x86ad54, r, 1),
      0.6,
    );
  }
  const ink: Ink = (
    [
      [0xff9a2a, 0xd45c14],
      [0xffc832, 0xdf8a18],
      [0xffe678, 0xe0b23a],
    ] as const
  )[v]!;
  const heads: P2[] = [
    [-0.33, 0.52],
    [0.32, 0.58],
    [-0.1, 0.84],
    [0.14, 0.78],
    [0.02, 0.5],
    [-0.24, 0.72],
  ];
  for (const [x, y] of heads) stem(e, r, x * 0.45, x, y, 0.016, STEM_DEEP, 0x8fb45c);
  e.petal = true;
  for (const [x, y] of heads) {
    e.petals(x, y, 0.105, 13, 0.042, 0.78, ink[0], ink[1], r() * 6, 0.72);
    e.petals(x, y + 0.008, 0.066, 9, 0.036, 0.78, mixHex(ink[0], 0xffffff, 0.16), ink[1], r() * 6, 0.72);
    e.oval(x, y + 0.008, 0.026, 0.022, v === 0 ? 0x8a3d14 : 0xc9701c, 0x6a2d10);
  }
  e.petal = false;
}

function sweetPea(e: Easel, r: Rnd, v: number): void {
  // Up its canes in a tangle, and open to the top.
  for (const x of [-0.17, 0, 0.17])
    e.line(
      [
        [x, 0],
        [x * 0.55, 1],
      ],
      0.014,
      0.012,
      0x8a6a44,
      0xb89a68,
    );
  for (let k = 0; k < 46; k++) {
    const y = 0.03 + 0.86 * r();
    const x = sway(r, 0.24 - y * 0.1);
    e.leaf(
      x,
      y,
      (r() < 0.5 ? 0.35 : Math.PI - 0.35) + sway(r, 0.6),
      0.09,
      0.044,
      0x5d8f58,
      vary(0xa0c47a, r, 1),
      0.5,
    );
  }
  const mixes: readonly (readonly Ink[])[] = [
    [
      [0xffa9c6, 0xdb5f94],
      [0xfde6ee, 0xe9a0bd],
      [0xf07aa6, 0xb8396f],
    ],
    [
      [0xc3a6f0, 0x8258bf],
      [0xe9defc, 0xb79ad8],
      [0x9a78da, 0x5c3a9c],
    ],
    [
      [0xfff8ee, 0xe6cfc4],
      [0xffd2d8, 0xe890a4],
      [0xfffdf6, 0xd8d8de],
    ],
  ];
  for (let k = 0; k < 24; k++) {
    const y = 0.16 + (0.8 * (k + r() * 0.7)) / 24;
    const x = sway(r, 0.27 - y * 0.1);
    const ink = mixes[v]![k % 3]!;
    e.petal = true;
    // A sail behind and a keel before it.
    e.oval(x, y + 0.012, 0.046, 0.038, ink[0], mixHex(ink[0], ink[1], 0.6), sway(r, 0.3));
    e.oval(x, y - 0.008, 0.026, 0.02, mixHex(ink[0], 0xffffff, 0.35), ink[1]);
    e.petal = false;
  }
}

function hollyhock(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 9; k++) {
    const x = sway(r, 0.3);
    const s = 0.1 * (0.8 + 0.4 * r());
    e.oval(x, 0.05 + r() * 0.17, s, s * 0.72, vary(0x7da352, r, 1), LEAF_DEEP, sway(r, 0.4));
  }
  const ink: Ink = (
    [
      [0xf9a8bf, 0xce5683],
      [0xc7344f, 0x741a36],
      [0xfff0c2, 0xe0b45c],
    ] as const
  )[v]!;
  const eye = ([0xfbe9a8, 0xf0a6a0, 0x9c4a52] as const)[v]!;
  const spires: P2[] = (
    [
      [
        [-0.25, 0.74],
        [0.04, 0.97],
        [0.28, 0.62],
      ],
      [
        [0.2, 0.93],
        [-0.13, 0.8],
      ],
      [
        [-0.17, 0.95],
        [0.13, 0.78],
        [0.32, 0.55],
      ],
    ] as const
  )[v]!.map(([x, y]): P2 => [x, y]);
  for (const [x, top] of spires) {
    const p = stem(e, r, x * 0.6, x, top, 0.024, STEM_DEEP, STEM);
    for (let k = 0; k < 4; k++) {
      const [cx, cy] = along(p, 0.16 + 0.1 * k);
      const d = k % 2 ? 1 : -1;
      e.oval(cx + d * 0.055, cy, 0.055 - k * 0.006, 0.04, vary(0x86ab58, r, 1), LEAF_DEEP, d * 0.3);
    }
    const n = Math.round(6 + top * 6);
    for (let k = n; k >= 0; k--) {
      const q = k / n;
      const [cx, cy] = along(p, 0.38 + 0.6 * q);
      const d = (k % 2 ? 1 : -1) * 0.028 * (1 - q * 0.7);
      if (q > 0.78)
        e.oval(cx + d, cy, 0.018, 0.022, q > 0.9 ? 0x9db572 : mixHex(ink[0], 0x9db572, 0.4), 0x5d8350);
      else {
        e.petal = true;
        saucer(e, r, cx + d, cy, 0.068 * (1 - q * 0.42), ink, eye, 5, 0.86);
        e.petal = false;
      }
    }
  }
}

function rose(e: Easel, r: Rnd, v: number): void {
  // An old bush on a few brown canes.
  for (const x of [-0.16, 0.02, 0.2]) stem(e, r, x * 0.3, x, 0.6 + 0.2 * r(), 0.022, 0x7a5a40, 0x8a8a52);
  for (let k = 0; k < 44; k++) {
    const a = r() * TAU;
    const d = Math.sqrt(r());
    const [x, y] = [Math.cos(a) * d * 0.36, 0.52 + Math.sin(a) * d * 0.36];
    e.leaf(x, y, r() * TAU, 0.105, 0.062, 0x355f45, vary(k % 4 ? 0x6c9654 : 0x93b867, r, 1), 0.5);
  }
  const ink: Ink = (
    [
      [0xfba3b8, 0xd2557c],
      [0xd23a4c, 0x801a30],
      [0xfff1d4, 0xe5b98c],
    ] as const
  )[v]!;
  const heads: P2[] = [
    [-0.26, 0.6],
    [0.24, 0.66],
    [0.0, 0.84],
    [-0.08, 0.5],
    [0.18, 0.4],
    [0.31, 0.5],
    [-0.21, 0.79],
  ];
  e.petal = true;
  heads.forEach(([x, y], k) => fullHead(e, r, x, y, k < 5 ? 0.086 : 0.062, ink, 6, 2));
  e.petal = false;
}

function lobelia(e: Easel, r: Rnd, v: number): void {
  // It hangs: out of a pot or a box at the head of its cell and down to its foot.
  const ink: Ink = (
    [
      [0x6f86f2, 0x3440ac],
      [0xf6f7ff, 0xb3bbe4],
      [0xc08be6, 0x7c43ac],
    ] as const
  )[v]!;
  // (A beard of it: longest in the middle, a shoulder of it over the rim.)
  for (let k = 0; k < 15; k++) {
    const x = -0.44 + (0.88 * k) / 14;
    const head = 0.96 - x * x * 1.1;
    const long = k === 7 ? 0.95 : (head - 0.06) * (0.5 + 0.5 * r()) * (1 - x * x * 1.6);
    const points: P2[] = [
      [x * 0.5, head],
      [x * 0.84, head - long * 0.14],
      [x + sway(r, 0.03), head - long * 0.6],
      [x * 0.94 + sway(r, 0.04), head - long],
    ];
    e.line(points, 0.026, 0.014, 0x5d8c4c, 0x93b867);
    const on = (t: number): P2 => [x * (0.7 + 0.28 * t) + sway(r, 0.045), head - long * t];
    for (let j = 0; j < 8; j++) {
      const [cx, cy] = on((j + r() * 0.8) / 8);
      e.leaf(cx, cy, -UP + sway(r, 1.3), 0.1, 0.05, 0x4f7f47, vary(0x93b867, r, 1), 0.5);
    }
    for (let j = 0; j < 6; j++) {
      const [cx, cy] = on((j + r() * 0.7) / 6.6);
      e.petal = true;
      e.petals(cx, cy, 0.047, 5, 0.044, 0.95, ink[0], ink[1], r() * 6, 0.7);
      e.oval(cx, cy, 0.01, 0.009, v === 1 ? 0xdde6a0 : 0xffffff);
      e.petal = false;
    }
  }
}

function nasturtium(e: Easel, r: Rnd, v: number): void {
  // Round plates of leaves tumbling down, a trumpet among them.
  const spots: P2[] = Array.from({ length: 30 }, (_, k): P2 => {
    const y = 0.97 - (0.93 * (k + r() * 0.5)) / 30;
    return [sway(r, 0.14 + 0.28 * y), y];
  });
  for (const x of [-0.24, 0, 0.22])
    e.line(
      [
        [x * 0.8, 0.95],
        [x, 0.55],
        [x * 0.7 + sway(r, 0.04), 0.02],
      ],
      0.016,
      0.01,
      0x6f9a4c,
      0xa3c25f,
    );
  for (const [x, y] of spots) {
    const s = 0.066 + 0.03 * r();
    e.oval(x, y, s, s * 0.86, vary(0x93b95e, r, 1), 0x5c8a4c);
    e.oval(x, y, s * 0.2, s * 0.17, 0xd6e3a0);
  }
  const ink: Ink = (
    [
      [0xff8a2a, 0xc94414],
      [0xe8402c, 0x94181c],
      [0xffcf3c, 0xe08c1c],
    ] as const
  )[v]!;
  e.petal = true;
  spots.forEach(([x, y], k) => {
    if (k % 4) return;
    const [fx, fy] = [x + sway(r, 0.06), y - 0.02];
    saucer(e, r, fx, fy, 0.074, ink, v === 1 ? 0xffb347 : 0x8f2412, 5, 0.9);
  });
  e.petal = false;
}

function sunflower(e: Easel, r: Rnd, v: number): void {
  const heads: readonly (readonly [number, number, number])[] = (
    [
      [[0.02, 0.86, 0.13]],
      [
        [-0.17, 0.87, 0.115],
        [0.17, 0.68, 0.105],
      ],
      [
        [0.0, 0.88, 0.1],
        [-0.25, 0.64, 0.092],
        [0.25, 0.7, 0.092],
      ],
    ] as const
  )[v]!;
  for (const [x, y] of heads) {
    const p = stem(e, r, x * 0.45, x, y, 0.03, 0x5d8447, 0x93b05a);
    for (let k = 0; k < 6; k++) {
      const [cx, cy] = along(p, 0.12 + 0.13 * k);
      const d = k % 2 ? 1 : -1;
      e.leaf(
        cx,
        cy,
        d > 0 ? 0.25 : Math.PI - 0.25,
        0.17 - k * 0.012,
        0.1,
        LEAF_DEEP,
        vary(0x86ad54, r, 1),
        0.4,
      );
    }
  }
  e.petal = true;
  for (const [x, y, s] of heads) {
    e.petals(x, y, s, 17, 0.045, 0.94, 0xffc92a, 0xd98a14, r(), 0.6);
    e.petals(x, y, s * 0.84, 13, 0.042, 0.94, 0xffdc52, 0xe39b1a, r() * 3, 0.6);
    e.petal = false;
    e.oval(x, y - 0.004, s * 0.46, s * 0.43, 0x7a4a24, 0x4a2a18);
    e.oval(x, y + s * 0.05, s * 0.25, s * 0.2, 0x9a6a30, 0x6a4020);
    e.petal = true;
  }
  e.petal = false;
}

// The back end of the year.

function aster(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 9; k++) {
    const x = -0.36 + 0.09 * k;
    stem(e, r, x * 0.3, x, 0.78 - x * x * 1.6, 0.02, 0x446a4a, 0x7f9f5e);
  }
  for (let k = 0; k < 54; k++) {
    const x = sway(r, 0.36);
    const y = 0.03 + r() * 0.62 * (1 - x * x * 2.4);
    e.leaf(x, y, UP - x * 1.3 + sway(r, 0.7), 0.14, 0.05, 0x446a4a, vary(0x7f9f5e, r, 1), 0.5);
  }
  const ink: Ink = (
    [
      [0xb8a2ec, 0x7a5cc4],
      [0x8a72d8, 0x4c3794],
      [0xf4a4cc, 0xbf5a94],
    ] as const
  )[v]!;
  for (let k = 0; k < 24; k++) {
    const a = Math.PI * (0.04 + 0.92 * r());
    const d = 0.36 + 0.6 * Math.sqrt(r());
    const [x, y] = [Math.cos(a) * d * 0.45, 0.24 + Math.sin(a) * d * 0.68];
    e.petal = true;
    e.petals(x, y, 0.062, 12, 0.021, 0.78, ink[0], ink[1], r() * 6, 0.7);
    e.oval(x, y + 0.003, 0.02, 0.016, 0xffd04a, 0xd98f24);
    e.petal = false;
  }
}

function dahlia(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 22; k++) {
    const x = sway(r, 0.32);
    e.leaf(
      x,
      0.03 + r() * 0.44,
      UP - x * 1.9 + sway(r, 0.5),
      0.21,
      0.092,
      0x33573f,
      vary(0x638a4e, r, 1),
      0.5,
    );
  }
  const ink: Ink = (
    [
      [0xc22a46, 0x64122c],
      [0xff9446, 0xc8481c],
      [0xf7a3c8, 0xc24a86],
    ] as const
  )[v]!;
  const heads: P2[] = [
    [-0.28, 0.62],
    [0.27, 0.72],
    [-0.04, 0.86],
    [0.06, 0.52],
  ];
  for (const [x, y] of heads) stem(e, r, x * 0.4, x, y, 0.02, 0x4a4436, 0x7f9a52);
  e.petal = true;
  for (const [x, y] of heads) fullHead(e, r, x, y, 0.118, ink, 15, 4);
  e.petal = false;
}

function anemone(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 13; k++) {
    const x = sway(r, 0.34);
    e.leaf(x, 0.02 + r() * 0.14, UP - x * 2.4 + sway(r, 0.4), 0.2, 0.11, 0x3f6a4a, vary(0x74995a, r, 1), 0.5);
  }
  const ink: Ink = (
    [
      [0xfbc3d6, 0xd9789f],
      [0xfffdfa, 0xd4d3de],
      [0xf19cbc, 0xb84e80],
    ] as const
  )[v]!;
  for (let k = 0; k < 8; k++) {
    const x = -0.38 + (0.76 * k) / 7 + sway(r, 0.04);
    const y = 0.58 + 0.36 * r();
    stem(e, r, x * 0.3, x, y, 0.012, 0x4c6f48, 0x8a8a5c);
    e.petal = true;
    if (k % 4 === 3) e.oval(x, y, 0.026, 0.024, mixHex(ink[0], 0x9db572, 0.3), ink[1]);
    else {
      e.petals(x, y, 0.084, 6, 0.082, 0.82, ink[0], ink[1], r() * 6, 0.62);
      e.oval(x, y, 0.028, 0.024, 0xffc93c, 0xd9962a);
      e.oval(x, y + 0.002, 0.012, 0.01, 0x9fb35a);
    }
    e.petal = false;
  }
}

// The kitchen garden.

function potherbs(e: Easel, r: Rnd, v: number): void {
  if (v === 1) {
    // Chives and their mauve pompoms.
    blades(e, r, 34, 0.8, 0.26, 0x4d7f4e, 0x8fb865, 0.017);
    for (let k = 0; k < 8; k++) {
      const [x, y] = [sway(r, 0.34), 0.66 + r() * 0.26];
      stem(e, r, x * 0.4, x, y, 0.013, 0x4d7f4e, 0x8fb865);
      e.petal = true;
      e.oval(x, y, 0.056, 0.052, 0xcf9be0, 0x8a56a8);
      for (let j = 0; j < 7; j++) e.oval(x + sway(r, 0.038), y + sway(r, 0.034), 0.01, 0.013, 0xe6c2f0);
      e.petal = false;
    }
    return;
  }
  if (v === 2) {
    // Parsley, all curls.
    for (let k = 0; k < 9; k++) stem(e, r, sway(r, 0.08), sway(r, 0.34), 0.5, 0.02, 0x4f7f47, 0x86b158);
    for (let k = 0; k < 62; k++) {
      const x = sway(r, 0.4);
      const y = 0.08 + r() * 0.74 * (1 - x * x * 2.6);
      e.oval(x, y, 0.066, 0.052, vary(0x79ac4c, r, 1.4), 0x3f7440, sway(r, 0.8));
      if (k % 2) e.oval(x + 0.014, y + 0.02, 0.03, 0.021, 0xa5cb68);
    }
    return;
  }
  // Sage, soft gray leaves and a few blue spikes.
  for (let k = 0; k < 40; k++) {
    const x = sway(r, 0.36);
    e.leaf(
      x,
      0.02 + r() * 0.46,
      UP - x * 2 + sway(r, 0.7),
      0.17,
      0.066,
      SAGE_DEEP,
      vary(0xb4c4a4, r, 1),
      0.5,
    );
  }
  for (let k = 0; k < 5; k++) {
    const x = -0.26 + 0.13 * k + sway(r, 0.03);
    const p = stem(e, r, x * 0.5, x, 0.8 + 0.16 * r(), 0.014, SAGE_DEEP, SAGE);
    e.petal = true;
    for (let j = 0; j < 5; j++) {
      const [cx, cy] = along(p, 0.62 + 0.09 * j);
      e.oval(cx - 0.018, cy, 0.021, 0.016, 0xa08ee0, 0x6a55b4);
      e.oval(cx + 0.018, cy, 0.021, 0.016, 0xb4a4ea, 0x6a55b4);
    }
    e.petal = false;
  }
}

function fennel(e: Easel, r: Rnd, v: number): void {
  const n = 5 + v;
  for (let k = 0; k < n; k++) {
    const x = -0.3 + (0.6 * k) / (n - 1) + sway(r, 0.04);
    const y = 0.6 + 0.34 * r();
    const p = stem(e, r, x * 0.3, x, y, 0.018, 0x5f8a56, 0x9dbb6c);
    // A smoke of threads.
    for (let j = 0; j < 12; j++) {
      const [cx, cy] = along(p, 0.16 + 0.06 * j);
      const d = j % 2 ? 1 : -1;
      for (const up of [0.3, 0.75, 1.15])
        e.line(
          [
            [cx, cy],
            [cx + d * Math.cos(up) * 0.1, cy + Math.sin(up) * 0.08],
          ],
          0.009,
          0.005,
          0x6f9a5c,
          vary(0xaac97c, r, 1),
        );
    }
    e.petal = true;
    for (let j = 0; j < 9; j++) {
      const q = (j - 4) / 4;
      e.oval(x + q * 0.09, y + 0.03 - q * q * 0.03, 0.017, 0.013, 0xf0d552, 0xbfa032);
    }
    e.petal = false;
  }
}

function runnerBean(e: Easel, r: Rnd, v: number): void {
  // Up a pole and over it, scarlet among the leaves and the beans hanging.
  e.line(
    [
      [0, 0],
      [0.01, 1],
    ],
    0.022,
    0.018,
    0x8a6a44,
    0xb89a68,
  );
  for (let k = 0; k < 44; k++) {
    const y = 0.03 + (0.9 * k) / 44;
    const x = sway(r, 0.17 - y * 0.06);
    const s = 0.066 + 0.024 * r();
    e.leaf(x, y + s * 0.4, -UP + sway(r, 1.1), s * 1.5, s * 1.25, vary(0x86b356, r, 1.2), 0x3f7440, 0.36);
  }
  for (let k = 0; k < 6; k++) {
    const y = 0.26 + 0.11 * k;
    const x = (k % 2 ? 1 : -1) * (0.08 + 0.06 * r());
    if (v === 2 || k < 3) e.leaf(x, y, -UP + sway(r, 0.2), 0.18, 0.026, 0x6f9f45, 0x9cc563, 0.5);
    e.petal = true;
    if (v !== 2)
      for (let j = 0; j < 4; j++)
        e.oval(
          x * 1.15 + sway(r, 0.02),
          y + 0.07 + j * 0.022,
          0.02,
          0.015,
          v ? 0xffe9e0 : 0xff5a3c,
          v ? 0xe79a90 : 0xb0241c,
        );
    e.petal = false;
  }
}

function roots(e: Easel, r: Rnd, v: number): void {
  if (v === 0) {
    // Leeks: a white shank and blue straps folding over.
    for (const x of [-0.24, 0.01, 0.25]) {
      e.line(
        [
          [x, 0],
          [x, 0.34],
        ],
        0.075,
        0.08,
        0xf2f0dc,
        0xa9c79c,
      );
      for (let k = 0; k < 7; k++) {
        const d = k % 2 ? 1 : -1;
        const h = 0.3 + 0.062 * k;
        e.line(
          [
            [x, 0.24 + 0.02 * k],
            [x + d * 0.045, h + 0.12],
            [x + d * (0.11 + 0.02 * r()), h + 0.24],
            [x + d * 0.17, h + 0.1 + 0.1 * r()],
          ],
          0.058,
          0.012,
          0x5f8f7a,
          vary(0x93b79a, r, 1),
        );
      }
    }
    return;
  }
  if (v === 1) {
    // Carrots: feathers, and a shoulder of orange at the foot of them.
    for (const x of [-0.32, -0.02, 0.3]) {
      e.oval(x, 0.03, 0.05, 0.04, 0xf08a34, 0xb8551c);
      for (let k = 0; k < 9; k++) {
        const a = UP + (k - 4) * 0.2 + sway(r, 0.08);
        const l = 0.6 + 0.3 * r();
        const tip: P2 = [x + Math.cos(a) * l * 0.42, 0.05 + Math.sin(a) * l];
        e.line([[x, 0.05], tip], 0.014, 0.008, 0x5c8f45, 0x93bf5c);
        for (let j = 1; j < 7; j++) {
          const t = 0.3 + 0.115 * j;
          const [cx, cy] = [x + (tip[0] - x) * t, 0.05 + (tip[1] - 0.05) * t];
          for (const d of [-1, 1])
            e.leaf(cx, cy, a + d * 0.8, 0.08 * (1.15 - t * 0.6), 0.03, 0x5c8f45, vary(0x9cc766, r, 1), 0.5);
        }
      }
    }
    return;
  }
  // Chard: broad leaves on ribs of red.
  for (const x of [-0.22, 0.02, 0.24])
    for (let k = 0; k < 5; k++) {
      const a = UP + (k - 2) * 0.24 - x * 0.5 + sway(r, 0.08);
      const l = 0.62 + 0.2 * r();
      const mid: P2 = [x + Math.cos(a) * l * 0.42, Math.sin(a) * l * 0.42];
      e.line([[x, 0], mid], 0.03, 0.02, 0xd8345a, 0xe8607c);
      e.leaf(mid[0], mid[1] - 0.04, a, l * 0.6, 0.15, 0x3a6b3f, vary(0x74a24c, r, 1.2), 0.45);
      e.line([mid, [x + Math.cos(a) * l * 0.86, Math.sin(a) * l * 0.86]], 0.014, 0.006, 0xe8607c, 0xf094a4);
    }
}

function cabbage(e: Easel, r: Rnd, v: number): void {
  // Green, red, and a lettuce: great outer leaves lying open, the rest folded in on the heart.
  const [out, rib, heart, edge] = (
    [
      [0x7fae8c, 0xd6e6c4, 0xb9d68a, 0x4f7f68],
      [0x8a6a94, 0xe2b6d0, 0xa2508a, 0x4c3a62],
      [0x9acb52, 0xe4f0b0, 0xd6ec8c, 0x5f9440],
    ] as const
  )[v]!;
  for (const ring of [0, 1]) {
    const n = 9 - ring * 2;
    for (let k = 0; k < n; k++) {
      const a = 0.08 + ((Math.PI - 0.16) * (k + 0.5)) / n + sway(r, 0.08);
      const l = (0.44 - 0.1 * ring) * (0.9 + 0.2 * r());
      const [x, y] = [0, 0.05 + 0.1 * ring];
      e.leaf(x, y, a, l, 0.25 - 0.05 * ring, edge, vary(out, r, 1.2), 0.64);
      e.line(
        [
          [x + Math.cos(a) * l * 0.2, y + Math.sin(a) * l * 0.2],
          [x + Math.cos(a) * l * 0.84, y + Math.sin(a) * l * 0.84],
        ],
        0.014,
        0.005,
        rib,
        mixHex(rib, out, 0.4),
      );
    }
  }
  e.oval(0, 0.32, 0.19, 0.17, heart, mixHex(heart, edge, 0.45));
  for (const [d, k] of [
    [-1, 1],
    [1, 0.86],
    [-0.4, 0.7],
  ] as const)
    e.leaf(
      d * 0.13,
      0.22,
      UP - d * 0.5,
      0.24 * k,
      0.15,
      mixHex(heart, edge, 0.3),
      mixHex(heart, 0xffffff, 0.2),
      0.6,
    );
  if (v === 2)
    for (let k = 0; k < 16; k++) {
      const a = 0.1 + ((Math.PI - 0.2) * k) / 15;
      e.oval(
        Math.cos(a) * 0.41,
        0.06 + Math.sin(a) * 0.42,
        0.05,
        0.034,
        vary(0xc6e67c, r, 1),
        0x7cb04c,
        sway(r, 1),
      );
    }
}

function squash(e: Easel, r: Rnd, v: number): void {
  // The vine first, its leaves like plates on stalks, and what lies under them.
  const lie = (x: number, y: number, s: number): void => {
    const [hex, deep] = (
      [
        [0xf08c2e, 0xb4541a],
        [0xf0e6c8, 0xb9a988],
        [0x6fa24e, 0x3c6a3a],
      ] as const
    )[v]!;
    if (v === 2) {
      // Marrows, striped.
      e.oval(x, y, s * 1.4, s * 0.62, hex, deep, 0.12);
      for (const k of [-0.5, 0.1, 0.6])
        e.oval(x + k * s, y + s * 0.2, s * 0.34, s * 0.07, 0xbcd48a, hex, 0.12);
      return;
    }
    for (const k of [-0.62, 0.62, -0.3, 0.3, 0])
      e.oval(x + k * s, y, s * 0.5, s * 0.8, vary(hex, r, 0.6), deep);
    e.line(
      [
        [x, y + s * 0.72],
        [x + s * 0.12, y + s * 1.1],
      ],
      s * 0.2,
      s * 0.14,
      0x5f7a3e,
      0x8fa05a,
    );
  };
  for (let k = 0; k < 9; k++) {
    const x = -0.4 + (0.8 * k) / 8 + sway(r, 0.03);
    const y = 0.4 + 0.42 * r() * (1 - x * x * 2.4);
    stem(e, r, x * 0.5, x, y, 0.018, 0x5f8a45, 0x9cbb62);
    const s = 0.13 + 0.03 * r();
    e.oval(x, y, s, s * 0.72, vary(0x7fae4c, r, 1.4), 0x3f7440, sway(r, 0.3));
    e.oval(x - s * 0.1, y + s * 0.16, s * 0.56, s * 0.34, 0xa4c96a, 0x86b356, sway(r, 0.4));
  }
  lie(-0.19, 0.15, 0.155);
  lie(0.24, 0.12, 0.12);
  e.petal = true;
  for (const [x, y] of [
    [0.05, 0.46],
    [0.36, 0.36],
  ] as const)
    e.petals(x, y, 0.07, 5, 0.07, 0.8, 0xffcf3c, 0xe59a22, r() * 6, 0.6);
  e.petal = false;
}

function rhubarb(e: Easel, r: Rnd, v: number): void {
  const n = 7;
  for (let k = 0; k < n; k++) {
    const j = k % 2 ? (k + 1) / 2 : -k / 2;
    const a = UP + j * 0.33 + sway(r, 0.08);
    const l = 0.52 + 0.14 * r() - Math.abs(j) * 0.03;
    const [x, y] = [Math.cos(a) * l * 0.72, Math.sin(a) * l];
    e.line(
      [
        [0, 0],
        [x * 0.55, y * 0.6],
        [x, y],
      ],
      0.044,
      0.032,
      0xc93a50,
      v === 1 ? 0x9fb85c : 0xe07a80,
    );
    const g = vary(0x74a24a, r, 1.2);
    // A great crumpled leaf, its ribs showing.
    e.oval(x * 1.12, y + 0.05, 0.155, 0.12, g, 0x3a6b3f, (a - UP) * 0.7);
    e.oval(x * 1.12 - 0.05, y + 0.09, 0.07, 0.05, mixHex(g, 0xe6ee86, 0.3), g, (a - UP) * 0.7);
    e.oval(x * 1.12 + 0.06, y + 0.03, 0.06, 0.05, mixHex(g, 0xe6ee86, 0.14), g, (a - UP) * 0.7);
    e.line(
      [
        [x, y - 0.03],
        [x * 1.16, y + 0.12],
      ],
      0.012,
      0.006,
      0xe0a08a,
      0xb8c878,
    );
  }
}

/** What the garden's herbs leave of themselves from afar is `tint`; `tall` is in tiles, as the meadow's. */
export const GARDEN_HERBS = [
  { id: 'snowdrop', tall: 0.12, tint: 0xf4f6f4, paint: snowdrop },
  { id: 'crocus', tall: 0.13, tint: 0x9a74cf, paint: crocus },
  { id: 'daffodil', tall: 0.25, tint: 0xfbd23c, paint: daffodil },
  { id: 'tulip', tall: 0.27, tint: 0xe5533f, paint: tulip },
  { id: 'forget-me-not', tall: 0.15, tint: 0x86aeee, paint: forgetMeNot },
  { id: 'iris', tall: 0.37, tint: 0x8a76d2, paint: iris },
  { id: 'peony', tall: 0.29, tint: 0xf0a0ba, paint: peony },
  { id: 'lupin', tall: 0.42, tint: 0xea86aa, paint: lupin },
  { id: 'delphinium', tall: 0.6, tint: 0x5c80e0, paint: delphinium },
  { id: 'lavender', tall: 0.24, tint: 0x8f76d0, paint: lavender },
  { id: 'catmint', tall: 0.19, tint: 0x9099e2, paint: catmint },
  { id: 'pinks', tall: 0.17, tint: 0xf587ae, paint: pinks },
  { id: 'geranium', tall: 0.2, tint: 0xf24a3a, paint: geranium },
  { id: 'marigold', tall: 0.19, tint: 0xfa9c2c, paint: marigold },
  { id: 'sweet-pea', tall: 0.55, tint: 0xf2a2c4, paint: sweetPea },
  { id: 'hollyhock', tall: 0.72, tint: 0xf09ab4, paint: hollyhock },
  { id: 'rose', tall: 0.34, tint: 0xf094aa, paint: rose },
  { id: 'lobelia', tall: 0.16, tint: 0x6678e0, paint: lobelia },
  { id: 'nasturtium', tall: 0.18, tint: 0xf47e28, paint: nasturtium },
  { id: 'sunflower', tall: 0.85, tint: 0xfcc42a, paint: sunflower },
  { id: 'aster', tall: 0.31, tint: 0xae98e4, paint: aster },
  { id: 'dahlia', tall: 0.35, tint: 0xbe3048, paint: dahlia },
  { id: 'anemone', tall: 0.36, tint: 0xf6bcd0, paint: anemone },
  { id: 'potherbs', tall: 0.17, tint: 0xa4b894, paint: potherbs },
  { id: 'fennel', tall: 0.52, tint: 0xc6cc66, paint: fennel },
  { id: 'runner-bean', tall: 0.62, tint: 0x7cab50, paint: runnerBean },
  { id: 'roots', tall: 0.23, tint: 0x86b070, paint: roots },
  { id: 'cabbage', tall: 0.16, tint: 0x8fb878, paint: cabbage },
  { id: 'squash', tall: 0.24, tint: 0xd09040, paint: squash },
  { id: 'rhubarb', tall: 0.27, tint: 0x78a24c, paint: rhubarb },
] as const satisfies readonly Herb[];
