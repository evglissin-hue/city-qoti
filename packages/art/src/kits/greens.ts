// The arbor seat (content/natureDecor.ts), under a climbing rose. The pear tree and the reed bed of the set are in
// planted.ts, the see-saw and the swing in leisure.ts. Centered on the origin, surface ids on every face.
import { mixHex, seeded, ShapeBuilder, vary } from '../geometry';
import { palette } from '../palette';
import { beam, panel } from '../shapes';
import { SURFACE } from '../surface';
import { CLIMB } from './climbers';
import type { Kit } from './types';

export const arborSeat: Kit = {
  id: 'arbor-seat',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 157;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const wood = vary(palette.plasterCream, rnd, 0.4);
    const shade = mixHex(wood, 0x8a86a8, 0.3);
    // A white-painted arbor, a slatted bench inside (back to -z), a trellis each side and one old rose
    // that has gone up the left of it, over the arch and halfway down the right.
    s.surface(SURFACE.paintedWood);
    for (const x of [-0.22, 0.22])
      for (const z of [-0.12, 0.08]) s.box(x - 0.013, 0, z - 0.013, x + 0.013, 0.5, z + 0.013, wood, 'bt');
    const arch = (a: number): [number, number] => [-Math.cos(a) * 0.22, 0.5 + Math.sin(a) * 0.13];
    s.nearOnly(() => {
      for (let i = 0; i < 5; i++) {
        const [x0, y0] = arch((i / 5) * Math.PI);
        const [x1, y1] = arch(((i + 1) / 5) * Math.PI);
        for (const z of [-0.12, 0.08]) beam(s, [x0, y0, z], [x1, y1, z], 0.011, wood);
      }
      for (const x of [-1, 1])
        for (const y of [0.2, 0.32, 0.44])
          panel(
            s,
            [x * 0.22, y, -0.11],
            [x * 0.22, y, 0.07],
            [x * 0.22, y + 0.014, 0.07],
            [x * 0.22, y + 0.014, -0.11],
            wood,
            shade,
          );
    });
    s.surface(SURFACE.woodGrain);
    const seat = vary(palette.wood, rnd, 0.4);
    s.box(-0.205, 0.115, -0.1, 0.205, 0.132, 0.03, seat);
    s.box(-0.205, 0.17, -0.118, 0.205, 0.205, -0.104, seat, 'bk');
    s.box(-0.205, 0.225, -0.118, 0.205, 0.26, -0.104, seat, 'bk');
    s.surface(SURFACE.plain);
    s.plant('climbing-rose', [0, 0, 0], seed, 1, 0, CLIMB.arbor);
    return s.build();
  },
};
