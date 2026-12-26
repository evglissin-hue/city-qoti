// How the birds go (kits/fowl.ts `poseFowl`, birdMotion.ts): a planted foot stays where it was put, a bill gets to the ground,
// the head waits while the body comes up to it, and a wing beats with a bend in it.
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { beatWings, WING_STYLES, type Winged } from './birdMotion';
import { flexPoint, newFlex } from './flex';
import type { V3 } from './geometry';
import { flierArt } from './kits/birds';
import { fowlArt, newFowlMatrices, newFowlPose, poseFowl, type FowlArt } from './kits/fowl';

const WALKERS: Record<string, FowlArt> = {
  hen: fowlArt('hen', 0, 'far'),
  cock: fowlArt('cock', 0, 'far'),
  chick: fowlArt('chick', 0, 'far'),
  goose: fowlArt('goose', 0, 'far'),
  crow: flierArt('rook').perch!,
};

/** Where a leg's sole is, as posed. */
function sole(a: FowlArt, m: ReturnType<typeof newFowlMatrices>, leg: 0 | 1): Vector3 {
  const [b0, b1] = a.bones.bones;
  const [s0, s1] = a.bones.stand;
  const rest: V3 = [0, -b0 * Math.cos(s0) - b1 * Math.cos(s1), b0 * Math.sin(s0) + b1 * Math.sin(s1)];
  return new Vector3(...flexPoint(m.bend.legs[leg], rest)).applyMatrix4(m.legs[leg]);
}
/** Where the end of the neck is. */
function crown(a: FowlArt, m: ReturnType<typeof newFowlMatrices>): Vector3 {
  const { y, z, length, way } = a.neck;
  const top: V3 = [0, y + length * Math.sin(way), z + length * Math.cos(way)];
  return new Vector3(...flexPoint(m.bend.body, top)).applyMatrix4(m.body);
}

describe('a bird on its feet', () => {
  it('stands on y 0, and keeps a planted foot where it was put', () => {
    for (const [name, a] of Object.entries(WALKERS)) {
      const m = newFowlMatrices();
      const p = newFowlPose();
      poseFowl(a, p, new Matrix4(), m);
      expect(sole(a, m, 0).y, name).toBeCloseTo(0, 4);
      p.move = 1;
      let first: Vector3 | null = null;
      for (let k = 0; k < 24; k++) {
        p.phase = (k / 24) * 0.6;
        poseFowl(a, p, new Matrix4().makeTranslation(0, 0, a.stride * p.phase), m);
        const at = sole(a, m, 0);
        first ??= at;
        // Within a hundredth of its leg or so along the ground, and never through it.
        expect(Math.abs(at.z - first.z), `${name} ${k}`).toBeLessThan(a.length * 0.06);
        expect(Math.abs(at.y), `${name} ${k}`).toBeLessThan(a.length * 0.05);
      }
      // The other foot is in the air meanwhile, for a part of it.
      p.phase = 0.3;
      poseFowl(a, p, new Matrix4(), m);
      expect(sole(a, m, 1).y, name).toBeGreaterThan(a.length * 0.15);
    }
  });

  it('puts its bill to the ground when it pecks, and no farther', () => {
    for (const [name, a] of Object.entries(WALKERS)) {
      const m = newFowlMatrices();
      const p = newFowlPose();
      p.down = 1;
      poseFowl(a, p, new Matrix4(), m);
      // The lowest thing ahead of its breast is the bill.
      const g = a.body.getAttribute('position');
      let low = 1;
      for (let i = 0; i < g.count; i++) {
        const q = new Vector3(...flexPoint(m.bend.body, [g.getX(i), g.getY(i), g.getZ(i)])).applyMatrix4(
          m.body,
        );
        low = Math.min(low, q.y);
      }
      expect(low, name).toBeLessThan(a.length * 0.3);
      expect(low, name).toBeGreaterThan(-a.length * 0.25);
    }
  });

  it('holds its head still over the ground while its body goes on, then darts ahead', () => {
    const a = WALKERS.hen!;
    const m = newFowlMatrices();
    const p = newFowlPose();
    p.move = 1;
    const speeds: number[] = [];
    let was = 0;
    for (let k = 0; k <= 120; k++) {
      p.phase = k / 120;
      poseFowl(a, p, new Matrix4().makeTranslation(0, 0, a.stride * p.phase), m);
      const z = crown(a, m).z;
      if (k) speeds.push((z - was) * 120);
      was = z;
    }
    // (In tiles a cycle, whose body goes a stride in it.) The better part of the time it hardly moves; then it is quick.
    const slow = speeds.filter((v) => v < a.stride * 0.6).length;
    expect(slow / speeds.length).toBeGreaterThan(0.5);
    expect(Math.max(...speeds)).toBeGreaterThan(a.stride * 2);
  });
});

describe('a bird on the wing', () => {
  const tip = (kind: Winged, phase: number, power = 1): V3 => {
    const wing = kind === 'stork' ? { x: 0.05, y: 0.02, length: 0.435 } : flierArt(kind).wing;
    const x = newFlex();
    beatWings(kind, wing, phase, power, x);
    return flexPoint(x, [wing.x + wing.length, wing.y, 0]);
  };

  it('beats evenly either side, as far as its kind does, and with no jump as the beat comes round', () => {
    for (const kind of Object.keys(WING_STYLES) as Winged[]) {
      const ys = Array.from({ length: 40 }, (_, k) => tip(kind, k / 40)[1]);
      expect(Math.max(...ys) - Math.min(...ys), kind).toBeGreaterThan(0.03);
      expect(tip(kind, 0)[1]).toBeCloseTo(tip(kind, 1)[1], 6);
      for (let k = 1; k < 40; k++)
        expect(Math.abs(ys[k]! - ys[k - 1]!), kind).toBeLessThan((Math.max(...ys) - Math.min(...ys)) * 0.2);
      // Gliding, it is still.
      expect(tip(kind, 0.1, 0)).toEqual(tip(kind, 0.7, 0));
    }
  });

  it('spreads the wing on the way down and draws it in on the way up', () => {
    for (const kind of ['goose', 'rook', 'owl', 'stork'] as const)
      expect(tip(kind, 0.25)[0], kind).toBeGreaterThan(tip(kind, 0.75)[0]);
  });
});
