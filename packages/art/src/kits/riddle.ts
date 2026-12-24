// What a riddle leaves behind it for somebody to find in the morning (docs/spec/23-two-at-the-table.md, 4):
// flowers in a jam jar, a loaf on a step, a ring danced into the grass, a rail that has come down. Small
// things, drawn a little over life size, standing at the origin and facing +z; the client says where.
import type { BufferGeometry } from 'three';
import { mixHex, seeded, ShapeBuilder, type V3, vary } from '../geometry';
import { palette } from '../palette';
import { POSIES } from './blooms';

type Rnd = () => number;

const GLASS = 0xbfd9dd;
const WATER = 0x9ec4c9;
const STEM = 0x5f8a45;
const LID = 0xc9b99a;
const CRUST = 0xc98a45;
const CLOTH = 0xe9e2d0;

/** A bunch in a jam jar: the jar with an inch of water in it, stems crossed in the neck, heads leaning out. */
function posy(s: ShapeBuilder, rnd: Rnd, colors: readonly number[]): void {
  s.cylinder(0, 0, 0.085, 0.088, 0, 0.15, mixHex(GLASS, WATER, 0.5), 9);
  s.cylinder(0, 0, 0.088, 0.07, 0.15, 0.18, GLASS, 9);
  s.cylinder(0, 0, 0.076, 0.076, 0.18, 0.192, LID, 9);
  const heads = 9;
  for (let i = 0; i < heads; i++) {
    const a = (i / heads) * Math.PI * 2 + rnd() * 0.5;
    const lean = i === 0 ? 0.02 : 0.05 + rnd() * 0.09;
    const top: V3 = [Math.cos(a) * lean, 0.27 + rnd() * 0.1, Math.sin(a) * lean];
    s.blade(0, 0, top[1], 0.016, lean, a, STEM, mixHex(STEM, 0x86a95d, 0.4));
    const hex = vary(colors[i % colors.length]!, rnd, 0.5);
    s.bloom(top[0], top[1], top[2], 0.055 + rnd() * 0.014, 0.038, hex);
  }
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    s.blade(Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0.24 + rnd() * 0.05, 0.03, 0.12, a, STEM, 0x7fa758);
  }
}

/** A round loaf on a folded cloth, with a slash across the top. */
function loaf(s: ShapeBuilder, rnd: Rnd): void {
  s.rbox(-0.16, 0, -0.12, 0.16, 0.02, 0.12, CLOTH, 0.01);
  s.blob(0, 0.07, 0, 0.13, 0.075, 0.1, vary(CRUST, rnd, 0.3), 1);
  s.blob(0, 0.105, 0, 0.1, 0.045, 0.07, mixHex(CRUST, 0xf2d6a0, 0.35), 0);
  s.box(-0.09, 0.13, -0.012, 0.09, 0.145, 0.012, mixHex(CRUST, 0xf2d6a0, 0.7));
}

/** A ring worn in the grass by somebody's feet going round, wide enough for two. */
function ring(s: ShapeBuilder, rnd: Rnd): void {
  const steps = 40;
  const inner = 0.72;
  const outer = 1.0;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const b = ((i + 1) / steps) * Math.PI * 2;
    const r0 = inner + (rnd() - 0.5) * 0.04;
    const r1 = outer + (rnd() - 0.5) * 0.05;
    const hex = mixHex(0xb7a469, 0x9c8a52, rnd());
    const y = 0.006;
    s.quad(
      [Math.cos(a) * r0, y, Math.sin(a) * r0],
      [Math.cos(b) * r0, y, Math.sin(b) * r0],
      [Math.cos(b) * r1, y, Math.sin(b) * r1],
      [Math.cos(a) * r1, y, Math.sin(a) * r1],
      hex,
      [0, 1, 0],
    );
  }
}

/** A rail come off its post, leaning, with the nail still in the end of it. */
function rail(s: ShapeBuilder): void {
  const wood = 0x9b7a55;
  s.quad([-0.42, 0.02, 0.12], [0.36, 0.3, 0.02], [0.36, 0.34, 0.02], [-0.42, 0.06, 0.12], wood, [0, 0.3, 1]);
  s.quad(
    [-0.42, 0.06, 0.12],
    [0.36, 0.34, 0.02],
    [0.36, 0.34, -0.03],
    [-0.42, 0.06, 0.07],
    mixHex(wood, 0xffffff, 0.15),
    [0, 1, 0.2],
  );
  s.blob(0.34, 0.33, 0.02, 0.014, 0.014, 0.014, palette.metal, 0);
}

export type RiddlePiece = 'loaf' | 'posy' | 'rail' | 'ring';

/** One of them; `seed` picks a posy's flowers. */
export function riddlePiece(id: RiddlePiece, seed = 1): BufferGeometry {
  const s = new ShapeBuilder();
  const rnd = seeded(seed + 7);
  if (id === 'posy') posy(s, rnd, POSIES[Math.abs(seed) % POSIES.length]!);
  else if (id === 'loaf') loaf(s, rnd);
  else if (id === 'ring') ring(s, rnd);
  else rail(s);
  return s.build(id !== 'ring');
}
