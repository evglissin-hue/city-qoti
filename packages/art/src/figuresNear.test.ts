// P6G: the residents' near level is the full figure at a finer make: the same rig and paint, the
// same silhouette, the same pose, and small details that grow from inside it.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { animalArt } from './kits/animals';
import { DOG_VARIANTS, dogArt, WOLF_VARIANTS, wolfArt, type DogArt } from './kits/dogs';
import { wildArt } from './kits/wildlife';
import { EXTRA_KINDS, extraGeometry, residentGeometry, SPECIES_IDS } from './kits/residents';
import { GROW, RIG, RIG_PIVOTS, refine, rigidLimb, type Rig } from './rig';

const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;
/** P11G: a dog as drawn on jointed legs: the body, head, ears and tail, two of each upper and four lowers. */
const jointedTris = (a: DogArt): number => {
  const l = a.quad.limbs;
  return (
    tris(a.body) +
    tris(a.head) +
    (a.ears ? tris(a.ears) : 0) +
    tris(a.tail) +
    2 * tris(l.upperFore) +
    2 * tris(l.upperHind) +
    4 * tris(l.lower)
  );
};

/**
 * Bounds of the vertices of one rig group, the group turned by `ax` (about x) and `az` about its pivot.
 * P9E0: a limb is the whole limb, the parts below its joint (unbent) with it.
 */
function bounds(g: BufferGeometry, rig: number | null, ax = 0, az = 0, grown = true): number[] {
  const pos = g.getAttribute('position');
  const rg = g.getAttribute('rig');
  const grow = g.getAttribute('grow');
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.count; i++) {
    const limb = rigidLimb(rg.getX(i) as Rig);
    if (rig !== null && limb !== rig) continue;
    if (!grown && grow && grow.getW(i) > 0) continue;
    const pv = RIG_PIVOTS[limb];
    let x = pos.getX(i) - pv[0];
    let y = pos.getY(i) - pv[1];
    let z = pos.getZ(i) - pv[2];
    [y, z] = [y * Math.cos(ax) - z * Math.sin(ax), y * Math.sin(ax) + z * Math.cos(ax)];
    [x, y] = [x * Math.cos(az) - y * Math.sin(az), x * Math.sin(az) + y * Math.cos(az)];
    const p = [x + pv[0], y + pv[1], z + pv[2]];
    for (let c = 0; c < 3; c++) {
      b[c] = Math.min(b[c]!, p[c]!);
      b[c + 3] = Math.max(b[c + 3]!, p[c]!);
    }
  }
  return b;
}

describe('the residents near level', () => {
  it('refines a profile through its own points', () => {
    const rows = [
      [0, 0],
      [1, 2],
      [2, 2],
      [3, 0],
    ];
    const fine = refine(rows, 2, [1], (r) => r[1] === 0);
    expect(fine.length).toBe(7);
    for (let i = 0; i < rows.length; i++) expect(fine[i * 2]).toEqual(rows[i]);
    for (const r of fine) expect(r[1]).toBeGreaterThanOrEqual(0);
  });

  for (const sp of SPECIES_IDS) {
    it(`${sp}: every vertex weighted and painted, details grown from inside`, () => {
      const g = residentGeometry(sp, 'near');
      const pos = g.getAttribute('position');
      const rg = g.getAttribute('rig');
      const paint = g.getAttribute('paint');
      const grow = g.getAttribute('grow');
      expect(grow, 'grow attribute').toBeTruthy();
      expect(rg.count).toBe(pos.count);
      expect(paint.count).toBe(pos.count);
      const groups = new Set<number>(Object.values(RIG));
      const whole = bounds(g, null, 0, 0, false);
      let details = 0;
      let lids = 0;
      for (let i = 0; i < pos.count; i++) {
        expect(groups.has(rg.getX(i))).toBe(true);
        expect(paint.getX(i)).toBeGreaterThanOrEqual(0);
        expect(paint.getX(i)).toBeLessThanOrEqual(3);
        const mode = grow.getW(i);
        if (mode === GROW.none) {
          expect(grow.getX(i)).toBe(pos.getX(i));
          expect(grow.getY(i)).toBe(pos.getY(i));
          expect(grow.getZ(i)).toBe(pos.getZ(i));
          continue;
        }
        if (mode === GROW.blink) {
          lids++;
          expect(rg.getX(i)).toBe(RIG.lid);
        } else details++;
        // Where a detail grows from lies within the figure (a hair's breadth of tolerance).
        const at = [grow.getX(i), grow.getY(i), grow.getZ(i)];
        for (let c = 0; c < 3; c++) {
          expect(at[c]!).toBeGreaterThan(whole[c]! - 0.004);
          expect(at[c]!).toBeLessThan(whole[c + 3]! + 0.004);
        }
      }
      expect(details).toBeGreaterThan(100);
      expect(lids).toBeGreaterThan(0);
      // The other levels carry no grow attribute, so their program and buffers are untouched.
      expect(residentGeometry(sp, 'full').getAttribute('grow')).toBeUndefined();
    });

    it(`${sp}: the full level's silhouette, group by group, and its poses`, () => {
      const full = residentGeometry(sp, 'full');
      const near = residentGeometry(sp, 'near');
      const size = (b: number[]): number => Math.max(b[3]! - b[0]!, b[4]! - b[1]!, b[5]! - b[2]!);
      // The whole figure before its details grow: within 3% of the full figure's size. With them
      // grown (a hedgehog's tufts and a fox's cheeks stand a little proud): within 5%.
      for (const grown of [false, true]) {
        const a = bounds(full, null);
        const b = bounds(near, null, 0, 0, grown);
        for (let c = 0; c < 6; c++)
          expect(Math.abs(a[c]! - b[c]!), `bound ${c}`).toBeLessThan(size(a) * (grown ? 0.05 : 0.03));
      }
      // Each limb, the head, the ears and the tail: the same vertices' reach at rest, waving (the
      // arm up and out) and sitting (the legs forward), so a pose reads the same at both levels.
      const poses: [number, number, number][] = [
        [RIG.armL, 0, 0],
        [RIG.armR, -0.25, -2.45],
        [RIG.armR, -1.3, 0],
        [RIG.legL, -1.25, 0],
        [RIG.legR, 0.62, 0],
        [RIG.head, 0.22, 0],
        [RIG.ears, -0.35, 0],
        [RIG.tail, 0, 0],
        [RIG.none, 0, 0],
      ];
      for (const [rig, ax, az] of poses) {
        const a = bounds(full, rig, ax, az);
        const b = bounds(near, rig, ax, az);
        // P9E: a person has no tail, and only a plait rides the ears' group: a group the full level
        // lacks, the near one lacks too.
        if (!Number.isFinite(a[0]!)) {
          expect(Number.isFinite(b[0]!), `rig ${rig} only at the near level`).toBe(false);
          continue;
        }
        // A coarse ring is inscribed in its round, so a small round part (a tail) gains a few millimeters.
        const tol = Math.max(0.009, size(a) * 0.06);
        for (let c = 0; c < 6; c++)
          expect(Math.abs(a[c]! - b[c]!), `rig ${rig} bound ${c}`).toBeLessThan(tol);
      }
    });

    it(`${sp}: within the triangle budgets`, () => {
      expect(tris(residentGeometry(sp, 'full'))).toBeLessThan(900);
      expect(tris(residentGeometry(sp, 'near'))).toBeLessThan(5400);
      expect(tris(residentGeometry(sp, 'near'))).toBeGreaterThan(tris(residentGeometry(sp, 'full')) * 2);
    });
  }

  it('clothes at the near level keep their rig and stay within budget', () => {
    for (const kind of EXTRA_KINDS) {
      const full = extraGeometry(kind, 'full');
      const near = extraGeometry(kind, 'near');
      expect(tris(near), kind).toBeLessThanOrEqual(1200);
      expect(tris(near), kind).toBeGreaterThanOrEqual(tris(full));
      const groups = (g: BufferGeometry): number[] => {
        const rg = g.getAttribute('rig');
        const s = new Set<number>();
        for (let i = 0; i < rg.count; i++) s.add(rg.getX(i));
        return [...s].sort();
      };
      // A blinking lid aside, the near piece moves with the same parts of the body.
      expect(
        groups(near).filter((r) => r !== RIG.lid),
        kind,
      ).toEqual(groups(full));
      const a = bounds(full, null);
      const b = bounds(near, null, 0, 0, false);
      const size = Math.max(a[3]! - a[0]!, a[4]! - a[1]!, a[5]! - a[2]!);
      for (let c = 0; c < 6; c++)
        expect(Math.abs(a[c]! - b[c]!), `${kind} bound ${c}`).toBeLessThan(size * 0.06 + 0.003);
    }
  });
});

describe('the animals near make', () => {
  const box = (g: BufferGeometry): number[] => {
    g.computeBoundingBox();
    const b = g.boundingBox!;
    return [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
  };
  const same = (a: BufferGeometry, b: BufferGeometry, what: string): void => {
    const [x, y] = [box(a), box(b)];
    const size = Math.max(x[3]! - x[0]!, x[4]! - x[1]!, x[5]! - x[2]!);
    for (let c = 0; c < 6; c++)
      expect(Math.abs(x[c]! - y[c]!), `${what} bound ${c}`).toBeLessThan(size * 0.08 + 0.004);
  };

  it('sheep, cows and ponies: the far make finer, posed about the same pivots', () => {
    for (const kind of ['sheep', 'cow', 'pony'] as const)
      for (let v = 0; v < 3; v++) {
        const far = animalArt(kind, v, 'far');
        const near = animalArt(kind, v, 'near');
        expect(near.hips).toEqual(far.hips);
        expect(near.neck).toEqual(far.neck);
        expect(near.stride).toBe(far.stride);
        same(far.body, near.body, `${kind} body`);
        same(far.head, near.head, `${kind} head`);
        same(far.leg, near.leg, `${kind} leg`);
        // The far make is about as heavy as the blobs it replaced (a sheep was 344, a cow 664).
        const farTris = tris(far.body) + tris(far.head) + 4 * tris(far.leg);
        expect(farTris, `${kind} far`).toBeLessThanOrEqual({ sheep: 360, cow: 664, pony: 620 }[kind]);
        const nearTris = tris(near.body) + tris(near.head) + 4 * tris(near.leg);
        expect(nearTris, `${kind} near`).toBeLessThan(3200);
        expect(nearTris).toBeGreaterThan(farTris * 2);
        // The kit material's attributes, smooth normals of unit length.
        for (const g of [near.body, near.head, near.leg]) {
          for (const name of ['position', 'normal', 'color', 'glow', 'surface'])
            expect(g.getAttribute(name)).toBeTruthy();
          const n = g.getAttribute('normal');
          for (let i = 0; i < n.count; i += 7)
            expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 2);
        }
      }
  });

  it('P11H: the jointed legs (kits/limbs.ts), on the same bones at both makes, within the budget', () => {
    for (const kind of ['sheep'] as const)
      for (let v = 0; v < 3; v++) {
        const far = animalArt(kind, v, 'far');
        const near = animalArt(kind, v, 'near');
        const fq = far.quad!;
        const nq = near.quad!;
        expect(nq.legs).toEqual(fq.legs);
        // Far: one upper for all four legs (one pool fewer); near: a foreleg's and a hind leg's.
        expect(fq.limbs.upperHind).toBe(fq.limbs.upperFore);
        expect(nq.limbs.upperHind).not.toBe(nq.limbs.upperFore);
        same(fq.limbs.lower, nq.limbs.lower, `${kind} lower`);
        same(fq.limbs.upperFore, nq.limbs.upperFore, `${kind} upper`);
        const legs = (q: typeof fq, near: boolean): number =>
          2 * tris(q.limbs.upperFore) +
          2 * tris(near ? q.limbs.upperHind : q.limbs.upperFore) +
          4 * tris(q.limbs.lower);
        // The brief's caps: far at most 1.4 times the old (sheep 360: 504), near 4,200. Measured: sheep
        // far 478 (body 90, head 100, legs 288), near 3,336 (body 560, head 920, legs 1,856).
        const farTris = tris(far.body) + tris(far.head) + legs(fq, false);
        expect(farTris, `${kind} far jointed`).toBeLessThanOrEqual({ sheep: 504 }[kind]);
        expect(tris(far.body) + tris(far.head) + 4 * tris(fq.limbs.whole)).toBeLessThan(farTris);
        expect(
          tris(near.body) + tris(near.head) + legs(nq, true),
          `${kind} near jointed`,
        ).toBeLessThanOrEqual(4200);
        for (const g of [nq.limbs.upperFore, nq.limbs.upperHind, nq.limbs.lower, fq.limbs.whole])
          for (const name of ['position', 'normal', 'color', 'glow', 'surface'])
            expect(g.getAttribute(name)).toBeTruthy();
        // Each part hangs from its pivot: the lower's sole at its bone's end, on the ground.
        nq.limbs.lower.computeBoundingBox();
        expect(nq.limbs.lower.boundingBox!.min.y).toBeCloseTo(-nq.limbs.built.lower, 3);
      }
  });

  it('dogs: every breed and coat at both makes, the tail on its root', () => {
    for (let v = 0; v < DOG_VARIANTS; v++) {
      const far = dogArt(v, 'far');
      const near = dogArt(v, 'near');
      expect(near.hips).toEqual(far.hips);
      expect(near.neck).toEqual(far.neck);
      expect(near.tailRoot).toEqual(far.tailRoot);
      expect(near.breed).toBe(far.breed);
      same(far.body, near.body, 'dog body');
      same(far.head, near.head, 'dog head');
      same(far.tail, near.tail, 'dog tail');
      const farTris = tris(far.body) + tris(far.head) + tris(far.tail) + 4 * tris(far.leg);
      // A dog was 420; P11G measured 430 to 448 on one-piece legs.
      expect(farTris).toBeLessThanOrEqual(460);
      // P11G: on jointed legs, measured 542 to 560 far and 3,416 to 3,598 near; the brief's caps.
      expect(jointedTris(far)).toBeLessThanOrEqual(600);
      expect(jointedTris(near)).toBeLessThanOrEqual(3600);
      expect(far.ears).toBeNull();
      expect(near.ears).not.toBeNull();
      expect(near.quad.legs).toEqual(far.quad.legs);
    }
  });

  it("the wolf: on the dog's bones, longer in the leg, within the dog's caps", () => {
    for (let v = 0; v < WOLF_VARIANTS; v++) {
      const far = wolfArt(v, 'far');
      const near = wolfArt(v, 'near');
      expect(far.breed).toBe(4);
      expect(jointedTris(far)).toBeLessThanOrEqual(600);
      expect(jointedTris(near)).toBeLessThanOrEqual(3600);
      expect(far.hips[0]![1]).toBeGreaterThan(dogArt(6, 'far').hips[0]![1]);
    }
  });
});

describe('the wildlife near make', () => {
  it('deer, rabbit, fox and heron: two makes about the same pivots; the starling one', () => {
    for (const kind of ['deer', 'rabbit', 'fox', 'heron'] as const) {
      const far = wildArt(kind, 'far');
      const near = wildArt(kind, 'near');
      expect(near.hips).toEqual(far.hips);
      expect(near.neck).toEqual(far.neck);
      expect(near.shoulder).toEqual(far.shoulder);
      expect(near.stride).toBe(far.stride);
      expect(!!near.head).toBe(!!far.head);
      expect(!!near.leg).toBe(!!far.leg);
      expect(!!near.wing).toBe(!!far.wing);
      const count = (a: typeof far): number =>
        tris(a.body) +
        (a.head ? tris(a.head) : 0) +
        (a.leg ? 4 * tris(a.leg) : 0) +
        (a.wing ? 2 * tris(a.wing) : 0);
      expect(count(far), `${kind} far`).toBeLessThan(520);
      expect(count(near), `${kind} near`).toBeLessThan(3000);
      expect(count(near)).toBeGreaterThan(count(far) * 2);
      far.body.computeBoundingBox();
      near.body.computeBoundingBox();
      expect(near.body.boundingBox!.min.y).toBeGreaterThan(-0.01);
      expect(Math.abs(near.body.boundingBox!.max.y - far.body.boundingBox!.max.y)).toBeLessThan(0.02);
    }
    expect(wildArt('starling', 'near')).toBe(wildArt('starling', 'far'));
  });
});
