// Whose back garden it is. Behind every wall somebody has their own idea of one, by the garden's dice: the
// tidy one, with its clipped knot; the one that has been let go and is the better for it; the one with a small
// stone person in it; the one that is all beans; the cook's; the one that is all roses. Each puts in what
// makes it theirs before the rest of the garden (gardens.ts) is furnished round it.
import { mixHex, seeded, vary, type ShapeBuilder } from '../geometry';
import { SURFACE } from '../surface';
import { VERGES, wild } from './beds';
import { flowerDrifts, POSIES, sow } from './blooms';
import { CLIMB } from './climbers';
import { bird } from './cozy';
import { fits, spot, type Plan, type Rect } from './gardenPlan';
import { HEDGE_PART, plantHedge } from './hedges';
import { compostHeap, forcingPot, vegPlot } from './kitchen';
import { archFrame } from './planted';
import { sortOf, type Sort } from './sorts';

export type Gardener = 'beans' | 'cook' | 'let-go' | 'most' | 'roses' | 'stone' | 'tidy';

/** Out of a hundred gardens, how many are each one's. */
const SHARES: readonly (readonly [Gardener, number])[] = [
  ['tidy', 15],
  ['let-go', 17],
  ['stone', 9],
  ['beans', 9],
  ['cook', 17],
  ['roses', 13],
  ['most', 20],
];

/** Whose a garden is, by its seed. */
export function gardenerOf(seed: number): Gardener {
  // (A roll of its own: what else is in the garden is drawn as it always was.)
  let left = seeded(Math.floor(seed) * 1471 + 97)() * 100;
  for (const [who, share] of SHARES) if ((left -= share) < 0) return who;
  return 'most';
}

const middle = (r: Rect): [number, number] => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
const take = (plan: Plan, hx: number, hz: number): Rect | null => {
  // As near the middle of the garden as there is room.
  const g = plan.region;
  const [x, z] = middle(g);
  for (const k of [0, 0.16, -0.16, 0.34, -0.34]) {
    const r = { x0: x + k - hx, z0: z - k * 0.6 - hz, x1: x + k + hx, z1: z - k * 0.6 + hz };
    if (fits(plan, r)) {
      plan.placed.push(r);
      return r;
    }
  }
  const r = spot(plan, hx, hz);
  if (r) plan.placed.push(r);
  return r;
};

/** A square of low box with lavender in it, a ball in the middle and a cone at each corner. */
function knot(plan: Plan): void {
  const { s, rnd } = plan;
  const h = Math.min(
    0.46,
    (Math.min(plan.region.x1 - plan.region.x0, plan.region.z1 - plan.region.z0) - 0.1) / 2,
  );
  if (h < 0.26) return;
  const r = take(plan, h, h);
  if (!r) return;
  const [x, z] = middle(r);
  const seed = Math.floor(rnd() * 1e6);
  const q = h - 0.06;
  // (Open in the middle of each side, for whoever does the clipping.)
  for (const [ax, az, bx, bz] of [
    [-q, -q, q, -q],
    [-q, q, -0.07, q],
    [0.07, q, q, q],
    [-q, -q, -q, q],
    [q, -q, q, q],
  ] as const)
    plantHedge(s, 'hedge-box', [x + ax, z + az], [x + bx, z + bz], seed, 0.4);
  s.plant('hedge-box', [x, 0, z], seed, 0.92, 0.4, HEDGE_PART.post);
  const posy = POSIES[seed % POSIES.length]!;
  const inside: [number, number][] = [];
  for (const cx of [-1, 1]) for (const cz of [-1, 1]) inside.push([x + cx * q * 0.55, z + cz * q * 0.55]);
  flowerDrifts(
    s,
    inside.map(([dx, dz], i) => ({
      x: dx,
      z: dz,
      r: q * 0.3,
      h: 0.09,
      hex: posy[i === 1 || i === 2 ? 1 : 0]!,
    })),
    seed,
    { far: false },
  );
}

/** Long grass, and whatever came up in it: the whole garden but for what stands there. */
function letGo(plan: Plan): void {
  const { s, rnd, region: g } = plan;
  const mix = VERGES[Math.floor(rnd() * VERGES.length)]!;
  const area = (g.x1 - g.x0) * (g.z1 - g.z0);
  const patches = Math.min(7, Math.max(2, Math.round(area * 1.1)));
  for (let i = 0; i < patches; i++) {
    const [cx, cz] = [g.x0 + (g.x1 - g.x0) * rnd(), g.z0 + (g.z1 - g.z0) * rnd()];
    const spot = mix[Math.floor(rnd() * mix.length)]!;
    for (let k = 0; k < 7; k++) {
      const a = rnd() * 6.28;
      const q = 0.34 * Math.sqrt(rnd());
      const [x, z] = [
        Math.min(g.x1, Math.max(g.x0, cx + Math.cos(a) * q)),
        Math.min(g.z1, Math.max(g.z0, cz + Math.sin(a) * q)),
      ];
      if (plan.placed.some((p) => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1)) continue;
      if (k < 5) wild(s, [x, z], spot, rnd);
      else {
        const grass = (['spikes', 'tussock', 'plumes', 'fern', 'nettle'] as const)[Math.floor(rnd() * 5)]!;
        s.sow(grass, Math.floor(rnd() * 3), [x, 0, z], Math.floor(rnd() * 1e6), 0.7 + 0.25 * rnd());
      }
    }
  }
}

/** A small stone person with a hat on, standing where they can see everything, and what is planted round them. */
export function stonePerson(s: ShapeBuilder, x: number, z: number, turn: number, rnd: () => number): void {
  const stone = vary(0xb3aca0, rnd, 0.8);
  const moss = mixHex(stone, 0x8c9a50, 0.42);
  const [c, d] = [Math.sin(turn), Math.cos(turn)];
  const at = (u: number, v: number): [number, number] => [x + u * d + v * c, z - u * c + v * d];
  s.surface(SURFACE.stone);
  s.box(x - 0.07, 0, z - 0.07, x + 0.07, 0.022, z + 0.07, moss, 'b');
  s.box(x - 0.052, 0.022, z - 0.052, x + 0.052, 0.07, z + 0.052, stone, 'b');
  // A gown to the feet, a comfortable middle, hands folded on it.
  s.cylinder(x, z, 0.044, 0.034, 0.07, 0.13, stone, s.low ? 5 : 9);
  const [bx, bz] = at(0, 0.008);
  s.blob(bx, 0.14, bz, 0.041, 0.036, 0.039, stone, s.low ? 0 : 1);
  s.nearOnly(() => {
    for (const u of [-0.02, 0.02]) {
      const [hx, hz] = at(u, 0.04);
      s.blob(hx, 0.142, hz, 0.015, 0.01, 0.01, mixHex(stone, 0xffffff, 0.14), 0);
    }
  });
  const [fx, fz] = at(0, 0.006);
  s.blob(fx, 0.194, fz, 0.029, 0.028, 0.028, mixHex(stone, 0xffffff, 0.08), s.low ? 0 : 1);
  // The hat, a good deal too big, gone green on the shaded side.
  s.cylinder(x, z, 0.037, 0.034, 0.203, 0.211, moss, s.low ? 5 : 9);
  s.cylinder(x, z, 0.033, 0.004, 0.211, 0.272, moss, s.low ? 5 : 8);
  s.surface(SURFACE.plain);
  s.nearOnly(() => bird(s, x, 0.27, z, 0xa9705a, 0.8));
}

function stoneGarden(plan: Plan): void {
  const { s, rnd } = plan;
  const r = take(plan, 0.26, 0.26);
  if (!r) return;
  const [x, z] = middle(r);
  const [gx, gz] = middle({ x0: 0, z0: 0, x1: plan.w, z1: plan.d });
  stonePerson(s, x, z, Math.atan2(gx - x, gz - z) + (rnd() - 0.5) * 0.7, rnd);
  const posy = POSIES[Math.floor(rnd() * POSIES.length)]!;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + rnd() * 0.3;
    const at: [number, number, number] = [x + Math.cos(a) * 0.17, 0, z + Math.sin(a) * 0.17];
    const low = i % 3 ? sortOf(posy[i % posy.length]!, 0, rnd()) : LAVENDER;
    sow(s, low, at, low.tall * (0.8 + 0.2 * rnd()), rnd());
    if (i % 2) sow(s, { herb: 'snowdrop', shape: 0, tall: 0.12 }, at, 0.12, rnd());
  }
}
const LAVENDER: Sort = { herb: 'lavender', shape: 0, tall: 0.24 };

/** Beans, from the back door to the far wall. */
function allBeans(plan: Plan): void {
  const { s, rnd, region: g } = plan;
  const alongX = g.x1 - g.x0 >= g.z1 - g.z0;
  for (const k of [1, 0.8, 0.6, 0.45]) {
    const hx = Math.min(1.5, (g.x1 - g.x0) / 2 - 0.02) * (alongX ? k : 1);
    const hz = Math.min(1.5, (g.z1 - g.z0) / 2 - 0.02) * (alongX ? 1 : k);
    const r = spot(plan, hx, hz, 8);
    if (!r) continue;
    plan.placed.push(r);
    vegPlot(s, r.x0, r.z0, r.x1, r.z1, Math.floor(rnd() * 1e6), { alongX, only: 'beans', pot: false });
    return;
  }
}

/** A good plot, the heap it goes back to, and a pot over the rhubarb. */
function cooks(plan: Plan): void {
  const { s, rnd } = plan;
  for (const [w, d] of [
    [0.8, 0.5],
    [0.6, 0.4],
    [0.42, 0.3],
  ] as const) {
    const flip = rnd() < 0.5;
    const r = spot(plan, flip ? d : w, flip ? w : d);
    if (!r) continue;
    plan.placed.push(r);
    vegPlot(s, r.x0, r.z0, r.x1, r.z1, Math.floor(rnd() * 1e6), { alongX: !flip, pot: false });
    break;
  }
  const heap = spot(plan, 0.19, 0.17);
  if (heap) {
    plan.placed.push(heap);
    compostHeap(s, ...middle(heap), 0, rnd);
  }
  const pot = spot(plan, 0.17, 0.1);
  if (pot) {
    plan.placed.push(pot);
    const [x, z] = middle(pot);
    forcingPot(s, x - 0.08, z, 0, rnd);
    sow(s, { herb: 'rhubarb', shape: 0, tall: 0.27 }, [x + 0.08, 0, z], 0.24, rnd());
  }
}

/** An arch with a rose over it, and roses either side of the way through. */
function rosesAll(plan: Plan): void {
  const { s, rnd } = plan;
  const r = take(plan, 0.42, 0.24);
  if (!r) return;
  const [x, z] = middle(r);
  const color = Math.floor(rnd() * 2);
  archFrame(s, x, z);
  s.plant('climbing-rose', [x, 0, z], 5 + color, 1, 0, CLIMB.arch + color);
  for (const d of [-1, 1])
    for (let i = 0; i < 3; i++)
      s.sow(
        'rose',
        (color + (i % 2) + (d > 0 ? 1 : 0)) % 3,
        [x + d * (0.33 + 0.04 * i), 0, z + (i - 1) * 0.17],
        Math.floor(rnd() * 1e6),
        0.85 + 0.25 * rnd(),
      );
  const bush = spot(plan, 0.16, 0.16);
  if (bush) {
    plan.placed.push(bush);
    const [bx, bz] = middle(bush);
    s.plant('hedge-rose', [bx, 0, bz], Math.floor(rnd() * 1e6), 1, rnd() * 6, HEDGE_PART.post);
  }
}

/** Puts in what makes the garden its gardener's; `true` for the ones who leave room for little else. */
export function theirs(plan: Plan, who: Gardener): boolean {
  switch (who) {
    case 'tidy':
      knot(plan);
      return false;
    case 'let-go':
      return true;
    case 'stone':
      stoneGarden(plan);
      return false;
    case 'beans':
      allBeans(plan);
      return true;
    case 'cook':
      cooks(plan);
      return false;
    case 'roses':
      rosesAll(plan);
      return false;
    case 'most':
      return false;
  }
}

/** What comes up between everything else once the rest of it stands. */
export function afterwards(plan: Plan, who: Gardener): void {
  if (who === 'let-go') letGo(plan);
}
