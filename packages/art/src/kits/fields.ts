// Wheat field tiles by growth stage (docs/spec/13-ledger.md, Wheat Field): 0 sprouts in the
// furrows, 1 green blades, 2 tall and turning, 3 golden and heavy with ears. One tile, origin at the
// tile's corner, rows running along x on the four ridges the ground paints. The furrowed soil itself
// is the terrain's.
//
// P5C: the crop is blades, not spikes. Each plant is a few thin curved blades (the meadow's own
// primitive, `grassBlade`: deep at the foot and light at the tip, shaded soft from above) and, from
// stage 2, stems that carry a nodding ear, so a ripe field reads as one standing mass with a nap to
// it rather than rows of cones. After the harvest the tile shows stubble (`stubbleTileGeometry`),
// and now and then a stook (`stookGeometry`). Blades are tagged with the grass surface so a
// material can tell them from the ground.
import type { BufferGeometry } from 'three';
import { mixHex, seeded, ShapeBuilder, vary } from '../geometry';
import { SURFACE } from '../surface';

const SPROUT = 0x9cc45c;
const GREEN_FOOT = 0x4f8436;
const GREEN_TIP = 0x8fba52;
const TURN_FOOT = 0x7f9440;
const TURN_TIP = 0xc9c462;
const GOLD_FOOT = 0xa57c2e;
const GOLD_TIP = 0xdfb25c;
const EAR_GREEN = 0xb9c468;
const EAR_GOLD = 0xedc878;
const EAR_DEEP = 0xc48a2c;
const STRAW = 0xd9c27a;
const STRAW_DEEP = 0xa88a4a;

/** Rows a tile (the ground's furrows: `qFieldColor` in the client's ground.ts paints four). */
export const WHEAT_ROWS = 4;

interface StageLook {
  /** Plants along a row, near and on the cheap tile. */
  per: number;
  perLow: number;
  /** Leaf blades a plant. */
  leaves: number;
  /** Ears a plant. */
  ears: number;
  height: number;
  width: number;
  bend: number;
  /** How far a plant strays off its ridge: young rows stay neat, a ripe field closes over the furrows. */
  stray: number;
  foot: number;
  tip: number;
  ear: number;
}

// prettier-ignore
const STAGES: readonly StageLook[] = [
  { per: 8, perLow: 5, leaves: 3, ears: 0, height: 0.085, width: 0.042, bend: 0.045, stray: 0.02, foot: GREEN_TIP, tip: SPROUT, ear: 0 },
  { per: 9, perLow: 5, leaves: 3, ears: 0, height: 0.18, width: 0.058, bend: 0.085, stray: 0.045, foot: GREEN_FOOT, tip: GREEN_TIP, ear: 0 },
  { per: 9, perLow: 5, leaves: 3, ears: 1, height: 0.27, width: 0.06, bend: 0.08, stray: 0.075, foot: TURN_FOOT, tip: TURN_TIP, ear: EAR_GREEN },
  { per: 9, perLow: 5, leaves: 3, ears: 2, height: 0.3, width: 0.056, bend: 0.075, stray: 0.09, foot: GOLD_FOOT, tip: GOLD_TIP, ear: EAR_GOLD },
];

/**
 * One wheat tile at a growth stage. `lod` 'low' is the cheap tile (the Low preset): fewer, broader
 * plants and straight blades, under half what the old spikes cost.
 */
export function wheatTileGeometry(stage: number, lod: 'high' | 'low' = 'high'): BufferGeometry {
  const st = Math.max(0, Math.min(3, Math.round(stage)));
  const look = STAGES[st]!;
  const low = lod === 'low';
  const per = low ? look.perLow : look.per;
  const wide = look.width * (low ? 1.5 : 1);
  const rnd = seeded(41 + st);
  const s = new ShapeBuilder();
  s.surface(SURFACE.grass);
  for (let i = 0; i < WHEAT_ROWS; i++) {
    const rowZ = (i + 0.5) / WHEAT_ROWS;
    // Plants stagger from row to row, so the eye finds no grid across the furrows.
    const shift = (i % 2) * 0.5;
    for (let j = 0; j < per; j++) {
      const x = (j + 0.25 + shift * 0.5 + rnd() * 0.5) / per;
      const z = rowZ + (rnd() - 0.5) * 2 * look.stray;
      const tall = look.height * (0.82 + rnd() * 0.36);
      const turn = rnd() * Math.PI * 2;
      for (let k = 0; k < look.leaves; k++) {
        const a = turn + (k / look.leaves) * Math.PI * 2 + (rnd() - 0.5) * 0.9;
        const foot = vary(look.foot, rnd, 0.9);
        const tip = vary(mixHex(look.foot, look.tip, 0.65 + rnd() * 0.35), rnd, 1.1);
        const h = tall * (st === 3 ? 0.7 + rnd() * 0.2 : 0.8 + rnd() * 0.25);
        // One blade in three curves; the rest are straight and cheap.
        s.grassBlade(x, z, h, wide, look.bend * (0.6 + rnd() * 0.8), a, foot, tip, !low && k === 0 ? 2 : 1);
      }
      for (let k = 0; k < (low ? Math.min(1, look.ears) : look.ears); k++) {
        const a = turn + 1.3 + k * 2.6 + (rnd() - 0.5) * 0.8;
        const r = 0.02 + rnd() * 0.03;
        // The ear: a short fat blade standing out of the leaves, nodding over when ripe and heavy.
        // Value spread among the ears: most pale and sunlit, some a deeper gold.
        const head = vary(mixHex(look.ear, st === 3 ? EAR_DEEP : look.tip, rnd() * rnd() * 0.6), rnd, 0.7);
        const nod = st === 3 ? 0.04 + rnd() * 0.035 : 0.014 + rnd() * 0.016;
        s.grassBlade(
          x + Math.cos(a) * r,
          z + Math.sin(a) * r,
          st === 3 ? 0.11 : 0.075,
          (st === 3 ? 0.052 : 0.036) * (low ? 1.4 : 1),
          nod,
          a + (rnd() - 0.5) * 0.7,
          mixHex(head, look.tip, 0.4),
          head,
          low ? 1 : 2,
          tall * (0.7 + rnd() * 0.14),
        );
      }
    }
  }
  return s.build(false);
}

/** P5C: a harvested tile: short cut stalks on the ridges, pale straw, a little ragged. */
export function stubbleTileGeometry(): BufferGeometry {
  const rnd = seeded(47);
  const s = new ShapeBuilder();
  s.surface(SURFACE.grass);
  for (let i = 0; i < WHEAT_ROWS; i++) {
    const rowZ = (i + 0.5) / WHEAT_ROWS;
    for (let j = 0; j < 9; j++) {
      const x = (j + 0.2 + rnd() * 0.6) / 9;
      const z = rowZ + (rnd() - 0.5) * 0.06;
      const n = rnd() < 0.5 ? 2 : 3;
      for (let k = 0; k < n; k++) {
        const a = rnd() * Math.PI * 2;
        s.grassBlade(
          x + (rnd() - 0.5) * 0.03,
          z + (rnd() - 0.5) * 0.03,
          0.035 + rnd() * 0.03,
          0.016,
          0.004 + rnd() * 0.012,
          a,
          vary(STRAW_DEEP, rnd, 0.8),
          vary(STRAW, rnd, 0.9),
          1,
        );
      }
    }
  }
  return s.build(false);
}

/**
 * P5C: a stook, sheaves stood together to dry: stems leaning in to a waist with the ears fanning out
 * above it. Centered on the origin, about 0.36 tall.
 */
export function stookGeometry(): BufferGeometry {
  const rnd = seeded(53);
  const s = new ShapeBuilder();
  s.surface(SURFACE.grass);
  const stems = 11;
  for (let k = 0; k < stems; k++) {
    const a = (k / stems) * Math.PI * 2 + rnd() * 0.4;
    const r = 0.085 + rnd() * 0.03;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const waist = 0.22 + rnd() * 0.02;
    // A stem leans in from the ring to the waist (the blade bows towards the middle).
    s.grassBlade(
      x,
      z,
      waist,
      0.05,
      r * 0.82,
      a + Math.PI,
      vary(STRAW_DEEP, rnd, 0.7),
      vary(GOLD_TIP, rnd, 0.8),
      2,
    );
    // And its ears spray out again above the tie.
    const ear = vary(mixHex(EAR_GOLD, EAR_DEEP, rnd() * 0.5), rnd, 0.8);
    s.grassBlade(
      x * 0.18,
      z * 0.18,
      0.13 + rnd() * 0.03,
      0.04,
      0.05 + rnd() * 0.035,
      a,
      GOLD_TIP,
      ear,
      2,
      waist - 0.01,
    );
  }
  return s.build(false);
}
