// The green's oak while it is young (docs/spec/23-two-at-the-table.md, 8): a stem no thicker than a thumb, a
// few branches going up, and more leaves than it knows what to do with. It is drawn as itself for its first
// seasons; when it is a tree it is drawn as the valley's other oaks are (kits/trees.ts).
import type { BufferGeometry } from 'three';
import { seeded, ShapeBuilder, type V3, vary } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';

const STEM = 0x7d6148;

/** How tall it is in its first season, in tiles: as tall as a door. */
export const SAPLING_TALL = 0.88;

/** The young oak, its foot at the origin: `age` 0 as it was planted, 1 a season on. */
export function oakSapling(age: 0 | 1 = 0): BufferGeometry {
  const rnd = seeded(97);
  const s = new ShapeBuilder();
  const k = age === 0 ? 1 : 1.3;
  const h = SAPLING_TALL * k;
  const stem = (u: number): V3 => [
    Math.sin(u * 5.2) * 0.012 * k,
    u * h * 0.93,
    Math.cos(u * 4.1) * 0.009 * k - 0.009 * k,
  ];
  s.surface(SURFACE.woodGrain);
  const n = 7;
  for (let i = 0; i < n; i++)
    beam(
      s,
      stem(i / n),
      stem((i + 1) / n),
      (0.0145 - 0.0092 * (i / n)) * (age ? 1.35 : 1),
      vary(STEM, rnd, 0.6),
    );
  // Where its branches end the leaves are; oaks hold theirs in handfuls.
  const tips: V3[] = [stem(1)];
  for (let i = 0; i < 9; i++) {
    const u = 0.4 + (i / 9) * 0.52;
    const a = i * 2.4 + 0.4;
    const long = (0.17 - 0.1 * Math.abs(u - 0.55)) * k * (0.85 + rnd() * 0.3);
    const from = stem(u);
    const to: V3 = [
      from[0] + Math.cos(a) * long,
      from[1] + long * (0.55 + rnd() * 0.3),
      from[2] + Math.sin(a) * long,
    ];
    const mid: V3 = [
      from[0] + (to[0] - from[0]) * 0.55,
      from[1] + (to[1] - from[1]) * 0.4,
      from[2] + (to[2] - from[2]) * 0.55,
    ];
    beam(s, from, mid, 0.0052, vary(STEM, rnd, 0.6));
    beam(s, mid, to, 0.0036, vary(STEM, rnd, 0.6));
    tips.push(to, [(mid[0] + to[0]) / 2, (mid[1] + to[1]) / 2 + 0.012, (mid[2] + to[2]) / 2]);
  }
  s.surface(SURFACE.leaf);
  tips.forEach((t, i) => {
    const big = (i === 0 ? 0.066 : i % 2 ? 0.062 : 0.046) * k;
    s.blob(t[0], t[1] + 0.008, t[2], big, big * 0.72, big, vary(palette.oakLeaf, rnd, 1.3), 1);
    // A few of them held out on their own, for an edge that is leaves and not a ball.
    for (let j = 0; j < 5; j++) {
      const a = rnd() * Math.PI * 2;
      const e = (rnd() - 0.35) * 1.2;
      const r = big * (0.96 + rnd() * 0.25);
      const c: V3 = [
        t[0] + Math.cos(a) * Math.cos(e) * r,
        t[1] + 0.008 + Math.sin(e) * r * 0.8,
        t[2] + Math.sin(a) * Math.cos(e) * r,
      ];
      leaf(s, c, a, 0.026 * k * (0.8 + rnd() * 0.5), vary(palette.oakLeaf, rnd, 1.8));
    }
  });
  return s.build(false);
}

/** One leaf, held out and a little down, folded along its rib. */
function leaf(s: ShapeBuilder, c: V3, a: number, l: number, hex: number): void {
  const [x, z] = [Math.cos(a), Math.sin(a)];
  const tip: V3 = [c[0] + x * l, c[1] - l * 0.35, c[2] + z * l];
  const back: V3 = [c[0] - x * l * 0.5, c[1] + l * 0.1, c[2] - z * l * 0.5];
  for (const k of [-1, 1]) {
    const side: V3 = [c[0] - z * l * 0.42 * k, c[1] + l * 0.12, c[2] + x * l * 0.42 * k];
    s.tri(back, side, tip, hex, [x * 0.3, 1, z * 0.3]);
    s.tri(back, side, tip, hex, [-x * 0.3, -1, -z * 0.3]);
  }
}
