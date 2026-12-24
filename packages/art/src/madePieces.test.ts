// What people make and set out of doors, in every look a piece has: what it costs near and far, that it
// stands on the ground, and that the far level is the same thing seen from far: the near one's outline,
// near enough, from the front, the side and above.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { kitById } from './kits';
import { BOAT_LOOKS } from './kits/boats';
import {
  DECK_LOOKS,
  HAMMOCK_LOOKS,
  PICNIC_LOOKS,
  SEESAW_LOOKS,
  SWING_LOOKS,
  SWING_SEAT_LOOKS,
  TABLE_LOOKS,
} from './kits/leisure';
import { PIECE_BUDGETS } from './kits/pieceBudgets';
import { BENCH_LOOKS } from './kits/seats';
import { BOARD_LOOKS, POST_LOOKS, SIGN_LOOKS, VANE_LOOKS } from './kits/signs';
import { STORE_LOOKS } from './kits/stores';

/** How many looks each piece has; what it may cost is in `kits/pieceBudgets.ts`. */
const PIECES: Readonly<Record<string, number>> = {
  awning: 1,
  barrels: STORE_LOOKS,
  bench: BENCH_LOOKS,
  'bird-table': 1,
  birdbath: 1,
  bollard: 1,
  bonfire: 1,
  brazier: 1,
  'cafe-table': TABLE_LOOKS,
  'candle-stand': 1,
  'carved-hedgehog': 1,
  crates: STORE_LOOKS,
  'curved-bench': 1,
  'deck-chairs': DECK_LOOKS,
  dovecote: 1,
  'festival-stall': 1,
  'festival-table': 1,
  'flower-cart': 1,
  'founders-statue': 1,
  'garden-gate': 1,
  hammock: HAMMOCK_LOOKS,
  handcart: 1,
  'honey-stand': 1,
  'iron-bench': 1,
  'log-seat': 1,
  'lookout-bench': 1,
  'millstone-bench': 1,
  'moon-bench': 1,
  'mooring-post': 1,
  'notice-board': BOARD_LOOKS,
  'owl-box': 1,
  'picnic-blanket': PICNIC_LOOKS,
  'rain-barrel': 1,
  'reading-nook': 1,
  'ring-bench': 1,
  'rowing-boat': BOAT_LOOKS,
  'see-saw': SEESAW_LOOKS,
  settle: 1,
  'shop-sign': SIGN_LOOKS,
  signpost: POST_LOOKS,
  'street-clock': 1,
  sundial: 1,
  swing: SWING_LOOKS,
  'swing-seat': SWING_SEAT_LOOKS,
  'tool-rack': 1,
  'wayside-shrine': 1,
  weathervane: VANE_LOOKS,
};

const build = (id: string, look: number, lod?: 'low'): BufferGeometry =>
  kitById.get(id)!.build({ ...(lod ? { lod } : {}), ...(look ? { params: { variant: look } } : {}) });
const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

/** The cells a geometry covers seen along one axis (0 the side, 1 above, 2 the front). */
function seen(g: BufferGeometry, axis: 0 | 1 | 2, cell: number): Set<number> {
  const pos = g.getAttribute('position');
  const [a, b] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1];
  const out = new Set<number>();
  for (let t = 0; t < pos.count; t += 3) {
    const p = [0, 1, 2].map((k) => [pos.getComponent(t + k, a!), pos.getComponent(t + k, b!)] as const);
    const span = Math.max(
      ...p.map((q, i) => Math.hypot(q[0] - p[(i + 1) % 3]![0], q[1] - p[(i + 1) % 3]![1])),
    );
    const n = Math.max(1, Math.ceil(span / (cell * 0.7)));
    for (let i = 0; i <= n; i++)
      for (let j = 0; i + j <= n; j++) {
        const [u, v] = [i / n, j / n];
        const w = 1 - u - v;
        const x = p[0]![0] * u + p[1]![0] * v + p[2]![0] * w;
        const y = p[0]![1] * u + p[1]![1] * v + p[2]![1] * w;
        out.add(Math.floor(x / cell + 500) * 1000 + Math.floor(y / cell + 500));
      }
  }
  return out;
}

/** The share of `a`'s cells that `b` has too, or has right beside them. */
function within(a: Set<number>, b: Set<number>): number {
  let n = 0;
  for (const c of a) {
    let hit = false;
    for (const d of [0, 1, -1, 1000, -1000, 1001, 999, -999, -1001]) if (b.has(c + d)) hit = true;
    if (hit) n++;
  }
  return n / a.size;
}

describe('made pieces', () => {
  it('cost what they may in every look', () => {
    const over: string[] = [];
    for (const [id, looks] of Object.entries(PIECES))
      for (let look = 0; look < looks; look++) {
        const [near, far] = PIECE_BUDGETS[id]!;
        const [a, b] = [tris(build(id, look)), tris(build(id, look, 'low'))];
        if (a > near || b > far || b < 8) over.push(`${id} ${look}: ${a} / ${b} (may take ${near} / ${far})`);
      }
    expect(over).toEqual([]);
  });

  it('stand on the ground, inside a tile and a hand', () => {
    for (const [id, looks] of Object.entries(PIECES))
      for (let look = 0; look < looks; look++)
        for (const lod of [undefined, 'low'] as const) {
          const g = build(id, look, lod);
          g.computeBoundingBox();
          const b = g.boundingBox!;
          const tag = `${id} ${look} ${lod ?? 'high'}`;
          expect(b.min.y, tag).toBeGreaterThan(-0.004);
          expect(b.min.y, tag).toBeLessThan(0.03);
          expect(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z), tag).toBeLessThan(0.56);
        }
  });

  it('are the same thing from far: the far level inside the near outline, and filling it', () => {
    const bad: string[] = [];
    for (const [id, looks] of Object.entries(PIECES))
      for (let look = 0; look < looks; look++)
        for (const axis of [0, 1, 2] as const) {
          const cell = 0.03;
          const near = seen(build(id, look), axis, cell);
          const far = seen(build(id, look, 'low'), axis, cell);
          const [inside, filled] = [within(far, near), within(near, far)];
          if (inside < 0.93 || filled < 0.82)
            bad.push(`${id} ${look} axis ${axis}: ${inside.toFixed(2)} inside, ${filled.toFixed(2)} filled`);
        }
    expect(bad).toEqual([]);
  });

  it('look different in every look, and the same every time', () => {
    const print = (g: BufferGeometry): string => {
      let [a, b] = [0, 0];
      const [p, c] = [g.getAttribute('position').array, g.getAttribute('color').array];
      for (let i = 0; i < p.length; i++) {
        a += p[i]! * ((i % 89) + 1);
        b += c[i]! * ((i % 83) + 1);
      }
      return `${p.length} ${a.toFixed(4)} ${b.toFixed(4)}`;
    };
    for (const [id, looks] of Object.entries(PIECES)) {
      const prints = Array.from({ length: looks }, (_, look) => print(build(id, look)));
      expect(new Set(prints).size, id).toBe(looks);
      expect(print(build(id, looks - 1)), id).toBe(prints[looks - 1]);
    }
  });
});
