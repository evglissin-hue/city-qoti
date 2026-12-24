// The village cart (content `cart`, art.kit 'cart'): a two-wheeled farm cart with plank sides,
// a driver's board and shafts for a pony, built as parts the renderer animates: the body (shafts,
// bed and the carter's bench), a wheel that turns about its axle, and the load on the bed, one
// geometry per good. Faces +z with the axle at the origin on the ground; the pony walks between the
// shafts at PONY_OFFSET. The `cart` kit assembles everything standing still.
import { Float32BufferAttribute, Uint8BufferAttribute, type BufferGeometry } from 'three';
import { mixHex, plantingOf, seeded, setPlanting, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { standingAnimal } from './animals';
import { loadOf } from './cargo';
import { bar, block, cut, hang, lathe, rod, tone, unit } from './handwork';
import { flameBox } from './lamplight';
import { smallLantern } from './lanterns';
import type { Kit } from './types';
import { CART_PAINTS, ELM, wheel } from './wheels';

/** Where the pony's origin sits relative to the cart's axle (it walks ahead, between the shafts). */
export const PONY_OFFSET: [number, number, number] = [0, 0, 0.72];
/** The wheels: axle height (= radius) and their x either side. */
export const WHEEL_RADIUS = 0.17;
export const WHEEL_X = 0.27;
/** Where the carter sits on the front board, and the bed top the load stands on. */
export const CARTER_SEAT: [number, number, number] = [0, 0.3, 0.2];
export const BED_Y = 0.24;

/** Half the bed's width inside its sides, and where it begins and ends. */
const HALF = 0.206;
const TAIL = -0.36;
const FRONT = 0.3;

const IRON = 0x6f7078;
const endGrain = (hex: number): number => mixHex(hex, 0xf2d3a0, 0.45);

/**
 * The cart's body in one of its paints (variant), without wheels or load: ash shafts sprung in to the pony's
 * shoulders, a floor of five boards with a sag in it, sides leaning out over the wheels under a rail that rises
 * to the front, a lined front board with a roundel on it, a tail board on chains, a bucket swinging under
 * the axle and a lantern at the corner.
 */
export function cartBodyGeometry(variant = 0): BufferGeometry {
  const rnd = seeded(variant * 17 + 5);
  const s = new ShapeBuilder();
  const wood = vary(palette.wood, rnd, 0.5);
  const oak = vary(palette.timber, rnd, 0.5);
  const [paint, line] = CART_PAINTS[variant % CART_PAINTS.length]!;
  s.surface(SURFACE.woodGrain);
  // The shafts and the sills are one pair of poles, from under the tail to past the pony's shoulders.
  for (const k of [-1, 1]) {
    const x = k * 0.14;
    rod(
      s,
      [
        [x, 0.186, TAIL + 0.03],
        [x, 0.188, 0.2],
        [x * 1.04, 0.212, 0.42],
        [x * 1.06, 0.262, 0.68],
        [x * 0.98, 0.297, 0.9],
        [x * 0.86, 0.308, 1.03],
      ],
      0.0195,
      tone(oak, 0.1),
      { sides: 6, taper: 0.66, tip: tone(oak, 0.24), caps: true },
    );
    s.surface(SURFACE.wroughtIron);
    rod(
      s,
      [
        [x * 0.875, 0.307, 1.012],
        [x * 0.855, 0.3085, 1.036],
      ],
      0.0145,
      IRON,
      { sides: 6, caps: true },
    );
    rod(
      s,
      [
        [x * 1.05, 0.262, 0.655],
        [x * 1.05, 0.262, 0.675],
      ],
      0.0195,
      IRON,
      { sides: 6 },
    );
    // The staple her traces hook to.
    rod(
      s,
      [
        [x * 1.13, 0.226, 0.46],
        [x * 1.25, 0.238, 0.468],
        [x * 1.13, 0.248, 0.476],
      ],
      0.0038,
      IRON,
      { sides: 3 },
    );
    s.surface(SURFACE.woodGrain);
  }
  for (const z of [TAIL + 0.05, -0.09, 0.26])
    bar(s, [-0.2, 0.207, z], [0.2, 0.207, z], oak, { w: 0.03, h: 0.022, soft: 0, end: endGrain(oak) });
  // The axle, strapped up to them.
  bar(s, [-WHEEL_X + 0.024, WHEEL_RADIUS, 0], [WHEEL_X - 0.024, WHEEL_RADIUS, 0], tone(oak, -0.1), {
    w: 0.044,
    h: 0.042,
    soft: 0.3,
    edges: 'all',
    end: IRON,
  });
  s.surface(SURFACE.wroughtIron);
  for (const x of [-0.14, 0.14])
    rod(
      s,
      [
        [x, 0.142, -0.029],
        [x, 0.142, 0.029],
        [x, 0.206, 0.029],
      ],
      0.0056,
      IRON,
      { sides: 4 },
    );
  // The floor: five boards that give a little in the middle.
  s.surface(SURFACE.woodGrain);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.084;
    const own = vary(tone(palette.darkWood, 0.12), rnd, 1.6);
    bar(s, [x, BED_Y - 0.011, TAIL], [x, BED_Y - 0.011, FRONT - 0.005], own, {
      w: 0.081,
      h: 0.022,
      wear: 0.24,
      soft: 0.2,
      bow: -0.004,
      end: endGrain(own),
    });
  }
  // The sides: two boards and a painted rail that rises toward the front, on stakes that lean out.
  for (const k of [-1, 1]) {
    const out = (y: number): number => k * (HALF + 0.008 + (y - BED_Y) * 0.12);
    const board = (y0: number, y1: number, h: number, hex: number, wide: number, bow = 0): void => {
      const up = unit([k * 0.12, 1, 0]);
      bar(s, [out(y0), y0, TAIL - 0.004], [out(y1), y1, FRONT + 0.004], hex, {
        w: wide,
        h,
        up,
        wear: 0.34,
        soft: 0.3,
        bow,
        end: endGrain(hex),
      });
    };
    s.surface(SURFACE.paintedWood);
    board(BED_Y + 0.032, BED_Y + 0.034, 0.056, paint, 0.013);
    board(BED_Y + 0.104, BED_Y + 0.13, 0.022, paint, 0.03, -0.006);
    // Lining, a hair in from the board's edges.
    const u = k * 0.0074;
    const [y0, y1] = [BED_Y + 0.012, BED_Y + 0.054];
    for (const y of [y0, y1])
      s.quad(
        [out(y) + u, y - 0.0016, TAIL + 0.018],
        [out(y) + u, y - 0.0016, FRONT - 0.018],
        [out(y) + u, y + 0.0016, FRONT - 0.018],
        [out(y) + u, y + 0.0016, TAIL + 0.018],
        line,
        [k, 0, 0],
      );
    s.surface(SURFACE.woodGrain);
    for (const z of [TAIL + 0.03, -0.17, 0.035, FRONT - 0.045]) {
      const lift = ((z - TAIL) / (FRONT - TAIL)) * 0.026;
      bar(
        s,
        [out(0.2) + k * 0.008, 0.196, z],
        [out(0.355 + lift) + k * 0.01, BED_Y + 0.128 + lift, z],
        tone(oak, 0.06),
        { w: 0.02, h: 0.018, up: [k, 0, 0], edges: 'all', soft: 0.4, wear: 0.3, end: endGrain(oak) },
      );
      s.surface(SURFACE.wroughtIron);
      const p: V3 = [out(BED_Y + 0.03) + k * 0.019, BED_Y + 0.034, z];
      s.quad(
        [p[0], p[1] - 0.004, p[2] - 0.004],
        [p[0], p[1] - 0.004, p[2] + 0.004],
        [p[0], p[1] + 0.004, p[2] + 0.004],
        [p[0], p[1] + 0.004, p[2] - 0.004],
        IRON,
        [k, 0, 0],
      );
      s.surface(SURFACE.woodGrain);
    }
  }
  // The front board, cut to a curve and lined, a roundel on it.
  const arch = (half: number, foot: number, h: number, rise: number): [number, number][] => [
    [-half, foot],
    [half, foot],
    [half, h],
    ...[0.66, 0.33, 0, -0.33, -0.66].map((t): [number, number] => [half * t, h + rise * (1 - t * t)]),
    [-half, h],
  ];
  s.surface(SURFACE.paintedWood);
  cut(
    s,
    arch(HALF + 0.014, 0, 0.142, 0.038),
    [0, BED_Y + 0.002, FRONT + 0.004],
    [1, 0, 0],
    unit([0, 1, 0.1]),
    0.016,
    paint,
    { edge: tone(paint, 0.42) },
  );
  const face = (x: number, y: number, o = 0.0092): V3 => [x, BED_Y + 0.002 + y, FRONT + 0.004 + y * 0.1 + o];
  const rim = arch(HALF - 0.004, 0.016, 0.126, 0.034);
  const inner = arch(HALF - 0.0085, 0.0205, 0.1225, 0.0325);
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length;
    s.quad(face(...rim[i]!), face(...rim[j]!), face(...inner[j]!), face(...inner[i]!), line, [0, 0, 1]);
  }
  for (let i = 0; i < 10; i++) {
    const p = (a: number, r: number, o: number): V3 => face(Math.cos(a) * r, 0.09 + Math.sin(a) * r, o);
    const [a, b] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2];
    s.tri(face(0, 0.09, 0.0094), p(a, 0.037, 0.0094), p(b, 0.037, 0.0094), line, [0, 0, 1]);
    // A flower, or a star, by the wright's fancy.
    if (i % 2 === 0)
      s.tri(
        face(0, 0.09, 0.0106),
        p(a - 0.32, 0.0165, 0.0106),
        p(a, 0.03, 0.0106),
        tone(paint, -0.1),
        [0, 0, 1],
      );
    if (i % 2 === 0)
      s.tri(
        face(0, 0.09, 0.0106),
        p(a, 0.03, 0.0106),
        p(a + 0.32, 0.0165, 0.0106),
        tone(paint, 0.12),
        [0, 0, 1],
      );
  }
  // The tail board on its pins, two chains to let it down by.
  s.surface(SURFACE.paintedWood);
  bar(s, [-HALF - 0.004, BED_Y + 0.05, TAIL - 0.012], [HALF + 0.004, BED_Y + 0.05, TAIL - 0.012], paint, {
    w: 0.014,
    h: 0.094,
    wear: 0.38,
    end: endGrain(wood),
  });
  s.surface(SURFACE.wroughtIron);
  for (const x of [-0.12, 0.12])
    s.box(x - 0.011, BED_Y - 0.012, TAIL - 0.0215, x + 0.011, BED_Y + 0.082, TAIL - 0.0185, IRON);
  for (const k of [-1, 1]) {
    const [a, b]: [V3, V3] = [
      [k * (HALF + 0.022), BED_Y + 0.108, TAIL + 0.05],
      [k * (HALF - 0.01), BED_Y + 0.088, TAIL - 0.024],
    ];
    const c = hang(a, b, 0.018, 5);
    for (let i = 0; i + 1 < c.length; i++)
      rod(s, [c[i]!, c[i + 1]!], i % 2 ? 0.0042 : 0.0032, i % 2 ? 0x8d8f96 : IRON, { sides: 3 });
  }
  // The board he drives from, a folded sack on it.
  s.surface(SURFACE.woodGrain);
  bar(s, [-HALF - 0.012, 0.29, 0.2], [HALF + 0.012, 0.29, 0.2], tone(wood, 0.1), {
    w: 0.1,
    h: 0.017,
    wear: 0.44,
    edges: 'all',
    end: endGrain(wood),
  });
  s.surface(SURFACE.cloth);
  block(s, [0.01, 0.3015, 0.2], [0.085, 0.0045, 0.044], 0xb9604f, rnd, {
    soft: 0.004,
    turn: 0.05,
    wear: 0.3,
  });
  // What swings underneath: the pony's bucket; the prop, up on its hook; a coil on the last stake.
  s.surface(SURFACE.woodGrain);
  lathe(
    s,
    [
      [0.03, 0.062, tone(wood, -0.2)],
      [0.037, 0.12, wood],
      [0.033, 0.12, tone(wood, 0.3)],
      [0.029, 0.075, tone(wood, -0.4)],
      [0, 0.075, tone(wood, -0.4)],
    ],
    8,
    { x: 0.05, z: -0.21 },
  );
  s.surface(SURFACE.wroughtIron);
  lathe(
    s,
    [
      [0.0335, 0.082, IRON],
      [0.0352, 0.09, tone(IRON, 0.2)],
    ],
    8,
    { x: 0.05, z: -0.21 },
  );
  rod(
    s,
    [
      [0.014, 0.116, -0.21],
      [0.05, 0.176, -0.21],
      [0.086, 0.116, -0.21],
    ],
    0.0032,
    IRON,
    { sides: 3 },
  );
  s.surface(SURFACE.woodGrain);
  rod(
    s,
    [
      [-0.03, 0.19, TAIL + 0.02],
      [-0.03, 0.055, TAIL - 0.075],
    ],
    0.0105,
    tone(oak, 0.1),
    { sides: 5, caps: true },
  );
  s.surface(SURFACE.plain);
  for (const r of [0.028, 0.036])
    rod(
      s,
      Array.from({ length: 9 }, (_, i): V3 => [
        -HALF - 0.05 - (r > 0.03 ? 0.004 : 0),
        BED_Y + 0.066 + Math.cos((i / 8) * Math.PI * 2) * r,
        TAIL + 0.03 + Math.sin((i / 8) * Math.PI * 2) * r * 0.8,
      ]),
      0.0052,
      r > 0.03 ? 0xcdb27c : 0xb79a66,
      { sides: 3 },
    );
  // The lantern at the front corner, lit at night.
  s.surface(SURFACE.wroughtIron);
  rod(
    s,
    [
      [0.212, BED_Y + 0.13, 0.31],
      [0.214, BED_Y + 0.226, 0.316],
      [0.209, BED_Y + 0.243, 0.332],
      [0.202, BED_Y + 0.236, 0.346],
    ],
    0.0046,
    IRON,
    { sides: 4 },
  );
  smallLantern(s, flameBox(0.18, BED_Y + 0.142, 0.324, 0.224, BED_Y + 0.198, 0.368), 0x4a4650, true, true);
  s.surface(SURFACE.plain);
  return s.build();
}

/** One wheel, centered on its axle at the origin, turning about x, the same on either end of the axle. */
export function cartWheelGeometry(): BufferGeometry {
  const s = new ShapeBuilder();
  wheel(s, [0, 0, 0], WHEEL_RADIUS, [1, 0, 0], mixHex(0xb8584a, palette.wood, 0.45), {
    both: true,
    dish: 0,
    wide: 0.036,
    spokes: 10,
    sides: 20,
    nave: ELM,
  });
  return s.build(false);
}

/** The load on the bed for a good (the bed top at BED_Y), or an empty geometry for none. */
export function cartLoadGeometry(good: string): BufferGeometry {
  const rnd = seeded(good.length * 977 + good.charCodeAt(0));
  const s = new ShapeBuilder();
  if (good) loadOf(s, good, { half: HALF, z0: TAIL, z1: FRONT - 0.13, y: BED_Y }, rnd);
  return s.build();
}

/** The cart, its pony and a load of logs, standing still (gallery and portraits). */
export const cart: Kit = {
  id: 'cart',
  kind: 'vehicle',
  build: (opts) => {
    const variant = Math.floor(opts?.seed ?? 0);
    const good = typeof opts?.params?.load === 'string' ? opts.params.load : 'logs';
    const parts: BufferGeometry[] = [cartBodyGeometry(variant), cartLoadGeometry(good)];
    for (const x of [-WHEEL_X, WHEEL_X]) parts.push(cartWheelGeometry().translate(x, WHEEL_RADIUS, 0));
    parts.push(standingAnimal('pony', variant).translate(PONY_OFFSET[0], PONY_OFFSET[1], PONY_OFFSET[2]));
    return mergeFlat(parts);
  },
};

/** Concatenates non-indexed kit geometries that share the kit attributes. */
export function mergeFlat(parts: BufferGeometry[]): BufferGeometry {
  const first = parts[0]!;
  const out = first.clone();
  for (const name of ['position', 'normal', 'color', 'glow'] as const) {
    const arrays = parts.map((p) => p.getAttribute(name)?.array as Float32Array | undefined);
    const size = first.getAttribute(name).itemSize;
    const total = parts.reduce((t, p) => t + p.getAttribute('position').count * size, 0);
    const data = new Float32Array(total);
    let o = 0;
    parts.forEach((p, i) => {
      const a = arrays[i];
      const n = p.getAttribute('position').count * size;
      if (a) data.set(a.subarray(0, n), o);
      o += n;
    });
    out.setAttribute(name, new Float32BufferAttribute(data, size));
  }
  // Surface ids (geometry.ts) stay bytes; a part without them is plain.
  const surface = new Uint8Array(parts.reduce((t, p) => t + p.getAttribute('position').count, 0));
  let o = 0;
  for (const p of parts) {
    const n = p.getAttribute('position').count;
    const a = p.getAttribute('surface')?.array as Uint8Array | undefined;
    if (a) surface.set(a.subarray(0, n), o);
    o += n;
  }
  out.setAttribute('surface', new Uint8BufferAttribute(surface, 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  // (A clone's own notes are the first part's: what grows in all of them grows in the whole.)
  out.userData = { ...first.userData };
  const grows = parts.map(plantingOf);
  return setPlanting(out, { woody: grows.flatMap((p) => p.woody), sown: grows.flatMap((p) => p.sown) });
}
