// Where a thing is done and where it is looked at from: a camera keeps out of walls and off lampposts, a thing
// on open ground turns to where there is room to look, and nobody stands in front of a plate that is being read.
import { MAP_SIZE } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import type { StageShot } from '../../input/camera';
import { clearShot, openHeading, toWorld, type InTheWay } from './ground';
import { inTheLight } from './seeOff';

const shot = (eye: [number, number, number], look: [number, number, number] = [0, 0.4, 0]): StageShot => ({
  eye,
  look,
  ease: 1,
});
const OVER: [number, number, number] = [0, 0.45, 0];
const open: InTheWay = { blocks: () => false, posts: [] };

describe('a camera', () => {
  it('takes the first of its shots when nothing is in the way of it', () => {
    const shots = [shot([0, 0.8, 2]), shot([2, 0.8, 0])];
    expect(clearShot(shots, OVER, open)).toBe(shots[0]);
  });

  it('goes round to another when there is a house behind it', () => {
    const shots = [shot([0, 0.8, 2]), shot([2, 0.8, 0])];
    const house: InTheWay = { ...open, blocks: (_x, _y, z) => z > 0.7 };
    expect(clearShot(shots, OVER, house)).toBe(shots[1]);
  });

  it('comes in, and up a little, where there is no other', () => {
    const house: InTheWay = { ...open, blocks: (_x, _y, z) => z > 1 };
    const { eye } = clearShot([shot([0, 0.8, 2])], OVER, house);
    expect(eye[2]).toBeLessThan(1);
    expect(eye[2]).toBeGreaterThan(0.3);
    expect(eye[1]).toBeGreaterThan(0.45 + (0.35 * eye[2]) / 2);
  });

  it('would sooner have another shot than a lamppost against the lens, in the middle of it or to one side', () => {
    const shots = [shot([0, 0.8, 2]), shot([2, 0.8, 0])];
    for (const post of [
      [0, 1.5],
      [0.25, 1.4],
    ] as const)
      expect(clearShot(shots, OVER, { ...open, posts: [post] })).toBe(shots[1]);
    // One a long way off is only a lamppost.
    expect(clearShot(shots, OVER, { ...open, posts: [[1.6, -0.5]] })).toBe(shots[0]);
  });
});

describe('a thing on open ground', () => {
  const map = () => ({
    layers: { occupant: new Uint32Array(MAP_SIZE * MAP_SIZE), tree: new Uint8Array(MAP_SIZE * MAP_SIZE) },
  });

  it('faces the way it was asked to where it can', () => {
    expect(openHeading(map(), 50.5, 50.5, 0.2)).toBeCloseTo(0, 5);
    expect(openHeading(map(), 50.5, 50.5, Math.PI / 2 + 0.1)).toBeCloseTo(Math.PI / 2, 5);
  });

  it('and away from a row of houses where it cannot', () => {
    const m = map();
    for (let x = 44; x < 58; x++) for (let z = 53; z < 56; z++) m.layers.occupant[z * MAP_SIZE + x] = 7;
    const heading = openHeading(m, 50.5, 50.5, 0);
    const [x, z] = toWorld({ x: 50.5, y: 0, z: 50.5, heading }, 0, 3);
    expect(m.layers.occupant[Math.floor(z) * MAP_SIZE + Math.floor(x)]).toBe(0);
  });
});

describe('a plate that is being read', () => {
  const plate = { at: [10, 0.3, 10] as [number, number, number], out: [0, 1] as [number, number] };
  it('has nobody in front of it, and anybody at all behind', () => {
    expect(inTheLight(plate, { x: 10.2, z: 11 })).toBe(true);
    expect(inTheLight(plate, { x: 10.2, z: 9 })).toBe(false);
    expect(inTheLight(plate, { x: 12, z: 11 })).toBe(false);
    expect(inTheLight(null, { x: 10, z: 10 })).toBe(false);
  });
});
