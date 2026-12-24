// Playtest item 19: the three signature pieces a village's calling unlocks (content/callings.ts).
// House style as decor.ts: small chunky primitives, centered on the origin, a tile across at most.
import { seeded, ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { climber } from './blooms';
import type { Kit } from './types';

export const roseArch: Kit = {
  id: 'rose-arch',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 32);
    const s = new ShapeBuilder();
    // Two posts and a round-topped frame of slim beams, thick with leaves and roses.
    const w = 0.22;
    const spring = 0.42;
    for (const x of [-w, w]) {
      s.cylinder(x, 0, 0.03, 0.03, 0, spring, palette.timber, 6);
    }
    const n = 7;
    let prev: V3 = [-w, spring, 0];
    for (let i = 1; i <= n; i++) {
      const a = Math.PI - (i / n) * Math.PI;
      const p: V3 = [Math.cos(a) * w, spring + Math.sin(a) * 0.2, 0];
      beam(s, prev, p, 0.014, palette.timber);
      prev = p;
    }
    // Cross slats between the posts, so the climber has something to hold.
    for (const y of [0.14, 0.28]) {
      beam(s, [-w, y, 0], [w, y, 0], 0.008, palette.timber);
    }
    // The rose itself: up both posts and over, one color with a paler sport of it.
    const hoop: V3[] = Array.from({ length: n + 1 }, (_, i) => {
      const a = Math.PI - (i / n) * Math.PI;
      return [Math.cos(a) * w, spring + Math.sin(a) * 0.2, 0];
    });
    const rose = rnd() < 0.5 ? [0xe4728a, 0xf7d6dc] : [0xc9485a, 0xeb9db4];
    climber(s, [[-w, 0.06, 0], ...hoop, [w, 0.06, 0]], 0.066, opts?.seed ?? 32, {
      posy: rose,
      leaves: 74,
      petals: 50,
      blooms: 3,
    });
    s.surface(SURFACE.plain);
    return s.build();
  },
};
