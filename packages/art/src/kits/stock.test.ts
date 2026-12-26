// The farm's beasts as they are built: what each costs at its two makes, that both are one animal, what moves of itself on
// a head, and that a dozen pied cows are a dozen different ones.
import { Matrix4, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { HIDE_MAPS, hideMap, piedAt } from '../coatPaint';
import { MOVER } from '../flex';
import type { V3 } from '../geometry';
import { quadRest } from '../quadGait';
import { COAT } from '../surface';
import { animalArt, standingAnimal, type AnimalGuise, type AnimalLevel } from './animals';
import { newQuadMatrices, poseQuad } from './limbs';
import type { AnimalKind } from './types';

const KEPT: [AnimalKind, AnimalGuise | undefined][] = [
  ['cow', undefined],
  ['cow', 'calf'],
  ['goat', undefined],
  ['goat', 'kid'],
  ['pig', undefined],
  ['pig', 'piglet'],
  ['pony', undefined],
  ['sheep', 'fleece'],
  ['sheep', 'lamb'],
  ['sheep', 'ram'],
  ['sheep', 'ramShorn'],
  ['sheep', 'shorn'],
];
const tris = (g?: BufferGeometry): number => (g ? g.getAttribute('position').count / 3 : 0);

/** What one beast takes on its jointed legs. */
function cost(kind: AnimalKind, breed: number, level: AnimalLevel, guise?: AnimalGuise): number {
  const a = animalArt(kind, breed, level, guise);
  const { upperFore, upperHind, lower } = a.quad!.limbs;
  return (
    tris(a.body) + tris(a.head) + tris(a.tail) + 2 * (tris(upperFore) + tris(upperHind)) + 4 * tris(lower)
  );
}

describe('the beasts of the farm', () => {
  it('stay under 900 triangles far and 6,000 near, every breed in everything it wears', () => {
    // (Measured: 682, a lamb, to 886, a ram, far; 4,190, a piglet, to 5,990, a cow, near.)
    for (const [kind, guise] of KEPT)
      for (let breed = 0; breed < 3; breed++) {
        const what = `${kind} ${breed} ${guise ?? ''}`;
        expect(cost(kind, breed, 'far', guise), what).toBeLessThanOrEqual(900);
        expect(cost(kind, breed, 'near', guise), what).toBeLessThanOrEqual(6000);
      }
  });

  it('stand on the ground, no foot under it and none over it', () => {
    for (const [kind, guise] of KEPT)
      for (const level of ['near', 'far'] as const) {
        const { min } = standingAnimal(kind, 0, 0, level, guise).boundingBox!;
        expect(min.y, `${kind} ${guise} ${level}`).toBeGreaterThan(-0.004);
        expect(min.y, `${kind} ${guise} ${level}`).toBeLessThan(0.004);
      }
  });

  it('a thigh lies on the hip it was built for: at rest every upper is where the trunk is, on both sides', () => {
    for (const [kind, guise] of KEPT) {
      const a = animalArt(kind, 0, 'near', guise);
      const { legs, limbs } = a.quad!;
      if (!limbs.tops) continue;
      const m = poseQuad(legs, limbs, quadRest(legs, 'stand'), new Matrix4(), newQuadMatrices());
      for (let i = 0; i < 4; i++) {
        const g = i < 2 ? limbs.upperFore : limbs.upperHind;
        const p = g.getAttribute('position');
        for (let k = 0; k < p.count; k += 31) {
          const at = new Vector3().fromBufferAttribute(p, k);
          const to = at.clone().applyMatrix4(m.upper[i]!);
          expect(Math.abs(to.x - at.x - legs[i]!.pivot[0]), `${kind} ${i}`).toBeLessThan(0.002);
          expect(Math.hypot(to.y - at.y, to.z - at.z), `${kind} ${i}`).toBeLessThan(0.004);
        }
      }
    }
  });

  it('near, ears and a jaw are marked to move of themselves, and what is marked wears a coat like the rest', () => {
    for (const [kind, guise] of KEPT) {
      const g = animalArt(kind, 0, 'near', guise).head;
      const [s, p] = [g.getAttribute('surface'), g.getAttribute('position')];
      const moves = { above: 0, below: 0 };
      const middle = (g.boundingBox!.max.y + g.boundingBox!.min.y) / 2;
      for (let i = 0; i < s.count; i++) {
        const id = s.getX(i) % MOVER;
        expect(id).toBeGreaterThanOrEqual(COAT.hide);
        expect(id).toBeLessThanOrEqual(COAT.warm);
        if (s.getX(i) >= 2 * MOVER) moves[p.getY(i) > middle ? 'above' : 'below']++;
      }
      expect(moves.above + moves.below, `${kind} ${guise}`).toBeGreaterThan(300);
      expect(moves.below, `${kind} ${guise} jaw`).toBeGreaterThan(60);
    }
  });
});

describe('the maps of a pied hide', () => {
  /** The islands' share of a cow's flank behind the shoulder, and which of a net of places over it they take. */
  const flank = (map: number, young: boolean): { share: number; places: string } => {
    const a = animalArt('cow', 0, 'near', young ? 'calf' : undefined);
    const p = a.body.getAttribute('position');
    const { max, min } = a.body.boundingBox!;
    let [on, all] = [0, 0];
    let places = '';
    for (let i = 0; i < p.count; i += 3) {
      const at: V3 = [p.getX(i), p.getY(i), p.getZ(i)];
      if (at[1] < min.y + 0.5 * (max.y - min.y) || at[2] > min.z + 0.7 * (max.z - min.z)) continue;
      const dark = piedAt(hideMap(map, 0, young), at) > 0;
      all++;
      if (dark) on++;
      places += dark ? '#' : '.';
    }
    return { share: on / all, places };
  };

  it('a dozen of them, no two alike, none all of one color', () => {
    for (const young of [false, true]) {
      const maps = Array.from({ length: HIDE_MAPS }, (_, k) => flank(k, young));
      for (const [k, { share }] of maps.entries()) {
        expect(share, `map ${k}`).toBeGreaterThan(0.2);
        expect(share, `map ${k}`).toBeLessThan(0.86);
      }
      for (let a = 0; a < HIDE_MAPS; a++)
        for (let b = a + 1; b < HIDE_MAPS; b++) {
          const [p, q] = [maps[a]!.places, maps[b]!.places];
          let differ = 0;
          for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) differ++;
          // (Two of the calves' are a tenth apart; any two cows a fifth.)
          expect(differ / p.length, `${a} and ${b}`).toBeGreaterThan(young ? 0.09 : 0.18);
        }
    }
  });

  it('the legs and the belly are pale, the neck and the shoulder of the dark coat, whatever the map', () => {
    for (let map = 0; map < HIDE_MAPS; map++) {
      expect(piedAt(hideMap(map, 1), [0.076, 0.12, -0.2])).toBeLessThan(0);
      expect(piedAt(hideMap(map, 1), [0, 0.165, -0.1])).toBeLessThan(0);
      expect(piedAt(hideMap(map, 1), [0.06, 0.42, 0.2])).toBeGreaterThan(0);
    }
  });
});
