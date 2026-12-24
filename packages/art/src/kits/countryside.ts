// The land around the village: what is left of an old field system, which the countryside layer lays along
// its seeded patchwork. A laid hedge, a dry-stone wall and a field gate, each one tile long on local x;
// and the old apple trees of an orchard nobody prunes. Look only, never sim state. Centered on the
// origin, base at y = 0, sized next to a 0.3 tile resident. `opts.seed` picks a variant; `opts.lod` 'low' is
// the far one. The hedge and the apple are drawn by the crown material, as the woods are.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { fruit, GROWS, PLACE, TreeBuilder, WHOLE_YEAR, winterTwigs } from './trees';
import type { Kit } from './types';
import { leafy } from './woodland';

/** Field stone: a pale weathered grey, cooler than the village's dressed stone, lichen on the cope. */
const FIELD_STONE = 0xb7b6ab;
const LICHEN = 0xc4c39a;
const MOSS = 0x76864c;
const GATE_WOOD = 0xa08e74;

/** One lift of a wall on local x, from `y0` up to `y1` (each given at both ends), battered. */
function lift(
  s: ShapeBuilder,
  x0: number,
  x1: number,
  ya0: number,
  ya1: number,
  yb0: number,
  yb1: number,
  foot: number,
  top: number,
  hex: number,
  hexTop?: number,
): void {
  const a: V3 = [x0, ya0, foot];
  const b: V3 = [x1, ya1, foot];
  const c: V3 = [x1, yb1, top];
  const d: V3 = [x0, yb0, top];
  const e: V3 = [x0, ya0, -foot];
  const f: V3 = [x1, ya1, -foot];
  const g: V3 = [x1, yb1, -top];
  const h: V3 = [x0, yb0, -top];
  s.quad(a, b, c, d, hex, [0, 0.3, 1]);
  s.quad(f, e, h, g, hex, [0, 0.3, -1]);
  if (hexTop !== undefined) s.quad(d, c, g, h, hexTop, [0, 1, 0]);
  s.quad(e, a, d, h, hex, [-1, 0, 0]);
  s.quad(b, f, g, c, hex, [1, 0, 0]);
}

/**
 * A dry-stone field wall, one tile on local x: a battered body in two or three lifts of slightly
 * different stone, and a cope of upright stones, uneven as they always are. Far, one prism.
 */
export const fieldWall: Kit = {
  id: 'field-wall',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 31);
    const low = opts?.lod === 'low';
    const s = new ShapeBuilder();
    s.surface(SURFACE.plain);
    const stone = vary(FIELD_STONE, rnd, 0.8);
    const h = 0.17 + rnd() * 0.02;
    if (low) {
      // Far, pale stone with a light top: a wall reads as a thin light line, never a dark scratch.
      const pale = mixHex(stone, 0xd8d6c8, 0.15);
      lift(s, -0.5, 0.5, 0, 0, h + 0.03, h + 0.03, 0.07, 0.05, pale, mixHex(pale, 0xe6e3d2, 0.3));
      return s.build(false);
    }
    // The body in runs of stone, each a shade of its own and darker in its lower lift (damp, and
    // in the wall's own shade); the tops step a little.
    const runs = 6;
    let x = -0.5;
    let hPrev = h;
    for (let i = 0; i < runs; i++) {
      const x1 = i === runs - 1 ? 0.5 : x + 1 / runs + (rnd() - 0.5) * 0.05;
      const hNext = i === runs - 1 ? h : h + (rnd() - 0.5) * 0.02;
      const c = vary(mixHex(stone, rnd() < 0.25 ? MOSS : LICHEN, rnd() * 0.22), rnd, 2.2);
      const mid = 0.075 + rnd() * 0.03;
      const waist = 0.058 - (0.022 * mid) / h;
      lift(s, x, x1, 0, 0, mid, mid, 0.058, waist, mixHex(c, 0x55554c, 0.3));
      lift(s, x, x1, mid, mid, hPrev, hNext, waist, 0.036, c, mixHex(c, 0x6d6a60, 0.2));
      x = x1;
      hPrev = hNext;
    }
    // The cope: upright stones along the top, leaning a little, the odd one missing.
    const copes = 8;
    for (let i = 0; i < copes; i++) {
      if (rnd() < 0.08) continue;
      const cx = -0.5 + (i + 0.5) / copes + (rnd() - 0.5) * 0.02;
      const w = 0.036 + rnd() * 0.016;
      const ch = 0.035 + rnd() * 0.03;
      const lean = (rnd() - 0.5) * 0.03;
      const c = vary(mixHex(stone, LICHEN, 0.25 + rnd() * 0.4), rnd, 1.6);
      const y0 = h - 0.012;
      const t = 0.04;
      s.quad(
        [cx - w, y0, t],
        [cx + w, y0, t],
        [cx + w + lean, y0 + ch, t * 0.7],
        [cx - w + lean, y0 + ch, t * 0.7],
        c,
        [0, 0.2, 1],
      );
      s.quad(
        [cx + w, y0, -t],
        [cx - w, y0, -t],
        [cx - w + lean, y0 + ch, -t * 0.7],
        [cx + w + lean, y0 + ch, -t * 0.7],
        c,
        [0, 0.2, -1],
      );
      s.quad(
        [cx - w + lean, y0 + ch, t * 0.7],
        [cx + w + lean, y0 + ch, t * 0.7],
        [cx + w + lean, y0 + ch, -t * 0.7],
        [cx - w + lean, y0 + ch, -t * 0.7],
        mixHex(c, LICHEN, 0.3),
        [0, 1, 0],
      );
    }
    return s.build(false);
  },
};

/**
 * A five-bar field gate between two posts, one tile on local x: weathered grey wood, a diagonal brace. With
 * `params.open` (radians) the gate has swung on its hinge at the west post and stayed there. Far, the posts
 * and one pale band.
 */
export const fieldGate: Kit = {
  id: 'field-gate',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 37);
    const low = opts?.lod === 'low';
    const asked = opts?.params?.['open'];
    const swing = typeof asked === 'number' ? asked : 0;
    const s = new ShapeBuilder();
    s.surface(SURFACE.woodGrain);
    const wood = vary(GATE_WOOD, rnd, 0.6);
    const post = mixHex(wood, palette.timber, 0.45);
    for (const x of [-0.46, 0.46]) s.box(x - 0.028, 0, -0.028, x + 0.028, 0.25, 0.028, post, 'b');
    // Along the gate from its hinge, and off its face; an old one that hangs open has dropped at the latch.
    const [c, n] = [Math.cos(swing), Math.sin(swing)];
    const at = (u: number, y: number, w: number): V3 => [
      -0.43 + u * c - w * n,
      y - (swing ? 0.03 * u : 0),
      u * n + w * c,
    ];
    const face: V3 = [-n, 0, c];
    const back: V3 = [n, 0, -c];
    const rail = (u0: number, u1: number, y0: number, y1: number, w: number, hex: number): void => {
      s.quad(at(u0, y0, w), at(u1, y0, w), at(u1, y1, w), at(u0, y1, w), hex, face);
      s.quad(at(u1, y0, -w), at(u0, y0, -w), at(u0, y1, -w), at(u1, y1, -w), hex, back);
      s.quad(
        at(u0, y1, w),
        at(u1, y1, w),
        at(u1, y1, -w),
        at(u0, y1, -w),
        mixHex(hex, 0xffffff, 0.14),
        [0, 1, 0],
      );
    };
    if (low) {
      rail(0, 0.86, 0.05, 0.2, 0.008, mixHex(wood, 0x6f7a4e, 0.35));
      return s.build(false);
    }
    for (let i = 0; i < 5; i++) {
      const y = 0.045 + i * 0.038;
      rail(0, 0.86, y, y + 0.018, 0.008, vary(wood, rnd, 0.8));
    }
    // The stiles at each end of the gate and the brace across it.
    for (const u of [0.01, 0.83]) rail(u, u + 0.022, 0.035, 0.225, 0.011, wood);
    for (const [w, dir] of [
      [0.012, face],
      [-0.012, back],
    ] as const)
      s.quad(at(0.03, 0.05, w), at(0.06, 0.05, w), at(0.83, 0.21, w), at(0.8, 0.21, w), wood, dir);
    return s.build(false);
  },
};

const THORN = 0x84705f;
const STAKE = 0xa58d6c;
const HEDGE_LEAF = 0x6c9848;
const IVY = 0x44703e;
/** Old man's beard: the wild clematis gone to seed. */
const BEARD = 0xf0ebdc;
const APPLE_LEAF = 0x86a756;
const APPLE_BARK = 0x8b7b6c;

/**
 * A hedge that was laid once: thorn stems cut half through and bent over along the line, all one way, held
 * by a stake every couple of feet and a woven rail, and what has grown up out of them since. The leaves
 * hide it all summer; winter shows how it was done. Some variants keep a body of ivy, some wear old man's
 * beard; haws and blossom in their days.
 */
export const laidHedge: Kit = {
  id: 'laid-hedge',
  kind: 'nature',
  build: (opts) => {
    const seed = opts?.seed ?? 41;
    const rnd = seeded(seed * 5 + 1);
    const far = opts?.lod === 'low';
    const t = new TreeBuilder();
    t.bake = false;
    t.s.surface(SURFACE.timber);
    if (far)
      t.ribbon(
        [
          [-0.5, 0.13, 0],
          [0.5, 0.13, 0],
        ],
        [0.05, 0.05],
        THORN,
        { grows: GROWS.twig },
      );
    else {
      for (let i = 0; i < 6; i++) {
        const x = -0.52 + (i + rnd() * 0.4) / 6;
        const z = (rnd() - 0.5) * 0.08;
        t.ribbon(
          [
            [x, 0, z],
            [x + 0.13, 0.12, -z],
            [x + 0.36, 0.22 + rnd() * 0.06, z],
          ],
          [0.016, 0.013, 0.006],
          vary(THORN, rnd, 0.9),
        );
      }
      for (let i = 0; i < 2; i++) {
        const x = -0.27 + i * 0.5 + (rnd() - 0.5) * 0.06;
        t.ribbon(
          [
            [x, 0, 0],
            [x + 0.01, 0.31 + rnd() * 0.04, 0],
          ],
          [0.013, 0.011],
          vary(STAKE, rnd, 0.8),
        );
      }
      t.ribbon(
        [
          [-0.5, 0.27, 0.015],
          [0, 0.285, -0.015],
          [0.5, 0.27, 0.015],
        ],
        [0.011, 0.011, 0.011],
        STAKE,
      );
    }
    const lobes: [number, number, number, number, number][] = [];
    for (let i = 0; i < 4; i++) {
      const h = 0.15 + rnd() * 0.05;
      lobes.push([
        -0.38 + i * 0.255 + (rnd() - 0.5) * 0.06,
        h + 0.03,
        (rnd() - 0.5) * 0.08,
        0.19 + rnd() * 0.03,
        h,
      ]);
    }
    // A shoot or two that has got away since anybody came with a hook.
    lobes.push([(rnd() - 0.5) * 0.7, 0.36 + rnd() * 0.05, (rnd() - 0.5) * 0.06, 0.13, 0.11]);
    const style = { per: 7, size: 0.62, wrap: 1.3, loose: 0.3 };
    const evergreen = Math.abs(seed) % 2 === 1 ? 1 : -1;
    const leaf = vary(HEDGE_LEAF, rnd, 0.9);
    const own = lobes.filter((_, i) => i !== evergreen);
    const crown = leafy(t, own, leaf, style, seed, far, rnd);
    if (evergreen >= 0) leafy(t, [lobes[evergreen]!], IVY, style, seed + 1, far, rnd, GROWS.guest);
    winterTwigs(t, crown, { twig: 0x93796c, sprays: 1 }, far, rnd);
    const some = far ? { ...crown, lobes: crown.lobes.slice(1, 4) } : crown;
    fruit(t, some, { berries: 0xb0302c, blossom: 0xfbf5ea, bunches: 1 }, far, WHOLE_YEAR, rnd);
    if (Math.abs(seed) % 3 === 0)
      for (let i = 0; i < (far ? 2 : 6); i++) {
        const l = crown.lobes[i % crown.lobes.length]!;
        const r = (far ? 0.12 : 0.075) + rnd() * 0.03;
        t.card({
          p: [l.c[0] + (rnd() - 0.5) * 0.2, l.c[1] + l.r[1] * (0.5 + rnd() * 0.5), (rnd() - 0.5) * 0.26],
          n: [0, 1, 0],
          hex: vary(BEARD, rnd, 0.4),
          w: r,
          h: r * 0.8,
          place: PLACE.puff,
          grows: GROWS.berry,
          level: 0.72,
        });
      }
    return t.build(1);
  },
};

/**
 * An apple tree that nobody has pruned since the orchard had an owner: a short leaning bole with moss on
 * it, boughs that go out more than up, pink and white in spring, red with apples by autumn and more of
 * them in the grass under it. One in three has mistletoe.
 */
export const oldApple: Kit = {
  id: 'old-apple',
  kind: 'nature',
  build: (opts) => {
    const seed = opts?.seed ?? 45;
    const rnd = seeded(seed * 5 + 2);
    const far = opts?.lod === 'low';
    const t = new TreeBuilder();
    t.bake = false;
    t.s.surface(SURFACE.timber);
    const lean = 0.03 + rnd() * 0.13;
    const fork: V3 = [lean, 0.29, 0];
    const bole: V3[] = [[0, 0, 0], [lean * 0.3, 0.14, 0.01], fork];
    const bark = vary(APPLE_BARK, rnd, 0.8);
    if (far) t.ribbon(bole, [0.09, 0.064, 0.05], bark);
    else t.limb(bole, [0.092, 0.066, 0.056], 6, bark, { moss: 1.1 });
    const turn = rnd() * Math.PI * 2;
    const lobes: [number, number, number, number, number][] = [
      [lean + (rnd() - 0.5) * 0.1, 0.83 + rnd() * 0.06, (rnd() - 0.5) * 0.1, 0.25, 0.2],
    ];
    for (let i = 0; i < 5; i++) {
      const a = turn + (i / 5) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
      const d = 0.3 + rnd() * 0.12;
      const [x, z] = [lean + Math.cos(a) * d, Math.sin(a) * d];
      lobes.push([x, 0.55 + rnd() * 0.14, z, 0.22 + rnd() * 0.05, 0.18]);
      if (far && i > 2) continue;
      const elbow: V3 = [lean + Math.cos(a) * d * 0.55, 0.43, Math.sin(a) * d * 0.55];
      if (far) t.ribbon([fork, [x, 0.52, z]], [0.036, 0.01], bark);
      else t.ribbon([fork, elbow, [x, 0.55, z]], [0.042, 0.03, 0.01], bark);
    }
    const leaf = vary(APPLE_LEAF, rnd, 0.8);
    const crown = leafy(t, lobes, leaf, { per: 6, size: 0.66, wrap: 1.5, loose: 0.24 }, seed, far, rnd);
    // (From afar its upper side says it all.)
    const upper = (n: number): typeof crown => (far ? { ...crown, lobes: crown.lobes.slice(0, n) } : crown);
    winterTwigs(t, upper(3), { twig: 0x9a7f70, sprays: 1 }, far, rnd);
    fruit(
      t,
      upper(4),
      { berries: 0xcb4a34, blossom: 0xfce6ec, bunches: 2, size: 1.15 },
      far,
      WHOLE_YEAR,
      rnd,
    );
    if (!far)
      for (let i = 0; i < 6; i++) {
        const a = rnd() * Math.PI * 2;
        const d = 0.2 + rnd() * 0.45;
        const r = 0.026 + rnd() * 0.008;
        t.card({
          p: [lean + Math.cos(a) * d, r * 0.8, Math.sin(a) * d],
          n: [0, 1, 0],
          hex: vary(rnd() < 0.4 ? 0xd9a13c : 0xc5402f, rnd, 0.6),
          w: r,
          h: r,
          place: PLACE.puff,
          grows: GROWS.berry,
          level: 0.6,
        });
      }
    if (Math.abs(seed) % 3 === 0) {
      const l = lobes[2]!;
      leafy(
        t,
        [[l[0] * 0.8, l[1] - 0.12, l[2] * 0.8, 0.09, 0.085]],
        0xa9b95c,
        { per: 6, size: 0.8 },
        seed + 2,
        far,
        rnd,
        GROWS.guest,
      );
    }
    return t.build(1);
  },
};
