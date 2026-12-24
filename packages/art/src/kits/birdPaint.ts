// The birds' bodies and wings, painted with kits/coat.ts: a swallow, a gray goose, a rook, a kestrel, a barn
// owl, a robin, the white stork, and the waterfowl (a drake and his duck, a swan, and their young).
//
// A bird in the air faces +z about its own middle; a perched one stands on y 0. A wing lies flat from the
// shoulder at the origin toward +x, its coverts and its flight feathers two colors with a clean edge, the
// long feathers of a broad one spread like fingers. A wing with a wrist comes in two pieces, so a
// big bird rows with it instead of flapping a board.
import type { BufferGeometry } from 'three';
import type { V3 } from '../geometry';
import { add, blots, Hide, lerp3, norm, tone, type Mark, type Paint, type Ring } from './coat';

const UP: V3 = [0, 1, 0];

/** A body along z: rows of [z, height of the middle, half width, half height], closed at both ends. */
function torso(
  h: Hide,
  rows: readonly [number, number, number, number][],
  seg: number,
  paint: Paint,
  marks?: readonly Mark[],
): void {
  const first = rows[0]!;
  const last = rows[rows.length - 1]!;
  const rings: Ring[] = rows.map(([z, y, rx, ry]) => ({ p: [0, y, z] as V3, rx, ry }));
  if (first[2]) rings.unshift({ p: [0, first[1], first[0] - first[3] * 0.6], rx: 0, ry: 0 });
  if (last[2]) rings.push({ p: [0, last[1], last[0] + last[3] * 0.6], rx: 0, ry: 0 });
  h.skin({ rings, seg, side: [1, 0, 0], paint, marks });
}

/** A flat feather or a web of them: a triangle with a face up and one down. */
function web(h: Hide, a: V3, b: V3, c: V3, top: Paint, under: Paint, tilt: V3 = UP): void {
  const n = norm(tilt);
  const d: V3 = [-n[0], -n[1], -n[2]];
  h.tri3(a, n, b, n, c, n, top);
  h.tri3(a, d, b, d, c, d, under);
}

interface WingShape {
  /** The leading and the trailing edge at the shoulder (z). */
  lead: number;
  trail: number;
  /** The wrist on the leading edge, and the trailing edge under it (x, z). */
  wrist: [number, number];
  tail: number;
  /** The tip (x, z), and how many of the long feathers stand apart as fingers (0 a closed point). */
  tip: [number, number];
  fingers: number;
  /** How far the wrist stands above the shoulder, and the tip above the wrist. */
  rise?: [number, number];
  coverts: Paint;
  flight: Paint;
  under: Paint;
  underTip?: Paint;
  /** The tips of the fingers. */
  ends?: Paint;
  /** Notches in the trailing edge. */
  notch?: number;
}

/** The arm of a wing: from the shoulder to the wrist. */
function arm(h: Hide, w: WingShape, share = 0.5): void {
  const [wx, wz] = w.wrist;
  const rise = w.rise?.[0] ?? 0;
  const at = (u: number, k: number, up = 0): V3 => {
    const lead = w.lead + (wz - w.lead) * u;
    const trail = w.trail + (w.tail - w.trail) * u;
    return [wx * u, rise * u + up, lead + (trail - lead) * k];
  };
  const camber = (w.lead - w.trail) * 0.07;
  // Coverts in two bays, their lower edge scalloped where they lie on the flight feathers.
  const n = 3;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n];
    const m = (a + b) / 2;
    web(h, at(a, 0), at(b, 0), at(b, share, camber), w.coverts, w.under, [0, 1, 0.25]);
    web(h, at(a, 0), at(b, share, camber), at(a, share, camber), w.coverts, w.under, [0, 1, 0.25]);
    web(h, at(a, share, camber), at(b, share, camber), at(m, share + 0.14, camber), w.coverts, w.under);
    // The flight feathers, their ends rounded.
    const back = 1 - (w.notch ?? 0.08);
    web(
      h,
      at(a, share, camber * 0.8),
      at(b, share, camber * 0.8),
      at(b, back),
      w.flight,
      w.under,
      [0, 1, -0.25],
    );
    web(h, at(a, share, camber * 0.8), at(b, back), at(a, back), w.flight, w.under, [0, 1, -0.25]);
    web(h, at(a, back), at(b, back), at(m, 1.02), w.flight, w.under, [0, 1, -0.25]);
  }
}

/** The hand of a wing, from the wrist out: `from` is where its own origin lies (the wrist, or the shoulder for a wing in one piece). */
function hand(h: Hide, w: WingShape, from: V3 = [0, 0, 0]): void {
  const [wx, wz] = w.wrist;
  const [r0, r1] = w.rise ?? [0, 0];
  const at = (x: number, z: number, up = 0): V3 => [
    x - from[0],
    r0 * Math.min(1, x / wx) + r1 * Math.max(0, (x - wx) / (w.tip[0] - wx)) + up - from[1],
    z - from[2],
  ];
  const [tx, tz] = w.tip;
  const W = at(wx, wz);
  const root = at(wx, w.tail);
  const n = Math.max(2, w.fingers || 3);
  // The long feathers fan from the wrist: from along the leading edge round to the trailing edge.
  const a0 = Math.atan2(tz - wz, tx - wx);
  const a1 = Math.atan2(w.tail - wz, 0.12 * (tx - wx));
  const long = Math.hypot(tx - wx, tz - wz);
  const short = wz - w.tail;
  const reach = (u: number): number => long + (short - long) * u ** 0.85;
  const point = (u: number, k: number): V3 => {
    const a = a0 + (a1 - a0) * u;
    return at(wx + Math.cos(a) * reach(u) * k, wz + Math.sin(a) * reach(u) * k);
  };
  const split = w.fingers ? 0.56 : 0.9;
  for (let i = 0; i < n; i++) {
    const [u, v] = [i / n, (i + 1) / n];
    const [p, q] = [point(u, split), point(v, split)];
    web(h, W, p, q, w.flight, w.underTip ?? w.under, [0.1, 1, 0]);
    const end = point(u + (w.fingers ? 0.24 : 0.4) / n, 1);
    web(
      h,
      p,
      end,
      w.fingers ? lerp3(p, q, 0.78) : q,
      w.ends ?? w.flight,
      w.ends ?? w.underTip ?? w.under,
      [0.1, 1, 0],
    );
  }
  web(h, W, point(1, split), root, w.flight, w.underTip ?? w.under);
  // The small coverts over the wrist.
  const fold = (w.tail - wz) * 0.42;
  web(
    h,
    add(W, UP, 0.0012),
    add(at(wx + long * 0.3, wz + (tz - wz) * 0.3), UP, 0.0012),
    add(at(wx, wz + fold), UP, 0.0012),
    w.coverts,
    w.under,
  );
}

/** A whole wing, or its arm and its hand apart (the hand about the wrist). */
function wingOf(size: number, w: WingShape): BufferGeometry {
  const h = new Hide(size, size);
  arm(h, w);
  hand(h, w);
  return h.build();
}
function wingPair(size: number, w: WingShape): { wing: BufferGeometry; tip: BufferGeometry; wrist: V3 } {
  const a = new Hide(size, size);
  arm(a, w);
  const wrist: V3 = [w.wrist[0], w.rise?.[0] ?? 0, 0];
  const b = new Hide(size, size);
  hand(b, w, wrist);
  return { wing: a.build(), tip: b.build(), wrist };
}

/** A fan of a tail from `z` back to `end`: `n` feathers across `wide` at the end, a band near it if asked. */
function fan(
  h: Hide,
  y: number,
  z: number,
  end: number,
  narrow: number,
  wide: number,
  n: number,
  top: number,
  under: number,
  o: { band?: number; ends?: number; round?: number; drop?: number } = {},
): void {
  const at = (i: number, k: number): V3 => {
    const u = (i / n) * 2 - 1;
    const long = 1 - (o.round ?? 0.18) * u * u;
    return [
      u * (narrow + (wide - narrow) * k),
      y - (o.drop ?? 0) * k + (1 - u * u) * 0.12 * wide,
      z + (end - z) * k * long,
    ];
  };
  for (let i = 0; i < n; i++) {
    const cuts = o.band !== undefined ? [0, 0.76, 0.92, 1] : [0, 1];
    const paint = o.band !== undefined ? [top, o.band, o.ends ?? top] : [top];
    for (let k = 0; k < cuts.length - 1; k++) {
      const [a, b] = [cuts[k]!, cuts[k + 1]!];
      web(h, at(i, a), at(i + 1, a), at(i + 1, b), paint[k]!, k === 1 ? paint[1]! : under);
      web(h, at(i, a), at(i + 1, b), at(i, b), paint[k]!, k === 1 ? paint[1]! : under);
    }
  }
}

/** An eye as a bird has it: a dark bead with a glint, a ring round it if it has one. */
function bead(h: Hide, at: V3, out: V3, r: number, ring?: number, dark = 0x17130f): void {
  if (ring !== undefined) h.spot(add(at, norm(out), -r * 0.2), out, r * 1.5, r * 0.3, 7, ring);
  h.spot(at, out, r, r * 0.5, 7, dark);
  h.spot(
    add(at, norm([out[0], out[1] + 0.6, out[2] + 0.5]), r * 0.55),
    norm([out[0], out[1] + 0.5, out[2] + 0.3]),
    r * 0.3,
    r * 0.15,
    4,
    0xf6f1e4,
  );
}

export interface FlierArt {
  /** Body, head and tail, in the air. */
  body: BufferGeometry;
  /** The right wing (or its arm), hinged along x 0 at `shoulder` (mirrored for the left). */
  wing: BufferGeometry;
  shoulder: V3;
  /** A big wing's hand, turning about `wrist` on the arm. */
  tip?: BufferGeometry;
  wrist?: V3;
  /** The bird on its feet, wings folded, on y 0; and its head, turning about `neck`, where it has one of its own. */
  perch?: BufferGeometry;
  head?: BufferGeometry;
  neck?: V3;
}

function swallow(): FlierArt {
  const blue = 0x27365f;
  const deep = 0x1b2542;
  const cream = 0xf4ead9;
  const rust = 0xb5532f;
  const h = new Hide(0.05, 0.05);
  torso(
    h,
    [
      [-0.05, 0.001, 0.0065, 0.0055],
      [-0.028, 0, 0.0125, 0.0105],
      [0.002, 0, 0.0158, 0.0135],
      [0.026, 0.0012, 0.0138, 0.0122],
      [0.04, 0.0025, 0.0116, 0.0106],
      [0.051, 0.002, 0.0072, 0.0066],
    ],
    7,
    blue,
    [
      { at: (p) => -0.0008 - p[1] - 0.06 * Math.max(0, p[2] - 0.02), paint: cream },
      { at: (p) => Math.min(p[2] - 0.034, 0.0015 - p[1]), paint: rust },
      { at: (p) => 0.003 - Math.abs(p[2] - 0.0315) - Math.max(0, p[1]) * 2, paint: deep },
    ],
  );
  h.bar(
    [
      [0, 0.0008, 0.053],
      [0, -0.0004, 0.0625],
    ],
    [0.0032, 0],
    4,
    0x15151a,
  );
  for (const s of [-1, 1]) {
    bead(h, [s * 0.0092, 0.0048, 0.0435], [s, 0.3, 0.4], 0.0021);
    // The fork: a short web with white windows, a long wire at each side.
    web(h, [s * 0.0008, 0.001, -0.05], [s * 0.0065, 0.001, -0.05], [s * 0.0125, 0.001, -0.086], blue, cream);
    web(h, [s * 0.0008, 0.001, -0.05], [s * 0.0125, 0.001, -0.086], [s * 0.002, 0.001, -0.068], blue, cream);
    web(
      h,
      [s * 0.0068, 0.0012, -0.056],
      [s * 0.0125, 0.0012, -0.082],
      [s * 0.026, 0.0005, -0.142],
      deep,
      deep,
    );
  }
  const wing: WingShape = {
    lead: 0.018,
    trail: -0.022,
    wrist: [0.05, 0.024],
    tail: -0.02,
    tip: [0.158, -0.058],
    fingers: 0,
    rise: [0.006, 0.002],
    coverts: blue,
    flight: deep,
    under: tone(cream, 0x8b8a90, 0.35),
    underTip: 0x4a4c58,
  };
  return { body: h.build(), wing: wingOf(0.05, wing), shoulder: [0.008, 0.005, 0.008] };
}

function goose(): FlierArt {
  const back = 0x85796b;
  const pale = 0xd4cabb;
  const dark = 0x4a433c;
  const orange = 0xe08a34;
  const h = new Hide(0.1, 0.1);
  const edge = blots(3, 60);
  torso(
    h,
    [
      [-0.128, 0.006, 0.02, 0.014],
      [-0.09, 0.002, 0.036, 0.03],
      [-0.03, -0.002, 0.05, 0.044],
      [0.03, 0, 0.049, 0.043],
      [0.08, 0.006, 0.033, 0.03],
      [0.115, 0.011, 0.0205, 0.019],
      [0.17, 0.016, 0.0145, 0.014],
      [0.215, 0.022, 0.0135, 0.0135],
      [0.238, 0.0255, 0.0175, 0.0165],
      [0.262, 0.0225, 0.0135, 0.012],
    ],
    8,
    back,
    [
      { at: (p) => Math.min(-0.012 - p[1] + 0.004 * edge(p), 0.11 - p[2]), paint: pale },
      { at: (p) => -0.088 - p[2] + 0.006 * edge(p), paint: 0xf5f1e6 },
    ],
  );
  // Pale edges laid across the back like tiles.
  for (let i = 0; i < 3; i++)
    for (const s of [-1, 1])
      h.stroke(
        [s * 0.006, 0.0445 - i * 0.004, 0.02 - i * 0.036],
        [s * 0.036, 0.031 - i * 0.003, 0.012 - i * 0.034],
        [s * 0.4, 1, 0],
        0.0042,
        -s * 0.004,
        pale,
      );
  h.bar(
    [
      [0, 0.021, 0.266],
      [0, 0.0185, 0.284],
      [0, 0.0155, 0.302],
    ],
    [0.0112, 0.0088, 0.003],
    6,
    orange,
  );
  h.spot([0, 0.0165, 0.3025], [0, 0.2, 1], 0.0036, 0.0012, 5, 0xf3e7cf);
  for (const s of [-1, 1]) {
    bead(h, [s * 0.0152, 0.031, 0.245], [s, 0.3, 0.3], 0.0034, orange);
    h.bar(
      [
        [s * 0.012, -0.03, -0.075],
        [s * 0.012, -0.026, -0.12],
      ],
      [0.0036, 0.0036],
      4,
      orange,
    );
    web(
      h,
      [s * 0.007, -0.025, -0.118],
      [s * 0.017, -0.025, -0.118],
      [s * 0.013, -0.02, -0.15],
      orange,
      orange,
    );
  }
  fan(h, 0.008, -0.12, -0.17, 0.014, 0.036, 4, dark, 0xf5f1e6, { band: dark, ends: 0xf5f1e6 });
  const w = wingPair(0.1, {
    lead: 0.055,
    trail: -0.048,
    wrist: [0.15, 0.075],
    tail: -0.045,
    tip: [0.33, -0.035],
    fingers: 5,
    rise: [0.012, 0.01],
    coverts: 0xb9b2a8,
    flight: dark,
    under: 0xa79c90,
    underTip: 0x6a625a,
  });
  return { body: h.build(), ...w, shoulder: [0.032, 0.018, 0.01] };
}

const ROOK = 0x26252e;
const ROOK_SHEEN = 0x3a3850;
const ROOK_DEEP = 0x1a1920;

function rookBill(h: Hide, at: V3, down: number): void {
  h.bar(
    [at, add(at, [0, -0.006 - down, 0.02]), add(at, [0, -0.016 - down * 2, 0.036])],
    [0.0078, 0.0056, 0.0008],
    5,
    0x9d978c,
  );
}

function rook(): FlierArt {
  const h = new Hide(0.08, 0.08);
  const sheen: Mark = {
    at: (p, n) => Math.min(n[1] - 0.45, 0.03 - Math.abs(p[2])) * 10 + 0.25 * blots(8, 90)(p),
    paint: ROOK_SHEEN,
  };
  torso(
    h,
    [
      [-0.055, 0.002, 0.016, 0.012],
      [-0.03, 0, 0.027, 0.023],
      [0.01, 0, 0.033, 0.029],
      [0.042, 0.004, 0.025, 0.023],
      [0.062, 0.008, 0.021, 0.0205],
      [0.08, 0.007, 0.0155, 0.0145],
    ],
    7,
    ROOK,
    [sheen],
  );
  rookBill(h, [0, 0.0055, 0.086], -0.004);
  for (const s of [-1, 1]) bead(h, [s * 0.0165, 0.012, 0.072], [s, 0.3, 0.4], 0.003, undefined, 0x0b0a0e);
  fan(h, 0.003, -0.05, -0.115, 0.013, 0.04, 4, ROOK_DEEP, ROOK_DEEP, { round: 0.3 });
  const wing: WingShape = {
    lead: 0.04,
    trail: -0.04,
    wrist: [0.085, 0.056],
    tail: -0.04,
    tip: [0.205, -0.012],
    fingers: 5,
    rise: [0.008, 0.012],
    coverts: ROOK,
    flight: ROOK_DEEP,
    under: 0x34333d,
    underTip: 0x2a2932,
  };
  // On a branch: upright, the wings folded over the back, ragged trousers, the head a little forward.
  const p = new Hide(0.12);
  p.skin({
    rings: [
      { p: [0, 0.026, -0.05], rx: 0, ry: 0 },
      { p: [0, 0.034, -0.036], rx: 0.02, ry: 0.018 },
      { p: [0, 0.052, -0.012], rx: 0.031, ry: 0.03 },
      { p: [0, 0.074, 0.01], rx: 0.029, ry: 0.029 },
      { p: [0, 0.094, 0.024], rx: 0.0215, ry: 0.0215 },
      { p: [0, 0.109, 0.034], rx: 0.0205, ry: 0.0195 },
      { p: [0, 0.114, 0.05], rx: 0.0135, ry: 0.0125 },
      { p: [0, 0.113, 0.06], rx: 0, ry: 0 },
    ],
    seg: 7,
    paint: ROOK,
    marks: [
      { at: (q, n) => Math.min(n[1] - 0.2, 0.09 - q[1]) * 8 + 0.2 * blots(4, 80)(q), paint: ROOK_SHEEN },
    ],
  });
  rookBill(p, [0, 0.1115, 0.056], 0);
  for (const s of [-1, 1]) {
    bead(p, [s * 0.016, 0.118, 0.043], [s, 0.3, 0.4], 0.003, undefined, 0x0b0a0e);
    p.lock({
      from: [s * 0.02, 0.082, 0.004],
      to: [s * 0.012, 0.022, -0.074],
      out: [s, 0.5, -0.2],
      w: 0.017,
      paint: ROOK_DEEP,
      tip: ROOK_DEEP,
      belly: 0.003,
      both: true,
      root: 0.8,
    });
    p.lock({
      from: [s * 0.012, 0.04, 0.006],
      to: [s * 0.012, 0.012, 0.004],
      out: [s, 0, 0.5],
      w: 0.01,
      paint: ROOK,
      belly: 0.005,
      both: true,
    });
    p.bar(
      [
        [s * 0.011, 0.02, 0.003],
        [s * 0.011, 0.001, 0.005],
      ],
      [0.0025, 0.0025],
      3,
      0x3a3835,
    );
  }
  p.lock({
    from: [0, 0.036, -0.04],
    to: [0, 0.004, -0.098],
    out: [0, 0.6, -0.4],
    w: 0.017,
    paint: ROOK_DEEP,
    belly: 0.002,
    both: true,
  });
  return { body: h.build(), wing: wingOf(0.08, wing), shoulder: [0.018, 0.012, 0.006], perch: p.build() };
}

function kestrel(): FlierArt {
  const chestnut = 0xb8683a;
  const gray = 0x93a0ab;
  const cream = 0xf0e0c0;
  const dark = 0x33292a;
  const h = new Hide(0.08, 0.08);
  torso(
    h,
    [
      [-0.05, 0.002, 0.011, 0.009],
      [-0.025, 0, 0.0195, 0.017],
      [0.01, -0.001, 0.0265, 0.0235],
      [0.036, 0.002, 0.021, 0.02],
      [0.05, 0.005, 0.0185, 0.0175],
      [0.063, 0.004, 0.0125, 0.012],
    ],
    7,
    chestnut,
    [
      { at: (p) => -0.004 - p[1] - Math.max(0, p[2] - 0.03) * 0.3, paint: cream },
      { at: (p) => Math.min(p[2] - 0.036, p[1] + 0.004), paint: gray },
    ],
  );
  h.bar(
    [
      [0, 0.003, 0.067],
      [0, 0.0015, 0.074],
      [0, -0.0045, 0.077],
    ],
    [0.0046, 0.0036, 0.0004],
    5,
    0x4b4a50,
  );
  for (const s of [-1, 1]) {
    bead(h, [s * 0.0142, 0.009, 0.0545], [s, 0.25, 0.5], 0.0031, 0xe4b53c);
    // The moustache.
    h.stroke([s * 0.0142, 0.004, 0.0595], [s * 0.0148, -0.009, 0.0535], [s, -0.2, 0.4], 0.0042, 0, dark);
    for (const [z, x] of [
      [0.02, 0.012],
      [0.004, 0.017],
      [-0.012, 0.011],
    ] as const)
      h.dab([s * x, -0.0225 + x * 0.45, z], [s * 0.4, -1, 0], 0.0026, 4, dark);
    for (const [z, x] of [
      [0.012, 0.009],
      [-0.004, 0.014],
      [-0.02, 0.007],
    ] as const)
      h.dab([s * x, 0.0228 - x * 0.42, z], [s * 0.4, 1, 0], 0.0028, 4, dark);
    h.bar(
      [
        [s * 0.007, -0.016, -0.02],
        [s * 0.007, -0.02, -0.036],
      ],
      [0.0024, 0.0018],
      3,
      0xe4b53c,
    );
  }
  fan(h, 0.002, -0.046, -0.142, 0.009, 0.047, 6, gray, tone(gray, cream, 0.4), {
    band: dark,
    ends: 0xf4f0e6,
    round: 0.2,
  });
  const wing: WingShape = {
    lead: 0.03,
    trail: -0.028,
    wrist: [0.075, 0.042],
    tail: -0.03,
    tip: [0.2, -0.034],
    fingers: 0,
    rise: [0.012, -0.002],
    coverts: chestnut,
    flight: dark,
    under: tone(cream, 0xb89f86, 0.3),
    underTip: 0x9c8b7c,
  };
  return { body: h.build(), wing: wingOf(0.08, wing), shoulder: [0.014, 0.01, 0.006] };
}

/** The heart of a barn owl's face, on a head whose middle is at `c`, looking along +z. */
function owlHead(h: Hide, c: V3): void {
  const gold = 0xd19a52;
  const white = 0xf8f3e8;
  h.ball(c, [0.03, 0.028, 0.026], 9, 6, gold, {
    marks: [
      {
        // A heart: two lobes over the eyes, a point under the bill.
        at: (p) => {
          const [x, y] = [Math.abs(p[0] - c[0]) / 0.025, (p[1] - c[1]) / 0.024];
          const lobe = 1 - ((x - 0.42) / 0.62) ** 2 - ((y - 0.16) / 0.66) ** 2;
          const point = Math.min(1 - Math.abs(x) * 1.25 - Math.max(0, -y) * 0.95, 0.5 - y);
          return p[2] - c[2] > 0.002 ? Math.max(lobe, point) : -1;
        },
        paint: white,
      },
    ],
  });
  for (const s of [-1, 1]) {
    bead(h, [c[0] + s * 0.0105, c[1] + 0.003, c[2] + 0.0245], [s * 0.35, 0.05, 1], 0.0046, 0xe9ddc6);
    h.stroke(
      [c[0] + s * 0.002, c[1] + 0.0225, c[2] + 0.016],
      [c[0] + s * 0.0265, c[1] + 0.004, c[2] + 0.0105],
      [s * 0.3, 0.3, 1],
      0.0022,
      -s * 0.006,
      0x9a6a38,
    );
  }
  h.lock({
    from: [c[0], c[1] + 0.0035, c[2] + 0.0262],
    to: [c[0], c[1] - 0.009, c[2] + 0.0265],
    out: [0, 0.2, 1],
    w: 0.0034,
    paint: 0xe6cfa8,
    tip: 0xb89a78,
    belly: 0.004,
  });
}

function owl(): FlierArt {
  const gold = 0xd19a52;
  const deep = 0xa9773c;
  const white = 0xf8f3e8;
  const h = new Hide(0.1, 0.1);
  torso(
    h,
    [
      [-0.05, 0.002, 0.02, 0.015],
      [-0.02, 0, 0.032, 0.027],
      [0.02, 0, 0.034, 0.03],
      [0.048, 0.003, 0.026, 0.025],
    ],
    8,
    gold,
    [{ at: (p) => 0.002 - p[1], paint: white }],
  );
  owlHead(h, [0, 0.004, 0.064]);
  for (const s of [-1, 1])
    h.bar(
      [
        [s * 0.011, -0.018, -0.03],
        [s * 0.011, -0.022, -0.075],
      ],
      [0.0042, 0.003],
      4,
      white,
    );
  fan(h, 0.002, -0.046, -0.092, 0.016, 0.042, 4, gold, white, { round: 0.14 });
  const wing: WingShape = {
    lead: 0.046,
    trail: -0.05,
    wrist: [0.105, 0.06],
    tail: -0.056,
    tip: [0.255, -0.016],
    fingers: 4,
    rise: [0.01, 0.014],
    coverts: gold,
    flight: tone(gold, white, 0.35),
    ends: deep,
    under: white,
    underTip: white,
  };
  // On a gable: a tall drop of a bird, the wings folded, the legs together, its head its own.
  const p = new Hide(0.17);
  const spots = blots(6, 200);
  p.skin({
    rings: [
      { p: [0, 0.012, -0.012], rx: 0, ry: 0 },
      { p: [0, 0.022, -0.01], rx: 0.02, ry: 0.02 },
      { p: [0, 0.048, -0.004], rx: 0.031, ry: 0.03 },
      { p: [0, 0.08, 0], rx: 0.0345, ry: 0.032 },
      { p: [0, 0.104, 0.002], rx: 0.028, ry: 0.026 },
      { p: [0, 0.122, 0.003], rx: 0, ry: 0 },
    ],
    seg: 9,
    up: [0, 0, 1],
    paint: gold,
    marks: [
      { at: (q, n) => Math.min(n[2] - 0.12 + 0.05 * spots(q), 0.0275 - Math.abs(q[0])) * 30, paint: white },
    ],
  });
  for (const s of [-1, 1]) {
    p.lock({
      from: [s * 0.03, 0.1, 0.004],
      to: [s * 0.012, 0.012, -0.036],
      out: [s, 0, -0.25],
      w: 0.021,
      paint: gold,
      tip: deep,
      belly: 0.0015,
      both: true,
      root: 0.7,
    });
    for (const [y, z] of [
      [0.086, 0.004],
      [0.066, -0.004],
      [0.046, -0.012],
    ] as const)
      p.dab([s * 0.0365, y, z], [s, 0, -0.2], 0.0028, 4, deep);
    p.dab([s * 0.009, 0.074, 0.0325], [s * 0.2, 0, 1], 0.0018, 4, deep);
    p.dab([s * 0.016, 0.06, 0.029], [s * 0.4, 0, 1], 0.0018, 4, deep);
    p.bar(
      [
        [s * 0.009, 0.026, 0.004],
        [s * 0.009, 0.002, 0.006],
      ],
      [0.0062, 0.0042],
      4,
      white,
    );
    p.ball([s * 0.009, 0.0025, 0.0095], [0.0052, 0.0025, 0.0072], 5, 3, 0xb7a48a);
  }
  p.lock({
    from: [0, 0.03, -0.022],
    to: [0, -0.022, -0.034],
    out: [0, 0, -1],
    w: 0.016,
    paint: gold,
    tip: deep,
    belly: 0.002,
    both: true,
  });
  const head = new Hide(0.17);
  owlHead(head, [0, 0.138, 0.008]);
  return {
    body: h.build(),
    wing: wingOf(0.1, wing),
    shoulder: [0.02, 0.012, 0.004],
    perch: p.build(),
    head: head.build(),
    neck: [0, 0.116, 0.002],
  };
}

function robin(): FlierArt {
  const olive = 0x8a7350;
  const red = 0xdc6330;
  const gray = 0xa9b0b2;
  const white = 0xf3ebdc;
  const breast = (y0: number, z0: number): Mark[] => [
    { at: (p) => -p[1] + y0 + Math.max(0, p[2] - z0) * 0.7, paint: white },
    {
      at: (p) =>
        Math.min(
          p[2] - z0 + 0.0125,
          0.0165 - Math.abs(p[0]) + Math.max(0, p[2] - z0 - 0.016) * 0.9,
          p[1] - y0 + 0.004 + Math.max(0, p[2] - z0 - 0.004) * 0.5,
        ) * 20,
      paint: gray,
    },
    {
      at: (p) =>
        Math.min(
          p[2] - z0 + 0.0045,
          0.0142 - Math.abs(p[0]) + Math.max(0, p[2] - z0 - 0.016) * 0.9,
          p[1] - y0 + 0.002 + Math.max(0, p[2] - z0 - 0.004) * 0.5,
        ) * 20,
      paint: red,
    },
  ];
  const h = new Hide(0.05, 0.05);
  torso(
    h,
    [
      [-0.026, 0.002, 0.009, 0.008],
      [-0.01, 0, 0.0165, 0.0155],
      [0.008, 0, 0.0185, 0.0178],
      [0.026, 0.004, 0.0145, 0.014],
      [0.036, 0.004, 0.009, 0.0085],
    ],
    7,
    olive,
    breast(-0.007, 0.012),
  );
  fan(h, 0.003, -0.026, -0.062, 0.005, 0.012, 2, olive, olive, {});
  const wing: WingShape = {
    lead: 0.018,
    trail: -0.016,
    wrist: [0.032, 0.024],
    tail: -0.018,
    tip: [0.075, -0.012],
    fingers: 0,
    coverts: olive,
    flight: 0x6b5a40,
    under: white,
  };
  // Round as a ball on two wires, its tail up.
  const p = new Hide(0.07);
  p.skin({
    rings: [
      { p: [0, 0.029, -0.0245], rx: 0, ry: 0 },
      { p: [0, 0.03, -0.018], rx: 0.0115, ry: 0.011 },
      { p: [0, 0.0315, -0.005], rx: 0.0205, ry: 0.0195 },
      { p: [0, 0.036, 0.0085], rx: 0.0205, ry: 0.0205 },
      { p: [0, 0.047, 0.016], rx: 0.0168, ry: 0.0162 },
      { p: [0, 0.0555, 0.0235], rx: 0.0115, ry: 0.0108 },
      { p: [0, 0.0565, 0.032], rx: 0, ry: 0 },
    ],
    seg: 9,
    paint: olive,
    marks: breast(0.0255, 0.0085),
  });
  p.bar(
    [
      [0, 0.0565, 0.0305],
      [0, 0.0555, 0.041],
    ],
    [0.0024, 0.0003],
    4,
    0x3a3028,
  );
  for (const s of [-1, 1]) {
    bead(p, [s * 0.0112, 0.0585, 0.0225], [s, 0.35, 0.5], 0.0031);
    p.lock({
      from: [s * 0.0185, 0.043, 0.004],
      to: [s * 0.009, 0.0325, -0.034],
      out: [s, 0.25, -0.1],
      w: 0.0092,
      paint: olive,
      tip: 0x6b5a40,
      belly: 0.0012,
      both: true,
      root: 0.8,
    });
    p.bar(
      [
        [s * 0.006, 0.016, 0],
        [s * 0.0065, 0.0005, 0.003],
      ],
      [0.0012, 0.0011],
      3,
      0x6a4a34,
    );
    p.bar(
      [
        [s * 0.0065, 0.0009, -0.003],
        [s * 0.0065, 0.0009, 0.0085],
      ],
      [0.001, 0.0009],
      3,
      0x6a4a34,
    );
  }
  p.lock({
    from: [0, 0.033, -0.018],
    to: [0, 0.046, -0.054],
    out: [0, 1, 0.4],
    w: 0.006,
    paint: olive,
    tip: 0x6b5a40,
    belly: 0.001,
    both: true,
  });
  return { body: h.build(), wing: wingOf(0.05, wing), shoulder: [0.01, 0.006, 0.006], perch: p.build() };
}

export type FlierKind = 'goose' | 'kestrel' | 'owl' | 'robin' | 'rook' | 'swallow';
const FLIERS: Record<FlierKind, () => FlierArt> = { goose, kestrel, owl, robin, rook, swallow };
const fliers = new Map<FlierKind, FlierArt>();

/** One of the birds the layer flies, built once; the layer clones what it instances. */
export function flierArt(kind: FlierKind): FlierArt {
  let a = fliers.get(kind);
  if (!a) {
    a = FLIERS[kind]();
    fliers.set(kind, a);
  }
  return a;
}

export interface StorkArt {
  /** The body, carried level. */
  body: BufferGeometry;
  /** Both legs, hanging from `hip` (they trail behind in flight). */
  legs: BufferGeometry;
  /** Neck, head and bill, swinging about `neck`. */
  head: BufferGeometry;
  /** The same stretched out ahead, as it flies. */
  ahead: BufferGeometry;
  /** The right wing, hinged at x 0 (mirrored for the left). */
  wing: BufferGeometry;
  neck: V3;
  shoulder: V3;
  hip: V3;
}

const STORK_RED = 0xd9502f;
const STORK_BLACK = 0x2b2a30;
const STORK_WHITE = 0xf8f4ea;

/** The white stork: its black flight feathers folded over its back like a coat's tails, a ruff of long throat feathers. */
export function storkOf(near: boolean): StorkArt {
  const legs = new Hide(0.5);
  for (const s of [-1, 1]) {
    const x = s * 0.022;
    legs.bar(
      [
        [x, 0.27, 0.006],
        [x, 0.215, 0.006],
        [x, 0.135, -0.004],
        [x, 0.004, 0.004],
      ],
      [0.0135, 0.0078, 0.0076, 0.0058],
      near ? 5 : 3,
      STORK_RED,
    );
    for (const a of near ? [-0.6, 0, 0.6, Math.PI] : [0])
      legs.bar(
        [
          [x, 0.005, 0.004],
          [x + Math.sin(a) * 0.04, 0.003, 0.004 + Math.cos(a) * (a > 3 ? 0.018 : 0.042)],
        ],
        [0.0044, 0.0022],
        3,
        STORK_RED,
      );
  }
  const body = new Hide(0.5);
  const edge = blots(12, 34);
  torso(
    body,
    [
      [-0.155, 0.284, 0.02, 0.016],
      [-0.105, 0.29, 0.043, 0.038],
      [-0.03, 0.306, 0.06, 0.064],
      [0.035, 0.324, 0.052, 0.058],
      [0.078, 0.338, 0.033, 0.038],
    ],
    near ? 9 : 6,
    STORK_WHITE,
    [{ at: (p) => -0.052 - p[2] + 0.02 * edge(p) + (p[1] - 0.3) * 0.7, paint: STORK_BLACK }],
  );
  if (near)
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        body.lock({
          from: [s * (0.05 - i * 0.006), 0.322 - i * 0.012, -0.03 - i * 0.024],
          to: [s * (0.018 - i * 0.004), 0.288 - i * 0.012, -0.195 - i * 0.008],
          out: [s, 0.5 - i * 0.3, 0],
          w: 0.016,
          paint: STORK_BLACK,
          belly: 0.012,
        });
  const head = new Hide(0.5);
  head.skin({
    rings: [
      { p: [0, 0.31, 0.05], rx: 0, ry: 0 },
      { p: [0, 0.332, 0.07], rx: 0.03, ry: 0.032 },
      { p: [0, 0.39, 0.096], rx: 0.0205, ry: 0.0215 },
      { p: [0, 0.45, 0.094], rx: 0.0165, ry: 0.0165 },
      { p: [0, 0.492, 0.096], rx: 0.0185, ry: 0.019 },
      { p: [0, 0.515, 0.112], rx: 0.0225, ry: 0.021 },
      { p: [0, 0.514, 0.134], rx: 0.0135, ry: 0.0125 },
      { p: [0, 0.512, 0.144], rx: 0, ry: 0 },
    ],
    seg: near ? 8 : 5,
    paint: STORK_WHITE,
  });
  head.bar(
    [
      [0, 0.513, 0.132],
      [0, 0.504, 0.19],
      [0, 0.492, 0.258],
    ],
    [0.0112, 0.0072, 0.0008],
    near ? 6 : 4,
    STORK_RED,
  );
  if (near) {
    for (const s of [-1, 1]) {
      head.dab([s * 0.0198, 0.519, 0.124], [s, 0.1, 0.45], 0.0082, 6, STORK_BLACK);
      bead(head, [s * 0.0204, 0.5195, 0.1245], [s, 0.15, 0.45], 0.0036);
      head.lock({
        from: [s * 0.012, 0.372, 0.108],
        to: [s * 0.008, 0.32, 0.127],
        out: [s * 0.4, 0, 1],
        w: 0.0085,
        paint: STORK_WHITE,
        tip: 0xe2dccd,
      });
    }
    head.lock({
      from: [0, 0.385, 0.112],
      to: [0, 0.318, 0.136],
      out: [0, 0, 1],
      w: 0.01,
      paint: STORK_WHITE,
      tip: 0xe2dccd,
    });
  }
  // In the air the neck is held out straight, drooping a little, the bill along the line of it.
  const ahead = new Hide(0.5);
  ahead.skin({
    rings: [
      { p: [0, 0.335, 0.04], rx: 0, ry: 0 },
      { p: [0, 0.336, 0.075], rx: 0.03, ry: 0.032 },
      { p: [0, 0.332, 0.14], rx: 0.0195, ry: 0.0205 },
      { p: [0, 0.324, 0.2], rx: 0.0165, ry: 0.0165 },
      { p: [0, 0.321, 0.236], rx: 0.0225, ry: 0.021 },
      { p: [0, 0.318, 0.258], rx: 0.0135, ry: 0.0125 },
      { p: [0, 0.317, 0.268], rx: 0, ry: 0 },
    ],
    seg: near ? 8 : 5,
    paint: STORK_WHITE,
  });
  ahead.bar(
    [
      [0, 0.318, 0.256],
      [0, 0.313, 0.314],
      [0, 0.306, 0.382],
    ],
    [0.0112, 0.0072, 0.0008],
    near ? 6 : 4,
    STORK_RED,
  );
  if (near)
    for (const s of [-1, 1]) {
      ahead.dab([s * 0.0198, 0.325, 0.247], [s, 0.1, 0.3], 0.0082, 6, STORK_BLACK);
      bead(ahead, [s * 0.0206, 0.3255, 0.2475], [s, 0.15, 0.3], 0.0036);
    }
  const wing = wingOf(0.5, {
    lead: 0.07,
    trail: -0.07,
    wrist: [0.2, 0.088],
    tail: -0.078,
    tip: [0.43, -0.012],
    fingers: near ? 6 : 4,
    rise: [0.012, 0.022],
    coverts: STORK_WHITE,
    flight: STORK_BLACK,
    under: STORK_WHITE,
    underTip: STORK_BLACK,
  });
  return {
    body: body.build(),
    legs: legs.build(),
    head: head.build(),
    ahead: ahead.build(),
    wing,
    neck: [0, 0.335, 0.075],
    shoulder: [0.05, 0.34, 0.01],
    hip: [0, 0.26, 0],
  };
}

/** The waterfowl, by who they are: the critters layer draws them all in one batch and shows each its own. */
export const WATERFOWL = ['drake', 'duck', 'duckling', 'swan', 'cygnet'] as const;
export type Waterfowl = (typeof WATERFOWL)[number];

/**
 * One of the waterfowl on the water (y 0 the waterline, a little of it below), facing +z. The head and neck are
 * apart: what `tilt` marks (1) turns about `neck` when the bird dabbles.
 */
export function waterfowlArt(kind: Waterfowl): { body: BufferGeometry; head: BufferGeometry; neck: V3 } {
  const young = kind === 'duckling' || kind === 'cygnet';
  if (kind === 'swan' || kind === 'cygnet') {
    const white = young ? 0xb7ada0 : 0xfaf7ee;
    const shade = young ? 0x9b9186 : 0xe4dfd2;
    const h = new Hide(0.14, 0.02);
    h.skin({
      rings: [
        { p: [0, 0.052, -0.128], rx: 0, ry: 0 },
        { p: [0, 0.043, -0.108], rx: 0.018, ry: 0.014 },
        { p: [0, 0.03, -0.066], rx: 0.047, ry: 0.036 },
        { p: [0, 0.027, -0.01], rx: 0.058, ry: 0.042 },
        { p: [0, 0.028, 0.044], rx: 0.045, ry: 0.038 },
        { p: [0, 0.032, 0.08], rx: 0.024, ry: 0.026 },
        { p: [0, 0.034, 0.1], rx: 0, ry: 0 },
      ],
      seg: 9,
      paint: white,
    });
    // The wings, folded and lifted: three rows of feathers a side.
    for (const s of [-1, 1])
      for (let i = 0; i < (young ? 1 : 3); i++)
        h.lock({
          from: [s * (0.044 - i * 0.004), 0.054 - i * 0.008, 0.03 - i * 0.022],
          to: [s * (0.02 + i * 0.006), 0.084 - i * 0.012, -0.112 + i * 0.008],
          out: [s, 0.7, 0],
          w: 0.026 - i * 0.004,
          paint: white,
          tip: i % 2 ? shade : white,
          belly: 0.003,
          both: true,
          root: 0.75,
          round: 0.6,
        });
    const n = new Hide(0.2, 0.02);
    const neckRings: [number, number, number][] = young
      ? [
          [0.036, 0.064, 0.017],
          [0.066, 0.079, 0.0135],
          [0.094, 0.082, 0.012],
          [0.108, 0.09, 0.0145],
          [0.108, 0.108, 0.0115],
        ]
      : [
          [0.038, 0.062, 0.019],
          [0.076, 0.094, 0.0135],
          [0.12, 0.096, 0.0115],
          [0.158, 0.08, 0.0112],
          [0.18, 0.09, 0.0128],
          [0.176, 0.112, 0.0132],
          [0.166, 0.128, 0.0092],
        ];
    n.skin({
      rings: [
        { p: [0, neckRings[0]![0] - 0.01, neckRings[0]![1] - 0.018], rx: 0, ry: 0 },
        ...neckRings.map(([y, z, r]) => ({ p: [0, y, z] as V3, rx: r, ry: r })),
        {
          p: [0, neckRings[neckRings.length - 1]![0] - 0.002, neckRings[neckRings.length - 1]![1] + 0.01],
          rx: 0,
          ry: 0,
        },
      ],
      seg: 7,
      paint: white,
    });
    const [by, bz] = young ? [0.106, 0.116] : [0.164, 0.134];
    n.bar(
      [
        [0, by, bz],
        [0, by - 0.006, bz + 0.016],
        [0, by - 0.0135, bz + 0.03],
      ],
      [0.0088, 0.0072, 0.0034],
      6,
      young ? 0x57524e : 0xe28337,
    );
    if (!young) n.ball([0, by + 0.0085, bz + 0.001], [0.0052, 0.005, 0.0062], 5, 3, 0x24201e);
    for (const s of [-1, 1]) {
      if (!young)
        n.stroke(
          [s * 0.0088, by + 0.004, bz - 0.001],
          [s * 0.0108, by + 0.0065, bz - 0.016],
          [s, 0.2, 0.2],
          0.0044,
          0,
          0x24201e,
        );
      bead(n, [s * 0.0112, by + 0.0068, bz - 0.0165], [s, 0.25, 0.4], 0.0026);
    }
    return { body: h.build(), head: n.build(), neck: [0, 0.036, 0.062] };
  }
  const drake = kind === 'drake';
  const [back, side, breast] = drake
    ? [0x8f8a80, 0xcdc8bc, 0x6b3c2a]
    : young
      ? [0x7a6234, 0xe9c95e, 0xe9c95e]
      : [0x8a6c48, 0xb08e62, 0xa17c50];
  const h = new Hide(0.07, 0.01);
  const edge = blots(5, 90);
  h.skin({
    rings: [
      { p: [0, 0.034, -0.082], rx: 0, ry: 0 },
      { p: [0, 0.029, -0.068], rx: 0.013, ry: 0.0095 },
      { p: [0, 0.0185, -0.036], rx: 0.031, ry: 0.022 },
      { p: [0, 0.0165, 0.002], rx: 0.036, ry: 0.0255 },
      { p: [0, 0.019, 0.034], rx: 0.0275, ry: 0.0235 },
      { p: [0, 0.023, 0.054], rx: 0.0135, ry: 0.014 },
      { p: [0, 0.024, 0.062], rx: 0, ry: 0 },
    ],
    seg: 9,
    paint: back,
    marks: [
      { at: (p) => 0.027 - p[1] + 0.003 * edge(p), paint: side },
      { at: (p) => p[2] - 0.0265 + 0.002 * edge(p), paint: breast },
      ...(drake ? [{ at: (p: V3) => -0.056 - p[2], paint: 0x26262a }] : []),
    ],
  });
  if (!young) {
    for (const s of [-1, 1]) {
      h.lock({
        from: [s * 0.027, 0.036, 0.022],
        to: [s * 0.012, 0.038, -0.064],
        out: [s, 0.7, 0],
        w: 0.0135,
        paint: back,
        tip: tone(back, 0x3a2f26, 0.45),
        belly: 0.0012,
        both: true,
        root: 0.7,
        round: 0.6,
      });
      // The flash on the wing: blue between two white lines.
      h.stroke([s * 0.0325, 0.0335, -0.012], [s * 0.026, 0.035, -0.036], [s, 0.5, 0], 0.0072, 0, 0xf3efe4);
      h.stroke([s * 0.033, 0.0342, -0.014], [s * 0.0268, 0.0357, -0.034], [s, 0.5, 0], 0.0044, 0, 0x3c5fa8);
    }
    if (drake)
      h.lock({
        from: [0, 0.034, -0.066],
        to: [0, 0.05, -0.068],
        out: [0, 0.3, -1],
        w: 0.0055,
        paint: 0x26262a,
        belly: 0.008,
        both: true,
      });
    else
      for (const [x, y, z] of [
        [0.02, 0.031, 0.01],
        [0.012, 0.037, -0.016],
        [0.026, 0.025, 0.02],
      ] as const)
        for (const s of [-1, 1]) h.dab([s * x, y + 0.002, z], [s * 0.6, 1, 0], 0.0032, 4, 0x5f472e);
  }
  const green = 0x2f6b4a;
  const cap = drake ? green : young ? 0x7a6234 : 0x9a7850;
  const n = new Hide(0.1, 0.01);
  n.skin({
    rings: [
      { p: [0, 0.022, 0.03], rx: 0, ry: 0 },
      { p: [0, 0.03, 0.04], rx: 0.0125, ry: 0.0135 },
      { p: [0, 0.046, 0.05], rx: 0.0098, ry: 0.0105 },
      { p: [0, 0.0495, 0.0508], rx: 0.0098, ry: 0.0105 },
      { p: [0, 0.062, 0.053], rx: 0.0138, ry: 0.0145 },
      { p: [0, 0.07, 0.063], rx: 0.0148, ry: 0.0138 },
      { p: [0, 0.066, 0.0765], rx: 0.0088, ry: 0.0078 },
      { p: [0, 0.064, 0.081], rx: 0, ry: 0 },
    ],
    seg: 7,
    paint: drake ? green : breast,
    band: (i) => (i <= 1 ? breast : i === 2 && drake ? 0xf3efe4 : undefined),
    marks: drake
      ? undefined
      : [{ at: (p) => p[1] - 0.0705 - (p[2] - 0.063) * 0.2 + (young ? 0.004 : 0), paint: cap }],
  });
  n.bar(
    [
      [0, 0.0645, 0.077],
      [0, 0.0605, 0.089],
      [0, 0.0595, 0.1],
    ],
    [0.0062, 0.0056, 0.0028],
    5,
    drake ? 0xe0b93c : young ? 0x6a5a48 : 0xd08a3c,
  );
  for (const s of [-1, 1]) {
    bead(n, [s * 0.0128, 0.0725, 0.068], [s, 0.25, 0.4], 0.0024);
    if (!drake)
      n.stroke([s * 0.0085, 0.0685, 0.077], [s * 0.0142, 0.0715, 0.055], [s, 0.1, 0.1], 0.0032, 0, 0x4a3726);
  }
  return { body: h.build(), head: n.build(), neck: [0, 0.03, 0.038] };
}

/** How high the handle of the spade below stands: a robin's seat. */
export const SPADE_TOP = 0.268;

let spadeGeo: BufferGeometry | null = null;

/** A spade left standing in a bed, a crust of earth on its blade, its foot at the origin: the robin's place in winter. */
export function spadeArt(): BufferGeometry {
  if (spadeGeo) return spadeGeo;
  const h = new Hide(0.3);
  const ash = 0xb98d5c;
  h.bar(
    [
      [0, 0.07, 0],
      [0.004, 0.17, 0.003],
      [0.002, 0.25, 0],
    ],
    [0.0062, 0.0052, 0.0058],
    5,
    ash,
  );
  h.bar(
    [
      [-0.032, 0.262, 0],
      [0.036, 0.262, 0],
    ],
    [0.0058, 0.0058],
    5,
    0x9a7144,
  );
  for (const s of [-1, 1])
    h.bar(
      [
        [0.002, 0.236, 0],
        [s * 0.024 + 0.002, 0.26, 0],
      ],
      [0.0045, 0.004],
      4,
      ash,
    );
  const steel = 0x8d9298;
  for (const s of [1, -1]) {
    h.tri([-0.032, 0.088, 0], [0.032, 0.088, 0], [0.03, -0.01, 0.004], steel, [0, 0, s]);
    h.tri([-0.032, 0.088, 0], [0.03, -0.01, 0.004], [-0.03, -0.01, 0.004], steel, [0, 0, s]);
  }
  h.bar(
    [
      [-0.032, 0.089, 0],
      [0.032, 0.089, 0],
    ],
    [0.0036, 0.0036],
    4,
    0x6f757c,
  );
  // The clod it stands in, a little earth thrown up either side.
  const earth = 0x6b4e36;
  h.ball([0.002, 0, 0.004], [0.052, 0.019, 0.036], 7, 4, earth);
  h.ball([0.05, 0, -0.022], [0.026, 0.013, 0.022], 6, 3, tone(earth, 0x2c1f16, 0.2));
  spadeGeo = h.build(true);
  return spadeGeo;
}
