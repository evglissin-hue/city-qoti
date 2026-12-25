// The meadow's plants, each one a kind that can be named: flowers by their month, the grasses that stand out
// over the rest, and what grows where the ground is wet, trodden, stony or let go. A plant is a whole one,
// stems and leaves and heads, painted on a cell of one sheet (easel.ts); the client stands it in the grass
// as a card turned to the eye (render/layers/flora.ts), so its outline is its own at ten tiles and its color
// is what is left of it at fifty. Where each grows and when is the client's (render/flora.ts).
import { Easel, shrinkSheet, type P2, type PlantSheet } from './easel';
import { GARDEN_HERBS } from './gardenHerbs';
import { mixHex, seeded, vary } from './geometry';
import {
  blades,
  LEAF,
  LEAF_DEEP,
  rosette,
  STEM,
  STEM_DEEP,
  stem,
  sway,
  TAU,
  UP,
  type Herb,
  type Paint,
  type Rnd,
} from './herbBrushes';

function oxeye(e: Easel, r: Rnd, v: number): void {
  blades(e, r, 4, 0.42, 0.22);
  const heads: P2[] = v
    ? [
        [-0.24, 0.72],
        [0.05, 0.9],
        [0.27, 0.62],
        [-0.03, 0.52],
      ]
    : [
        [-0.2, 0.86],
        [0.18, 0.74],
        [-0.02, 0.56],
        [0.3, 0.5],
      ];
  for (const [x, y] of heads) stem(e, r, x * 0.35, x, y);
  for (const [x, y] of heads) {
    const t = 0.55 + r() * 0.3;
    e.petal = true;
    e.petals(x, y, 0.125, 13, 0.05, t, 0xfffdf6, 0xd9dcec, r());
    e.oval(x, y + 0.004, 0.044, 0.04 * t + 0.008, 0xf9c932, 0xd98e22);
    e.petal = false;
  }
}

function poppy(e: Easel, r: Rnd, v: number): void {
  blades(e, r, 3, 0.36, 0.2, STEM_DEEP, 0x9fbf7a);
  const heads: P2[] = v
    ? [
        [-0.2, 0.62],
        [0.16, 0.86],
      ]
    : [
        [0.22, 0.66],
        [-0.12, 0.84],
        [0.02, 0.48],
      ];
  // A bud hangs its head beside them.
  const b = v ? 0.33 : -0.3;
  stem(e, r, b * 0.3, b, 0.62, 0.012);
  e.oval(b + 0.02, 0.6, 0.032, 0.05, 0x9dba72, 0x5d8350);
  for (const [x, y] of heads) stem(e, r, x * 0.3, x, y, 0.013);
  e.petal = true;
  for (const [x, y] of heads) {
    // Four silk petals in a bowl, the near two over the far.
    e.oval(x - 0.055, y + 0.05, 0.085, 0.075, 0xc93220, 0x8f1c17, 0.4);
    e.oval(x + 0.06, y + 0.05, 0.085, 0.07, 0xd23a25, 0x96201a, -0.4);
    e.oval(x + 0.05, y + 0.0, 0.1, 0.08, 0xf0563a, 0xb7271c, 0.2);
    e.oval(x - 0.05, y - 0.01, 0.1, 0.078, 0xf56a48, 0xc12d1f, -0.2);
    e.oval(x, y + 0.03, 0.034, 0.026, 0x4a2a34, 0x2a1a24);
    e.oval(x - 0.07, y + 0.012, 0.03, 0.014, 0xff9a78, 0xf56a48, 0.4);
  }
  e.petal = false;
}

function cornflower(e: Easel, r: Rnd, v: number): void {
  blades(e, r, 4, 0.5, 0.2, 0x5b7d5a, 0xa9bd92, 0.018);
  const heads: P2[] = v
    ? [
        [-0.22, 0.8],
        [0.12, 0.9],
        [0.28, 0.6],
      ]
    : [
        [0.2, 0.84],
        [-0.1, 0.7],
        [-0.3, 0.54],
        [0.06, 0.5],
      ];
  for (const [x, y] of heads) stem(e, r, x * 0.25, x, y, 0.013, 0x5b7d5a, 0x93ab84);
  for (const [x, y] of heads) {
    e.oval(x, y - 0.035, 0.03, 0.045, 0x8ea26c, 0x54684c);
    e.petal = true;
    // Ragged trumpets, spread like a star.
    for (let k = 0; k < 9; k++) {
      const a = UP + ((k - 4) / 9) * TAU * 0.92 + sway(r, 0.08);
      const l = 0.105 * (0.72 + 0.28 * Math.abs(Math.cos(a)));
      const [px, py] = [x + Math.cos(a) * l, y + 0.01 + Math.sin(a) * l * 0.72];
      e.line(
        [
          [x, y + 0.01],
          [px, py],
        ],
        0.018,
        0.04,
        0x3d56b8,
        0x5b83ea,
      );
      for (const s of [-0.5, 0, 0.5]) e.leaf(px, py, a + s, 0.036, 0.018, 0x5b83ea, 0x86a8fa, 0.4);
    }
    e.oval(x, y + 0.012, 0.03, 0.026, 0x7a4fae, 0x4c3a8c);
    e.petal = false;
  }
}

function buttercup(e: Easel, r: Rnd, v: number): void {
  rosette(e, r, 5, 0.24, 0.07);
  const heads: P2[] = v
    ? [
        [-0.3, 0.6],
        [-0.1, 0.84],
        [0.12, 0.66],
        [0.3, 0.8],
        [0.02, 0.44],
      ]
    : [
        [-0.24, 0.8],
        [0.02, 0.9],
        [0.26, 0.64],
        [-0.08, 0.56],
        [0.34, 0.42],
      ];
  for (const [x, y] of heads) stem(e, r, x * 0.3, x, y, 0.012);
  e.petal = true;
  for (const [x, y] of heads) {
    e.petals(x, y + 0.012, 0.075, 5, 0.075, 0.62, 0xffdf3e, 0xe0a51c, r(), 0.66);
    e.oval(x, y + 0.012, 0.026, 0.018, 0xf2b521, 0xcf8a18);
    e.oval(x - 0.03, y + 0.035, 0.018, 0.01, 0xfff7b0, 0xffe970);
  }
  e.petal = false;
}

/** A flat head of tiny flowers on rays, as the carrot's kin and the yarrow have. */
function umbel(
  e: Easel,
  r: Rnd,
  x: number,
  y: number,
  w: number,
  hex: number,
  shade: number,
  dots: number,
  rays: boolean,
): void {
  if (rays)
    for (let k = -2; k <= 2; k++)
      e.line(
        [
          [x, y - w * 0.42],
          [x + (k / 2) * w * 0.42, y - 0.01],
        ],
        0.01,
        0.008,
        STEM,
        0xb9c98a,
      );
  e.petal = true;
  e.oval(x, y, w * 0.5, w * 0.13, hex, shade);
  for (let k = 0; k < dots; k++) {
    const u = sway(r, 0.5);
    const top = Math.sqrt(Math.max(0, 0.25 - u * u));
    e.oval(
      x + u * w,
      y + top * w * 0.3 * (0.2 + r() * 0.9),
      0.021 + r() * 0.012,
      0.016 + r() * 0.008,
      vary(hex, r, 0.4),
      shade,
    );
  }
  e.petal = false;
}

function cowParsley(e: Easel, r: Rnd, v: number): void {
  // Ferny leaves, cut finer and finer.
  for (const side of [-1, 1])
    for (let k = 0; k < 3; k++) {
      const [x, y] = [side * 0.03, 0.12 + k * 0.1];
      const a = UP - side * (1.0 - k * 0.14);
      const l = 0.26 - k * 0.05;
      e.line(
        [
          [x, y],
          [x + Math.cos(a) * l, y + Math.sin(a) * l],
        ],
        0.012,
        0.006,
        STEM_DEEP,
        LEAF,
      );
      for (let j = 1; j < 6; j++)
        for (const s of [-1, 1])
          e.leaf(
            x + Math.cos(a) * l * (j / 6),
            y + Math.sin(a) * l * (j / 6),
            a + s * 0.8,
            0.075 * (1.15 - j / 7),
            0.024,
            LEAF_DEEP,
            LEAF,
          );
    }
  const main = stem(e, r, 0, v ? 0.04 : -0.03, 0.86, 0.02);
  const fork = main[2]!;
  const heads: [number, number, number][] = v
    ? [
        [0.04, 0.9, 0.3],
        [-0.26, 0.76, 0.24],
        [0.3, 0.68, 0.24],
        [-0.12, 0.62, 0.16],
      ]
    : [
        [-0.03, 0.9, 0.26],
        [0.24, 0.84, 0.26],
        [-0.3, 0.7, 0.26],
        [0.32, 0.56, 0.18],
      ];
  for (const [x, y] of heads.slice(1))
    e.line(
      [fork, [(fork[0] + x) / 2 + x * 0.12, (fork[1] + y) / 2 - 0.02], [x, y - 0.08]],
      0.014,
      0.01,
      STEM,
    );
  for (const [x, y, w] of heads) umbel(e, r, x, y, w, 0xfffcf0, 0xd3dcc4, 15, true);
}

function meadowsweet(e: Easel, r: Rnd, v: number): void {
  const heads: [number, number, number][] = v
    ? [
        [0.02, 0.9, 1],
        [-0.24, 0.72, 0.75],
        [0.26, 0.66, 0.7],
      ]
    : [
        [-0.08, 0.88, 0.95],
        [0.2, 0.78, 0.85],
        [-0.3, 0.6, 0.6],
      ];
  for (const [x, y] of heads) stem(e, r, x * 0.4, x, y - 0.06, 0.017, 0x7a4a3e, 0xa06a52);
  // Pleated leaflets in pairs up the red stems.
  for (let k = 0; k < 7; k++) {
    const y = 0.1 + k * 0.075;
    const side = k % 2 ? 1 : -1;
    e.leaf(side * 0.02, y, UP - side * (1.1 - k * 0.06), 0.2 - k * 0.013, 0.075, 0x2f5f42, 0x5c8f4e, 0.55);
  }
  e.petal = true;
  // Froth, piled up and slipping to one side.
  for (const [x, y, k] of heads)
    for (let j = 0; j < 30; j++) {
      const t = r();
      const w = 0.12 * k * (1 - t * 0.7);
      e.oval(
        x + sway(r, w) + t * 0.05,
        y - 0.07 + t * 0.17 * k,
        0.019 + r() * 0.012,
        0.016 + r() * 0.008,
        vary(0xfdf3d4, r, 0.5),
        0xd8c896,
      );
    }
  e.petal = false;
}

function foxglove(e: Easel, r: Rnd, v: number): void {
  rosette(e, r, 6, 0.3, 0.12, LEAF_DEEP, 0x8aac68);
  const spires: [number, number][] = v
    ? [[0.03, 0.97]]
    : [
        [-0.1, 0.95],
        [0.17, 0.72],
      ];
  const pink = v ? 0xe58ac6 : 0xd874b8;
  for (const [x, top] of spires) {
    const p = stem(e, r, x * 0.5, x, top, 0.02);
    const at = (t: number): number => {
      const k = Math.min(3, Math.floor(t * 4));
      return p[k]![0] + (p[k + 1]![0] - p[k]![0]) * (t * 4 - k);
    };
    // Bells down the light's side and the other by turns, big below, green buds at the tip.
    for (let k = 0; k < 15; k++) {
      const t = 0.98 - k * 0.044;
      const y = top * t;
      const big = Math.min(1, (k + 1) / 7);
      const side = k % 2 ? 1 : -1;
      if (k < 3) {
        e.oval(at(t) + side * 0.012, y, 0.014, 0.018, 0xb9c98a, STEM);
        continue;
      }
      e.petal = true;
      e.leaf(
        at(t),
        y + 0.014,
        side > 0 ? -0.62 : Math.PI + 0.62,
        0.052 + 0.062 * big,
        0.03 + 0.036 * big,
        mixHex(pink, 0x7d3a80, 0.35),
        pink,
        0.7,
      );
      if (big > 0.6)
        e.oval(
          at(t) + side * (0.03 + 0.055 * big),
          y - 0.032 * big - 0.012,
          0.02 * big,
          0.014 * big,
          0xfbe4f2,
          mixHex(pink, 0x7d3a80, 0.5),
          side * -0.5,
        );
      e.petal = false;
    }
  }
}

function thistle(e: Easel, r: Rnd, v: number): void {
  const heads: P2[] = v
    ? [
        [0, 0.88],
        [-0.24, 0.68],
        [0.24, 0.6],
      ]
    : [
        [-0.06, 0.84],
        [0.22, 0.74],
        [-0.28, 0.54],
      ];
  const down = v > 1;
  for (const [x, y] of heads) stem(e, r, x * 0.3, x, y - 0.05, 0.02, 0x4d7355, 0x8aa384);
  // Leaves all points.
  for (let k = 0; k < 9; k++) {
    const y = 0.04 + k * 0.066;
    const side = k % 2 ? 1 : -1;
    const a = UP - side * (1.15 - k * 0.045);
    const l = 0.3 - k * 0.02;
    e.leaf(0, y, a, l, 0.05, 0x3f6650, 0x8fae82, 0.4);
    for (let j = 1; j < 5; j++)
      for (const s of [-1, 1])
        e.leaf(
          Math.cos(a) * l * (j / 5),
          y + Math.sin(a) * l * (j / 5),
          a + s * 0.95,
          0.085 * (1.1 - j / 6),
          0.026,
          0x4f7a5a,
          0xb4cba2,
          0.3,
        );
  }
  for (const [x, y] of heads) {
    e.oval(x, y - 0.03, 0.05, 0.05, 0x8ba46c, 0x4a6748);
    for (let k = -2; k <= 2; k++)
      e.line(
        [
          [x + k * 0.017, y - 0.03],
          [x + k * 0.032, y - 0.005],
        ],
        0.008,
        0.004,
        0xb9cb98,
      );
    e.petal = true;
    if (down) {
      // Gone over: down, with a goldfinch's worth of it adrift.
      for (let k = 0; k < 16; k++) {
        const a = UP + sway(r, 1.5);
        e.line(
          [
            [x, y],
            [x + Math.cos(a) * 0.1, y + Math.sin(a) * 0.1],
          ],
          0.012,
          0.022,
          0xe9e2d6,
          0xfdfaf4,
        );
      }
      e.oval(x + 0.13, y + 0.09, 0.022, 0.018, 0xfdfaf4, 0xdcd5cc);
    } else
      for (let k = 0; k < 13; k++) {
        const a = UP + ((k - 6) / 6) * 0.95;
        e.line(
          [
            [x, y],
            [x + Math.cos(a) * 0.09, y + Math.sin(a) * 0.09],
          ],
          0.014,
          0.018,
          0x8a4a9c,
          k % 2 ? 0xd48ad8 : 0xb96cc4,
        );
      }
    e.petal = false;
  }
}

function harebell(e: Easel, r: Rnd, v: number): void {
  blades(e, r, 4, 0.3, 0.2, STEM_DEEP, 0xa7bb78, 0.013);
  const heads: P2[] = v
    ? [
        [-0.22, 0.8],
        [0.08, 0.92],
        [0.28, 0.66],
        [-0.05, 0.58],
      ]
    : [
        [0.24, 0.84],
        [-0.06, 0.74],
        [-0.28, 0.56],
        [0.12, 0.5],
      ];
  for (const [x, y] of heads) {
    stem(e, r, x * 0.2, x * 0.94, y, 0.009, 0x6d8f5c, 0x8fa983);
    e.petal = true;
    // A bell of five points, hung from its stem.
    e.leaf(x, y + 0.012, -UP + sway(r, 0.25), 0.125, 0.1, 0x7b8fe0, 0xb4c4fb, 0.62);
    for (const s of [-0.036, 0, 0.036])
      e.leaf(x + s, y - 0.07, -UP + s * 9, 0.045, 0.036, 0xa4b6f6, 0xcfdafe, 0.35);
    e.petal = false;
  }
}

function heather(e: Easel, r: Rnd, v: number): void {
  // A low cushion of upright sprigs, twiggy at the foot.
  for (let k = 0; k < 26; k++) {
    const x = ((k * 0.618) % 1) * 0.68 - 0.34;
    const h = (0.62 - 1.3 * x * x) * (0.72 + 0.42 * r());
    const lean = x * 0.3 + sway(r, 0.05);
    e.line(
      [
        [x, 0],
        [x + lean * 0.5, h * 0.5],
        [x + lean, h],
      ],
      0.016,
      0.01,
      0x5a4534,
      0x6d7a4a,
    );
    for (let j = 0; j < 5; j++) {
      const t = 0.42 + j * 0.135;
      const [px, py] = [x + lean * t, h * t];
      if (v < 2) e.petal = true;
      const hex =
        v < 2 ? vary(j > 2 ? 0xd79bcf : 0xb673ae, r, 1.4) : vary(j > 2 ? 0x9c7a5c : 0x7b7a4c, r, 1.2);
      e.oval(px + sway(r, 0.014), py, 0.02, 0.026, hex, mixHex(hex, 0x4a3350, 0.4));
      e.petal = false;
    }
  }
}

function primrose(e: Easel, r: Rnd, v: number): void {
  rosette(e, r, 9, 0.42, 0.17, 0x4b7f48, 0x9cc25c);
  rosette(e, r, 5, 0.28, 0.13, 0x5f9450, 0xb3d06a);
  const heads: P2[] = v
    ? [
        [-0.2, 0.5],
        [0.02, 0.62],
        [0.22, 0.52],
        [-0.06, 0.38],
        [0.14, 0.36],
      ]
    : [
        [-0.12, 0.6],
        [0.14, 0.6],
        [-0.26, 0.4],
        [0.04, 0.42],
        [0.28, 0.4],
      ];
  e.petal = true;
  for (const [x, y] of heads) {
    e.petals(x, y, 0.115, 5, 0.105, 0.72, 0xfff6b8, 0xe6d57c, r(), 0.7);
    e.oval(x, y, 0.03, 0.024, 0xf6c545, 0xd99e2c);
  }
  e.petal = false;
}

function cowslip(e: Easel, r: Rnd, v: number): void {
  rosette(e, r, 8, 0.32, 0.12, 0x4b7f48, 0x9cc25c);
  const stalks: P2[] = v
    ? [
        [-0.12, 0.86],
        [0.16, 0.7],
      ]
    : [
        [0.02, 0.9],
        [-0.2, 0.66],
        [0.22, 0.6],
      ];
  for (const [x, y] of stalks) {
    stem(e, r, x * 0.3, x, y - 0.04, 0.02, 0x7fa56a, 0xb6cc92);
    // A bunch of keys, hung to one side.
    for (let k = 0; k < 7; k++) {
      const s = (k / 6 - 0.35) * 1.1;
      const [px, py] = [x + s * 0.14, y - Math.abs(s - 0.1) * 0.05];
      e.leaf(x, y - 0.02, Math.atan2(py - y + 0.05, px - x), 0.09, 0.026, 0xa9c284, 0xd3dfa8);
      e.leaf(px, py + 0.03, -UP + s * 0.7, 0.1, 0.05, 0xb9cf90, 0xdbe6b2, 0.4);
      e.petal = true;
      e.oval(px + s * 0.03, py - 0.06, 0.033, 0.026, 0xffdc4e, 0xe3a72a);
      e.petal = false;
    }
  }
}

function scabious(e: Easel, r: Rnd, v: number): void {
  blades(e, r, 4, 0.4, 0.2, STEM_DEEP, 0xa9b782, 0.016);
  const heads: P2[] = v
    ? [
        [-0.2, 0.84],
        [0.16, 0.9],
        [0.3, 0.6],
      ]
    : [
        [0.12, 0.88],
        [-0.18, 0.72],
        [0.3, 0.68],
        [-0.3, 0.5],
      ];
  for (const [x, y] of heads) stem(e, r, x * 0.25, x, y, 0.012, 0x5b7d5a, 0x93ab84);
  for (const [x, y] of heads) {
    e.petal = true;
    // A pincushion with a frill to it.
    for (let k = 0; k < 11; k++) {
      const a = UP + ((k - 5) / 11) * TAU;
      e.leaf(
        x,
        y,
        Math.atan2(Math.sin(a) * 0.55, Math.cos(a)),
        0.1 * (0.62 + 0.38 * Math.abs(Math.cos(a))),
        0.05,
        0x8d83cf,
        0xcfc6f6,
        0.75,
      );
    }
    e.oval(x, y + 0.012, 0.055, 0.036, 0xc2b7ef, 0x857ac4);
    for (let k = 0; k < 7; k++) e.oval(x + sway(r, 0.042), y + 0.012 + r() * 0.03, 0.009, 0.009, 0xf4effc);
    e.petal = false;
  }
}

function yarrow(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 6; k++) {
    const side = k % 2 ? 1 : -1;
    const [x, y] = [side * 0.02, 0.05 + k * 0.075];
    const a = UP - side * (0.95 - k * 0.06);
    e.line(
      [
        [x, y],
        [x + Math.cos(a) * 0.24, y + Math.sin(a) * 0.24],
      ],
      0.03,
      0.014,
      0x55805a,
      0x93b184,
    );
  }
  const heads: [number, number, number][] = v
    ? [
        [0, 0.88, 0.34],
        [0.28, 0.7, 0.24],
      ]
    : [
        [-0.1, 0.86, 0.32],
        [0.22, 0.78, 0.28],
        [-0.32, 0.62, 0.2],
      ];
  for (const [x, y] of heads) stem(e, r, x * 0.25, x, y - 0.03, 0.017, 0x5b7d5a, 0x93a884);
  for (const [x, y, w] of heads) umbel(e, r, x, y, w, v ? 0xfbe9ee : 0xfbf7ec, 0xcdc9b4, 18, true);
}

function clover(e: Easel, r: Rnd, v: number): void {
  // Leaves in threes with a pale mark, close to the ground, the heads just over them.
  for (let k = 0; k < 11; k++) {
    const x = ((k * 0.618) % 1) * 0.68 - 0.34;
    const y = 0.12 + r() * 0.24;
    e.line(
      [
        [x * 0.6, 0],
        [x, y],
      ],
      0.012,
      0.01,
      STEM_DEEP,
      STEM,
    );
    for (const a of [UP, UP + 2.1, UP - 2.1]) {
      e.leaf(x, y, a, 0.13, 0.11, 0x4d8648, vary(0x82b356, r, 1), 0.62);
      e.line(
        [
          [x + Math.cos(a) * 0.06 - 0.022, y + Math.sin(a) * 0.05],
          [x + Math.cos(a) * 0.075 + 0.022, y + Math.sin(a) * 0.05],
        ],
        0.01,
        0.01,
        0xb9d694,
      );
    }
  }
  const heads: P2[] = v
    ? [
        [-0.24, 0.6],
        [0.04, 0.74],
        [0.27, 0.56],
      ]
    : [
        [-0.1, 0.7],
        [0.18, 0.62],
        [-0.3, 0.5],
        [0.33, 0.44],
      ];
  for (const [x, y] of heads) {
    e.line(
      [
        [x * 0.6, 0.1],
        [x, y],
      ],
      0.013,
      0.011,
      STEM_DEEP,
      STEM,
    );
    e.petal = true;
    e.oval(x, y, 0.075, 0.075, 0xd779a4, 0x8f4a80);
    for (let k = 0; k < 14; k++) {
      const a = UP + sway(r, 2.4);
      const d = 0.035 + r() * 0.03;
      e.leaf(x + Math.cos(a) * d * 0.5, y + Math.sin(a) * d * 0.5, a, 0.05, 0.02, 0xc86699, 0xf6b9d2, 0.6);
    }
    e.petal = false;
  }
}

function knapweed(e: Easel, r: Rnd, v: number): void {
  blades(e, r, 3, 0.45, 0.2, STEM_DEEP, 0x9bb06c, 0.018);
  const heads: P2[] = v
    ? [
        [0.02, 0.9],
        [-0.24, 0.74],
        [0.26, 0.68],
        [0.1, 0.5],
      ]
    : [
        [-0.14, 0.86],
        [0.18, 0.8],
        [-0.32, 0.6],
        [0.34, 0.54],
      ];
  for (const [x, y] of heads) stem(e, r, x * 0.3, x, y - 0.03, 0.016, 0x4f6f4a, 0x86985f);
  for (let k = 0; k < 6; k++)
    e.leaf(
      (k % 2 ? 1 : -1) * 0.03,
      0.1 + k * 0.09,
      UP - (k % 2 ? 1 : -1) * 0.7,
      0.17,
      0.034,
      0x47704a,
      0x8aa866,
    );
  for (const [x, y] of heads) {
    e.oval(x, y - 0.025, 0.042, 0.045, 0x7d6144, 0x43362c);
    e.petal = true;
    for (let k = 0; k < 13; k++) {
      const a = UP + ((k - 6) / 6) * 1.45;
      const l = 0.115 - 0.02 * (k % 2);
      e.line(
        [
          [x, y],
          [x + Math.cos(a) * l, y + 0.005 + Math.sin(a) * l * 0.7],
        ],
        0.012,
        0.022,
        0x92408c,
        k % 2 ? 0xd580cb : 0xbb5cb2,
      );
    }
    e.petal = false;
  }
}

function daisy(e: Easel, r: Rnd, v: number): void {
  rosette(e, r, 9, 0.24, 0.1, 0x4b7f48, 0x93bd5c, -0.12);
  rosette(e, r, 7, 0.2, 0.09, 0x4b7f48, 0x93bd5c, 0.2);
  const heads: P2[] = v
    ? [
        [-0.3, 0.5],
        [-0.06, 0.66],
        [0.2, 0.52],
        [0.36, 0.38],
        [0.02, 0.36],
      ]
    : [
        [-0.2, 0.62],
        [0.1, 0.56],
        [0.32, 0.6],
        [-0.36, 0.38],
        [0.06, 0.34],
      ];
  for (const [x, y] of heads) stem(e, r, x * 0.7, x, y, 0.016, STEM_DEEP, 0xa9c07a);
  e.petal = true;
  for (const [x, y] of heads) {
    e.petals(x, y, 0.11, 13, 0.042, 0.7, 0xffffff, 0xf0d3dc, r());
    e.oval(x, y, 0.042, 0.032, 0xfccf3a, 0xdf9a26);
  }
  e.petal = false;
}

/** What is left of the tall flowers when the year is over: brown frames that stand through the snow. */
function skeleton(e: Easel, r: Rnd, v: number): void {
  if (v) {
    // Teasels.
    for (const [x, y] of [
      [-0.14, 0.78],
      [0.16, 0.9],
      [0.3, 0.62],
    ] as const) {
      stem(e, r, x * 0.4, x, y - 0.1, 0.015, 0x6d523c, 0x94724e);
      e.oval(x, y, 0.045, 0.085, 0xb08a5c, 0x67492f);
      for (const s of [-1, 1])
        e.line(
          [
            [x, y - 0.09],
            [x + s * 0.085, y - 0.02],
            [x + s * 0.075, y + 0.06],
          ],
          0.01,
          0.004,
          0x8a6848,
          0xa9845a,
        );
    }
    return;
  }
  const main = stem(e, r, 0, 0.02, 0.84, 0.018, 0x6d523c, 0x94724e);
  for (const [x, y] of [
    [0.02, 0.88],
    [-0.28, 0.72],
    [0.28, 0.66],
  ] as const) {
    if (x !== 0.02) e.line([main[2]!, [x * 0.7, y - 0.14], [x, y - 0.1]], 0.013, 0.01, 0x7d6044);
    for (let k = -3; k <= 3; k++) {
      const [px, py] = [x + k * 0.045, y - Math.abs(k) * 0.008];
      e.line(
        [
          [x, y - 0.1],
          [px, py],
        ],
        0.009,
        0.007,
        0x8a6848,
        0xa9845a,
      );
      e.oval(px, py + 0.008, 0.02, 0.016, 0xa07c54, 0x5f452f);
    }
  }
}

/** A clump of seeding grass: leaves arching below, stalks standing out of it with their heads on. */
function seeding(
  head: (e: Easel, r: Rnd, x: number, y: number, a: number) => void,
  stalks: number,
  tip: number,
): Paint {
  return (e, r, v) => {
    blades(e, r, 13, 0.62, 0.3, 0x5b8248, 0xb3c46c, 0.024);
    for (let k = 0; k < stalks; k++) {
      const x = ((k + 0.5) / stalks - 0.5) * 0.54 + sway(r, 0.04);
      const y = 0.74 + r() * 0.2 - Math.abs(x) * 0.25 + (v ? 0.02 : 0);
      e.line(
        [
          [x * 0.3, 0],
          [x * 0.55, y * 0.5],
          [x * 0.86, y * 0.86],
          [x, y],
        ],
        0.012,
        0.007,
        0x86a058,
        tip,
      );
      head(e, r, x, y, UP - x * 0.9);
    }
  };
}

/** Cocksfoot and the oats: loose plumes of spikelets, purple in June. */
const plumes = seeding(
  (e, r, x, y, a) => {
    for (let k = 0; k < 10; k++) {
      const t = k / 9;
      const side = k % 2 ? 1 : -1;
      const w = 0.075 * Math.sin((0.25 + 0.7 * t) * Math.PI);
      const [px, py] = [
        x + Math.cos(a) * 0.17 * (t - 0.8) + side * w * 0.7,
        y + Math.sin(a) * 0.17 * (t - 0.8),
      ];
      e.leaf(px, py, a + side * 0.4, 0.052, 0.022, 0x9b7f78, vary(0xc9ab98, r, 1.6), 0.5);
    }
  },
  6,
  0xb6ad72,
);

/** Foxtail and timothy: a soft spike to a stalk. */
const spikes = seeding(
  (e, r, x, y, a) => {
    e.line(
      [
        [x - Math.cos(a) * 0.13, y - Math.sin(a) * 0.13],
        [x - Math.cos(a) * 0.06, y - Math.sin(a) * 0.06],
        [x, y],
      ],
      0.036,
      0.018,
      0xa3a56a,
      vary(0xd6cd96, r, 1.2),
    );
  },
  8,
  0xbfb878,
);

/** The hill's wiry grass: a fountain of pale hair, bleached at the tips. */
function tussock(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 34; k++) {
    const x = sway(r, 0.1);
    const lean = sway(r, 0.42);
    const h = (v ? 0.86 : 0.76) - Math.abs(lean) * 0.8 + sway(r, 0.08);
    const drop = Math.abs(lean) * 0.3;
    e.line(
      [
        [x, 0],
        [x + lean * 0.3, h * 0.6],
        [x + lean * 0.72, h],
        [x + lean, h - drop],
      ],
      0.017,
      0.005,
      vary(0x7f8a4c, r, 1.2),
      vary(k % 3 ? 0xcdbf86 : 0xaeb673, r, 1.4),
    );
  }
}

/** A fan of short leaves out of one heart at (x, y), `k` tall, deep at the foot and bright where they end. */
function fan(e: Easel, r: Rnd, x: number, y: number, k: number, n: number, w: number): void {
  for (let i = 0; i < n; i++) {
    // From the middle out, so the outer leaves lie over the inner ones' feet.
    const t = ((i * 2 + 1) / n) % 1;
    const lean = ((t - 0.5) * 1.15 + sway(r, 0.12)) * k;
    const h = (0.86 * k - Math.abs(lean) * 0.62) * (0.72 + 0.28 * r());
    e.line(
      [
        [x + lean * 0.16, y],
        [x + lean * 0.34, y + h * 0.5],
        [x + lean * 0.7, y + h * 0.88],
        [x + lean, y + h * (1 - (Math.abs(lean) * 0.18) / k)],
      ],
      w,
      w * 0.24,
      vary(0x41702f, r, 1),
      vary(i % 3 ? 0xb4da66 : 0x86b850, r, 1.3),
    );
  }
}

/** A tuft of lawn grass. */
const tuft: Paint = (e, r, v) => fan(e, r, 0, 0, 1, 11 + v * 3, 0.052);

/**
 * Places in a patch of small things as it lies on the ground, seen from over it: a rough oval, the far ones
 * first so that the near stand before them.
 */
function patchOf(r: Rnd, n: number, high: number): P2[] {
  const out: P2[] = [];
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996 + r() * 0.5;
    const d = Math.sqrt((k + 0.5) / n) * (0.82 + 0.22 * r());
    out.push([Math.cos(a) * d * 0.4, 0.05 + (0.5 + 0.5 * Math.sin(a) * d) * high]);
  }
  return out.sort((p, q) => q[1] - p[1]);
}

/** A company of tufts, as they come up together where the mower turns. */
const tufts: Paint = (e, r, v) => {
  for (const [x, y] of patchOf(r, 6 + v, 0.6)) fan(e, r, x, y, 0.2 + 0.13 * r(), 7, 0.021);
};

/** A drift of daisies: a dozen and more small white suns over their flat leaves. */
const daisyDrift: Paint = (e, r, v) => {
  const at = patchOf(r, 15 + v * 4, 0.74);
  for (const [x, y] of at) if (r() < 0.6) fan(e, r, x + sway(r, 0.05), y - 0.05, 0.12, 5, 0.017);
  e.petal = true;
  for (const [x, y] of at) {
    const k = 0.8 + 0.4 * r();
    e.oval(x, y, 0.04 * k, 0.029 * k, 0xffffff, 0xe6d9e2);
    e.oval(x, y + 0.002, 0.014 * k, 0.011 * k, 0xfccf3a, 0xe0a42c);
  }
  e.petal = false;
};

/** A mat of clover: leaves in threes with a pale mark, and a few heads over them. */
const cloverMat: Paint = (e, r, v) => {
  for (const [x, y] of patchOf(r, 26, 0.66))
    for (const a of [UP, UP + 2.1, UP - 2.1])
      e.leaf(x, y, a, 0.062, 0.056, 0x3f7844, vary(0x74a852, r, 1.2), 0.62);
  const heads = patchOf(r, 6 + v, 0.68);
  for (const [x, y] of heads)
    e.line(
      [
        [x, y - 0.03],
        [x, y + 0.05],
      ],
      0.012,
      0.01,
      STEM_DEEP,
      STEM,
    );
  e.petal = true;
  for (const [x, y] of heads)
    e.oval(x, y + 0.06, 0.036, 0.032, v === 1 ? 0xf3ecdf : 0xdf93c0, v === 1 ? 0xc9b7ab : 0xa8588f);
  e.petal = false;
};

/** Dandelions: a flat star of toothed leaves, two or three suns over it, and a clock. */
function dandelion(e: Easel, r: Rnd, v: number): void {
  rosette(e, r, 7, 0.34, 0.09, 0x46743a, 0x7fae4e);
  const heads: P2[] = v
    ? [
        [-0.2, 0.62],
        [0.14, 0.8],
        [0.3, 0.44],
      ]
    : [
        [0.16, 0.58],
        [-0.14, 0.76],
      ];
  heads.forEach(([x, y], k) => {
    stem(e, r, x * 0.25, x, y);
    e.petal = true;
    if (k === heads.length - 1 && v !== 1) {
      e.oval(x, y, 0.15, 0.15, 0xf4f3ec, 0xcfd3cf);
      e.oval(x, y, 0.035, 0.035, 0x9b8a63);
    } else {
      e.petals(x, y, 0.15, 15, 0.055, 0.62, 0xffd63a, 0xe9a41f, r());
      e.oval(x, y + 0.004, 0.06, 0.042, 0xf8bf28, 0xdf9620);
    }
    e.petal = false;
  });
}

/** Soft rush: dark upright spears, a brown tassel under the tip of some. */
function rush(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 24; k++) {
    const x = sway(r, 0.12);
    const lean = x * 1.1 + sway(r, 0.07);
    const h = 0.62 + r() * 0.34;
    e.line(
      [
        [x, 0],
        [x + lean * 0.4, h * 0.55],
        [x + lean, h],
      ],
      0.018,
      0.006,
      vary(0x4f7f52, r, 1),
      vary(0x9dbb68, r, 1.2),
    );
    if (k % 3 === (v ? 1 : 0)) {
      const [px, py] = [x + lean * 0.78 + 0.012, h * 0.82];
      e.oval(px, py, 0.022, 0.03, 0xa0774c, 0x5f4230);
    }
  }
}

/** Nettles, where people have been: toothed leaves in pairs hanging off upright stems. */
function nettle(e: Easel, r: Rnd, v: number): void {
  const stems: [number, number][] = v
    ? [
        [-0.26, 0.58],
        [0.02, 0.92],
        [0.24, 0.72],
      ]
    : [
        [-0.28, 0.74],
        [-0.06, 0.52],
        [0.1, 0.9],
        [0.32, 0.56],
      ];
  for (const [x, tall] of stems) {
    const h = tall + r() * 0.05;
    stem(e, r, x * 0.6, x, h, 0.018, 0x4a7146, 0x8caa5c);
    // Pairs of toothed leaves hung from it, the low ones long and drooping, the top ones a small star.
    for (let k = 0; k < 5; k++) {
      const t = 0.26 + k * 0.17;
      const l = 0.23 * (1.15 - 0.72 * t);
      for (const side of [-1, 1]) {
        const droop = -0.62 + 1.05 * t + (r() - 0.5) * 0.24;
        e.leaf(
          x * (0.6 + 0.4 * t * t),
          h * t,
          side > 0 ? droop : Math.PI - droop,
          l,
          l * 0.5,
          0x4b7c45,
          vary(0x95bb5c, r, 0.9),
          0.36,
        );
        if (k > 1 && k < 4)
          e.line(
            [
              [x + side * 0.015, h * t - 0.01],
              [x + side * 0.05, h * t - 0.06],
            ],
            0.01,
            0.006,
            0xaab67a,
            0xc7cc9a,
          );
      }
    }
  }
}

/** Dock: broad leaves, and a rusty spire of seed over them. */
function dock(e: Easel, r: Rnd, v: number): void {
  for (let k = 0; k < 6; k++) {
    const side = k % 2 ? 1 : -1;
    e.leaf(
      side * 0.02,
      0.02,
      UP - side * (1.2 - k * 0.17),
      0.42 - k * 0.02,
      0.13,
      0x3e6d40,
      k % 3 === 2 ? 0xa8703e : 0x86a850,
      0.55,
    );
  }
  for (const [x, top] of v
    ? ([[0.05, 0.96]] as const)
    : ([
        [-0.1, 0.92],
        [0.18, 0.74],
      ] as const)) {
    stem(e, r, x * 0.4, x, top, 0.018, 0x7a5a3c, 0x9a5c3c);
    for (let k = 0; k < 44; k++) {
      const t = 0.42 + 0.58 * r();
      const w = 0.062 * (1.16 - t);
      e.oval(
        x * (0.4 + 0.6 * t * t) + sway(r, w + 0.012),
        top * t,
        0.017,
        0.015,
        vary(0xb5603c, r, 1.6),
        0x763a28,
      );
    }
  }
}

/** A hart's tongue or a male fern, for a crack in a rock. */
function fern(e: Easel, r: Rnd, v: number): void {
  const n = v ? 7 : 6;
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1);
    const a = 0.42 + (Math.PI - 0.84) * t;
    const l = 0.4 + 0.42 * Math.sin(t * Math.PI) + sway(r, 0.04);
    const bend = Math.cos(a) * 0.02;
    const spine = [0, 0.35, 0.7, 1].map((u): P2 => [
      Math.cos(a) * l * u + bend * u * u,
      Math.sin(a) * l * u - 0.1 * u * u * Math.abs(Math.cos(a)),
    ]);
    e.line(spine, 0.014, 0.006, 0x4a6a3c, 0x7f9f4e);
    for (let j = 1; j < 12; j++) {
      const u = j / 12;
      const i = Math.min(2, Math.floor(u * 3));
      const f = u * 3 - i;
      const [px, py] = [
        spine[i]![0] + (spine[i + 1]![0] - spine[i]![0]) * f,
        spine[i]![1] + (spine[i + 1]![1] - spine[i]![1]) * f,
      ];
      for (const s of [-1, 1])
        e.leaf(
          px,
          py,
          a + s * 1.15,
          0.115 * Math.sin((0.16 + 0.8 * u) * Math.PI),
          0.034,
          0x3b6b42,
          vary(0x7fb052, r, 1),
          0.4,
        );
    }
  }
}

/**
 * The plants, in the order of their cells. (The order is the sheet's and the client's; a new one goes at the
 * end.)
 */
export const HERBS = [
  { id: 'ox-eye', tall: 0.36, tint: 0xf3f1e4, paint: oxeye },
  { id: 'poppy', tall: 0.34, tint: 0xd63a24, paint: poppy },
  { id: 'cornflower', tall: 0.36, tint: 0x6a89dc, paint: cornflower },
  { id: 'buttercup', tall: 0.28, tint: 0xf0c832, paint: buttercup },
  { id: 'cow-parsley', tall: 0.52, tint: 0xe9edd6, paint: cowParsley },
  { id: 'meadowsweet', tall: 0.5, tint: 0xefe3bb, paint: meadowsweet },
  { id: 'foxglove', tall: 0.62, tint: 0xc96fae, paint: foxglove },
  { id: 'thistle', tall: 0.46, tint: 0xb47fc0, paint: thistle },
  { id: 'harebell', tall: 0.26, tint: 0xa3b3f0, paint: harebell },
  { id: 'heather', tall: 0.3, tint: 0xb987b2, paint: heather },
  { id: 'primrose', tall: 0.17, tint: 0xf4e9a4, paint: primrose },
  { id: 'cowslip', tall: 0.24, tint: 0xf0d35c, paint: cowslip },
  { id: 'scabious', tall: 0.38, tint: 0xb4abe0, paint: scabious },
  { id: 'yarrow', tall: 0.32, tint: 0xefeadb, paint: yarrow },
  { id: 'clover', tall: 0.16, tint: 0xc4759b, paint: clover },
  { id: 'knapweed', tall: 0.38, tint: 0xb469ac, paint: knapweed },
  { id: 'daisy', tall: 0.11, tint: 0xf7f2ea, paint: daisy },
  { id: 'skeleton', tall: 0.46, tint: 0x9a7a58, paint: skeleton },
  { id: 'plumes', tall: 0.46, tint: 0xc0a893, paint: plumes },
  { id: 'spikes', tall: 0.42, tint: 0xcfc88e, paint: spikes },
  { id: 'tussock', tall: 0.3, tint: 0xc3bb80, paint: tussock },
  { id: 'rush', tall: 0.36, tint: 0x6b8f5c, paint: rush },
  { id: 'nettle', tall: 0.4, tint: 0x6f9a4c, paint: nettle },
  { id: 'dock', tall: 0.42, tint: 0xa8633f, paint: dock },
  { id: 'fern', tall: 0.26, tint: 0x6b9a4c, paint: fern },
  ...GARDEN_HERBS,
  // What a lawn has in it.
  { id: 'tuft', tall: 0.15, tint: 0x86b850, paint: tuft },
  { id: 'dandelion', tall: 0.14, tint: 0xf6c832, paint: dandelion },
  // And in companies, as it lies to somebody who looks down on it (the client's stickers).
  { id: 'tufts', tall: 0.46, tint: 0x7fb04c, paint: tufts, laid: true },
  { id: 'daisy-drift', tall: 0.5, tint: 0xf4f0ee, paint: daisyDrift, laid: true },
  { id: 'clover-mat', tall: 0.44, tint: 0x6b9d56, paint: cloverMat, laid: true },
] as const satisfies readonly Herb[];

export type HerbId = (typeof HERBS)[number]['id'];
export type { Herb };

/** Cells a plant is painted in, each a different one of its kind. */
export const HERB_SHAPES = 3;
export const HERB_CELL = 96;
/**
 * Texels left clear all round a cell, or at the smaller sizes the foot of one plant is drawn as a line over the
 * head of the plant in the cell below. (A card shows the whole cell: `HERB_FRAME`.)
 */
const GUTTER = 4;
/** What a card is to the plant on it: how much larger, and how far under the plant's foot it begins. */
export const HERB_FRAME = {
  grow: HERB_CELL / (HERB_CELL - 2 * GUTTER),
  foot: GUTTER / (HERB_CELL - 2 * GUTTER),
} as const;
const COLUMNS = 10;
const CELLS = HERBS.length * HERB_SHAPES;
export const HERB_GRID = [COLUMNS, Math.ceil(CELLS / COLUMNS)] as const;

/**
 * Paints the sheet a few plants at a time (`step`, true when it is done), so a client can spread the work over
 * its first frames; `sheets` is then the sheet at full size and at every size below, each half the last.
 */
export class HerbPainter {
  readonly sheets: PlantSheet[];
  private next = 0;

  constructor() {
    const width = COLUMNS * HERB_CELL;
    const height = HERB_GRID[1] * HERB_CELL;
    this.sheets = [
      { data: new Uint8Array(width * height * 4), marks: new Uint8Array(width * height), width, height },
    ];
  }

  step(plants: number = HERBS.length): boolean {
    const top = this.sheets[0]!;
    for (let n = 0; n < plants && this.next < HERBS.length; n++, this.next++) {
      const k = this.next;
      for (let v = 0; v < HERB_SHAPES; v++) {
        const at = k * HERB_SHAPES + v;
        const [x, y] = [(at % COLUMNS) * HERB_CELL, Math.floor(at / COLUMNS) * HERB_CELL];
        HERBS[k]!.paint(
          new Easel(top.data, top.marks, top.width, x + GUTTER, y + GUTTER, HERB_CELL - 2 * GUTTER),
          seeded(k * 97 + v * 31 + 5),
          v,
        );
      }
    }
    if (this.next < HERBS.length) return false;
    for (let s = top; this.sheets.length === 1 || s.width > 1 || s.height > 1;) {
      s = shrinkSheet(s);
      this.sheets.push(s);
    }
    return true;
  }
}

/** The whole sheet and its smaller sizes at once (a test, the gallery). */
export function herbSheets(): PlantSheet[] {
  const p = new HerbPainter();
  p.step();
  return p.sheets;
}
