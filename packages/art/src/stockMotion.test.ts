// How the farm's beasts go: no foot slides, whatever way they turn, stop and start; each keeps its joints in range,
// its muzzle comes to the grass, and what moves on its head and tail stays small.
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { flexPoint } from './flex';
import type { V3 } from './geometry';
import { animalArt, type AnimalGuise } from './kits/animals';
import type { AnimalKind } from './kits/types';
import { newQuadPose, quadFoot, quadHeight, quadStride, restFoot, type QuadGaitName } from './quadGait';
import {
  newFooting,
  newStockLook,
  newStockMatrices,
  newStockMood,
  poseFarmBeast,
  stockCycles,
  stockDown,
  stockGait,
  stockLook,
  stockStep,
  type StockKind,
} from './stockMotion';

const ALL: [StockKind, AnimalKind, AnimalGuise | undefined][] = [
  ['calf', 'cow', 'calf'],
  ['cow', 'cow', undefined],
  ['goat', 'goat', undefined],
  ['kid', 'goat', 'kid'],
  ['lamb', 'sheep', 'lamb'],
  ['pig', 'pig', undefined],
  ['piglet', 'pig', 'piglet'],
  ['pony', 'pony', undefined],
  ['sheep', 'sheep', undefined],
];
const artOf = (kind: AnimalKind, guise?: AnimalGuise) => animalArt(kind, 0, 'far', guise);

/** A walk about a pen: straight, round a bend, on the spot, a stop, off again, faster, and back a little. */
function* outing(pace: number): Generator<{ v: number; w: number; gait: QuadGaitName }> {
  for (const [frames, v, w, gait] of [
    [60, 1, 0, 'walk'],
    [60, 1, 0.9, 'walk'],
    [40, 0, 0, 'walk'],
    [50, 0, 1.3, 'walk'],
    [40, 0, 0, 'walk'],
    [60, 0.6, -1.1, 'walk'],
    [50, 2.4, 0.4, 'trot'],
    [40, 0, 0, 'trot'],
    [40, -0.6, 0, 'walk'],
    [30, 0, 0, 'walk'],
  ] as const)
    for (let i = 0; i < frames; i++) yield { v: v * pace, w, gait };
}

describe('the farm beasts on their feet', () => {
  it('a foot that is down stays where it is, through turns, stops and a change of gait', () => {
    for (const [kind, art, guise] of ALL) {
      const a = artOf(art, guise);
      const legs = a.quad!.legs;
      const dt = 1 / 30;
      const [pose, footing] = [newQuadPose(), newFooting()];
      const place = { x: 3, z: 5, heading: 0.4, size: 1.03 };
      let [phase, move, ahead, turn] = [0.2, 0, 0, 0];
      const held: ([number, number] | null)[] = [null, null, null, null];
      let [worst, steps] = [0, 0];
      for (const { v, w, gait } of outing(a.pace)) {
        const stride =
          gait === 'walk'
            ? Math.min(a.stride, quadStride(legs, 'walk', 1e3))
            : quadStride(legs, gait, Math.abs(v) / place.size || a.pace * 2);
        const [went, dh] = [v * dt, w * dt];
        place.heading += dh;
        place.x += Math.sin(place.heading) * went;
        place.z += Math.cos(place.heading) * went;
        const cycles = stockCycles(legs, stride, went / place.size, dh);
        phase += cycles;
        move += ((cycles ? 1 : 0) - move) * Math.min(1, dt * 5);
        if (cycles) {
          ahead += (Math.min(stride, went / place.size / cycles) - ahead) * 0.3;
          turn += (dh / cycles - turn) * 0.3;
        }
        const wasDown = [...footing.down];
        stockStep(
          legs,
          {
            kind,
            gait,
            stride,
            phase,
            move,
            clock: 1,
            seed: 2,
            footing,
            place,
            ahead,
            turn,
            dt,
            pace: cycles / dt,
          },
          pose,
        );
        for (let i = 0; i < 4; i++) {
          const f = pose.feet[i]!;
          const [c, n] = [Math.cos(place.heading), Math.sin(place.heading)];
          const world: [number, number] = [
            place.x + (f[0] * c + f[2] * n) * place.size,
            place.z + (-f[0] * n + f[2] * c) * place.size,
          ];
          if (footing.down[i] && wasDown[i] && held[i])
            expect(
              Math.hypot(world[0] - held[i]![0], world[1] - held[i]![1]),
              `${kind} foot ${i} ${gait}`,
            ).toBeLessThan(1e-9);
          if (!footing.down[i]) steps++;
          held[i] = footing.down[i] ? world : null;
          // Where the bones put it is where it is meant to be, or as near as a leg's length lets it.
          if (footing.down[i]) {
            const at = quadFoot(legs, pose, i);
            worst = Math.max(worst, Math.hypot(at[0] - f[0], at[2] - f[2]) / quadHeight(legs));
          }
        }
      }
      expect(steps, kind).toBeGreaterThan(200);
      // (Nothing on the straight; 0.004 of a leg at the very end of a pig's turn on the spot.)
      expect(worst, kind).toBeLessThan(0.02);
    }
  });

  it('every kind has a way of its own: the cow swings her hips most, and the young bunch their backs', () => {
    const twist = (k: StockKind): number => stockGait(k, 'walk').twist![0];
    for (const [k] of ALL) if (k !== 'cow') expect(twist('cow'), k).toBeGreaterThan(twist(k));
    for (const [k] of ALL) expect(stockGait(k, 'walk').strike).toEqual(stockGait('cow', 'walk').strike);
    expect(stockGait('lamb', 'bound').arch![0]).toBeGreaterThan(2 * stockGait('cow', 'canter').arch![0]);
  });

  it('it stands as it stopped, one foot before another, all of them on the ground', () => {
    for (const [kind, art, guise] of ALL) {
      const legs = artOf(art, guise).quad!.legs;
      for (const phase of [0, 0.13, 0.5, 0.81]) {
        const pose = stockStep(
          legs,
          { kind, gait: 'walk', stride: 0.4 * quadHeight(legs), phase, move: 0, clock: 4, seed: 1 },
          newQuadPose(),
        );
        for (let i = 0; i < 4; i++) {
          expect(Math.abs(quadFoot(legs, pose, i)[1]), `${kind} ${i}`).toBeLessThan(1e-6);
          expect(Math.abs(pose.feet[i]![2] - restFoot(legs[i]!)[2])).toBeLessThan(0.2 * quadHeight(legs));
        }
      }
    }
  });
});

describe('the farm beasts about their business', () => {
  it('a grazing muzzle is at the grass, and not in the ground', () => {
    for (const [kind, art, guise] of ALL) {
      if (kind === 'pony') continue;
      const a = artOf(art, guise);
      const pose = stockStep(
        a.quad!.legs,
        { kind, gait: 'walk', stride: a.stride, phase: 0.1, move: 0, clock: 0, seed: 4, graze: 1 },
        newQuadPose(),
      );
      const [mood, look, out] = [newStockMood(), newStockLook(), newStockMatrices()];
      mood.graze = 1;
      let [low, high] = [9, -9];
      for (let t = 0; t < 40; t += 0.25) {
        poseFarmBeast(a, pose, stockLook(a, kind, mood, t, 4, look), new Matrix4(), out);
        // The lowest point of the head where the head now is.
        let y = 9;
        const p = a.head.getAttribute('position');
        for (let i = 0; i < p.count; i += 3) {
          const q = flexPoint(out.bend.head, [p.getX(i), p.getY(i), p.getZ(i)] as V3);
          y = Math.min(y, new Vector3(...q).applyMatrix4(out.head).y);
        }
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
      const tall = quadHeight(a.quad!.legs);
      // (A goat's beard is in the grass before her lip is.)
      expect(low, `${kind} lowest`).toBeGreaterThan((kind === 'goat' ? -0.16 : -0.09) * tall);
      expect(low, `${kind} lowest`).toBeLessThan(0.16 * tall);
      // It comes up to chew now and then, but not far.
      expect(high, `${kind} highest`).toBeLessThan(0.75 * tall);
    }
  });

  it('goes down through its knees and up again, and nothing leaps on the way', () => {
    for (const [kind, art, guise] of ALL) {
      const a = artOf(art, guise);
      const legs = a.quad!.legs;
      const h = quadHeight(legs);
      const stood = stockStep(
        legs,
        { kind, gait: 'walk', stride: 0.4 * h, phase: 0.1, move: 0, clock: 0, seed: 1 },
        newQuadPose(),
      );
      let was = stood.rise;
      const cut = legs.map((l) => ({ ...l, lower: 0 })) as unknown as typeof legs;
      const bent = [0, 0, 0, 0];
      for (let k = 0; k <= 60; k++) {
        const pose = stockDown(a, stood, k / 60, 0, newQuadPose());
        expect(Math.abs(pose.rise - was), `${kind} at ${k}`).toBeLessThan(0.08 * h);
        for (let i = 0; i < 4; i++) {
          // On the ground all the way and never in it: neither a hoof nor the knee or hock above it.
          expect(quadFoot(legs, pose, i)[1], `${kind} hoof ${i} at ${k}`).toBeGreaterThan(-1e-6);
          expect(quadFoot(cut, pose, i)[1], `${kind} joint ${i} at ${k}`).toBeGreaterThan(0);
          // The hind feet stay where they stood until it is on its knees.
          if (i > 1 && k <= 30) {
            const [x, y, z] = quadFoot(legs, pose, i);
            const [x0, y0, z0] = stood.feet[i]!;
            expect(Math.hypot(x - x0, y - y0, z - z0), `${kind} hind foot ${i} at ${k}`).toBeLessThan(
              1e-3 * h,
            );
          }
          // (0.09 rad at the most, a cow's as she goes down behind: a joint that snaps would be three times that.)
          if (k) expect(Math.abs(pose.lower[i]! - bent[i]!), `${kind} leg ${i} at ${k}`).toBeLessThan(0.12);
          bent[i] = pose.lower[i]!;
        }
        was = pose.rise;
      }
      // Lying, it is on its belly, and no hoof or hock is far under the ground or up in the air.
      for (const side of [-1, 0, 1] as const) {
        const pose = stockDown(a, stood, 1, 0, newQuadPose(), side);
        // (A hair over the ground: 0.03 of what its belly hangs at, and a pig 0.007 of a leg more, on her short knees.)
        expect(a.belly! + pose.rise, kind).toBeGreaterThan(0);
        expect(a.belly! + pose.rise, kind).toBeLessThan(0.03 * a.belly! + 0.01 * h);
        for (let i = 0; i < 4; i++) {
          expect(quadFoot(legs, pose, i)[1], `${kind} foot ${i}`).toBeGreaterThan(-0.06 * h);
          expect(quadFoot(legs, pose, i)[1], `${kind} foot ${i}`).toBeLessThan(0.4 * h);
        }
      }
    }
  });

  it('ears, jaws and tails keep to themselves', () => {
    for (const [kind, art, guise] of ALL) {
      const a = artOf(art, guise);
      const [mood, look] = [newStockMood(), newStockLook()];
      let [ears, jaws] = [0, 0];
      for (let t = 0; t < 120; t += 0.1) {
        mood.graze = t < 40 ? 1 : 0;
        mood.rest = t > 80 ? 1 : 0;
        mood.move = t > 40 && t < 80 ? 1 : 0;
        mood.phase = t;
        stockLook(a, kind, mood, t, 3, look);
        for (const v of Object.values(look)) expect(Number.isFinite(v)).toBe(true);
        expect(Math.abs(look.ear)).toBeLessThan(0.05);
        expect(Math.abs(look.jaw)).toBeLessThan(0.02);
        expect(Math.abs(look.swing)).toBeLessThan(1);
        ears += look.ear !== 0 ? 1 : 0;
        jaws += look.jaw !== 0 ? 1 : 0;
      }
      expect(ears, kind).toBeGreaterThan(20);
      expect(jaws, kind).toBeGreaterThan(200);
    }
  });
});
