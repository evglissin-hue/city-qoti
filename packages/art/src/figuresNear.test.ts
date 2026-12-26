// The residents' near level is the full figure at a finer make: the same rig and paint, the
// same silhouette, the same pose, and small details that grow from inside it.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { animalArt, standingAnimal } from './kits/animals';
import { DOG_VARIANTS, dogArt, dogTrunk, WOLF_VARIANTS, wolfArt, type DogArt } from './kits/dogs';
import { Matrix4 } from 'three';
import { newQuadPose, quadGait, quadRest, quadStride } from './quadGait';
import {
  deerGraze,
  heronFly,
  heronStand,
  newDeerLook,
  newFoxLook,
  newWildFrame,
  poseDeer,
  poseFox,
  poseHeron,
  poseRabbit,
  rabbitHop,
  rabbitMiss,
  rabbitRest,
  type WildFrame,
} from './kits/wildMotion';
import { RABBIT_COATS, wildArt, type WildKind } from './kits/wildlife';
import { EXTRA_KINDS, extraGeometry, residentGeometry, SPECIES_IDS } from './kits/residents';
import { GROW, RIG, RIG_PIVOTS, refine, rigGroup, rigidLimb, type Rig } from './rig';

const tris = (g?: BufferGeometry): number => (g ? g.getAttribute('position').count / 3 : 0);
/** A dog as drawn on jointed legs: the body, head, ears and tail, two of each upper and four lowers (near, the hind ones their own). */
const jointedTris = (a: DogArt): number => {
  const l = a.quad.limbs;
  return (
    tris(a.body) +
    tris(a.head) +
    (a.ears ? tris(a.ears) : 0) +
    tris(a.tail) +
    2 * tris(l.upperFore) +
    2 * tris(l.upperHind) +
    2 * tris(l.lower) +
    2 * tris(l.lowerHind ?? l.lower)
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
        // A joint's ring carries its share of the bend in its fraction (`ringValue`).
        expect(groups.has(rigGroup(rg.getX(i)))).toBe(true);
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
        // A person has no tail, and only a plait rides the ears' group: a group the full level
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
      // The finer figure (the caps: 1,400 and 6,976). Measured: full 1,264 to 1,340 by the head of hair, near
      // 6,588 to 6,964 (a stills' figure is made with its own beard or none, and its eyes and brows are pieces;
      // the game's body and worst head, with every switched part, are 1,380 and 6,976).
      expect(tris(residentGeometry(sp, 'full'))).toBeLessThanOrEqual(1400);
      expect(tris(residentGeometry(sp, 'near'))).toBeLessThanOrEqual(6976);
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
        // The tail is a part of its own at both makes, for it swings at both.
        same(far.body, near.body, `${kind} body`);
        same(far.tail!, near.tail!, `${kind} tail`);
        // (A cow's bell is hung on her only near.)
        if (kind !== 'cow') same(far.head, near.head, `${kind} head`);
        same(far.leg, near.leg, `${kind} leg`);
        // And standing on its legs it is as big near as it is far.
        same(standingAnimal(kind, v, 0, 'far'), standingAnimal(kind, v, 0, 'near'), `${kind} standing`);
        // The triangle budget is on the jointed legs (the next test); here only that the near
        // make is the finer one.
        const whole = (a: typeof far): number => tris(a.body) + tris(a.head) + tris(a.tail) + 4 * tris(a.leg);
        expect(whole(near), `${kind} near`).toBeGreaterThan(whole(far) * 2);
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

  it('the jointed legs (kits/limbs.ts), on the same bones at both makes, within the budget', () => {
    for (const kind of ['sheep', 'cow', 'pony'] as const)
      for (let v = 0; v < 3; v++) {
        const far = animalArt(kind, v, 'far');
        const near = animalArt(kind, v, 'near');
        const fq = far.quad!;
        const nq = near.quad!;
        expect(nq.legs).toEqual(fq.legs);
        // Far, one upper does for all four legs; near, a thigh is a thigh and a forearm a forearm.
        expect(fq.limbs.upperHind).toBe(fq.limbs.upperFore);
        expect(nq.limbs.upperHind).not.toBe(nq.limbs.upperFore);
        expect(near.tailRoot).toEqual(far.tailRoot);
        expect(!!near.tail && !!far.tail).toBe(true);
        same(fq.limbs.lower, nq.limbs.lower, `${kind} lower`);
        const legs = (q: typeof fq): number =>
          2 * tris(q.limbs.upperFore) + 2 * tris(q.limbs.upperHind) + 4 * tris(q.limbs.lower);
        // A beast on its jointed legs, its tail with it: 5,070 to 5,990 near and 800 to 870 far, forms with bones and
        // muscle under them (kits/form.ts). They took 1,600 near and 260 far as painted boards.
        const farTris = tris(far.body) + tris(far.head) + tris(far.tail) + legs(fq);
        expect(farTris, `${kind} far jointed`).toBeLessThanOrEqual(900);
        expect(tris(far.body) + tris(far.head) + 4 * tris(fq.limbs.whole)).toBeLessThan(farTris);
        expect(
          tris(near.body) + tris(near.head) + tris(near.tail) + legs(nq),
          `${kind} near jointed`,
        ).toBeLessThanOrEqual(6000);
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
      // Far off, its trunk in one piece on four whole legs: measured 520 to 647.
      expect(tris(dogTrunk(v)) + 4 * tris(far.leg)).toBeLessThanOrEqual(660);
      // Sculpted, with a coat of their own each (the caps are 800 far and 5,000 near): measured 634 to 797 far
      // and 4,192 to 4,717 near.
      expect(jointedTris(far)).toBeLessThanOrEqual(800);
      expect(jointedTris(near)).toBeLessThanOrEqual(5000);
      expect(far.ears).toBeNull();
      expect(near.ears).not.toBeNull();
      expect(near.quad.legs).toEqual(far.quad.legs);
    }
  });

  it('ears that stand have body from wherever one looks, and are never a wire on its head', () => {
    for (const [who, a] of [
      ['collie', dogArt(2, 'near')],
      ['wolf', wolfArt(0, 'near')],
    ] as const) {
      const p = a.ears!.getAttribute('position');
      a.ears!.computeBoundingBox();
      const { min, max } = a.ears!.boundingBox!;
      // The lower half of the left one: how broad it is, seen from each way round.
      const low: [number, number][] = [];
      for (let i = 0; i < p.count; i++)
        if (p.getX(i) > 0 && p.getY(i) < (min.y + max.y) / 2) low.push([p.getX(i), p.getZ(i)]);
      const broad = Array.from({ length: 18 }, (_, k) => {
        const [c, s] = [Math.cos((k * Math.PI) / 18), Math.sin((k * Math.PI) / 18)];
        const across = low.map(([x, z]) => x * c + z * s);
        return Math.max(...across) - Math.min(...across);
      });
      // Measured 0.68 (the collie) and 0.73 (the wolf); with the cup folded flat they were 0.20 and 0.30.
      expect(Math.min(...broad) / Math.max(...broad), who).toBeGreaterThan(0.5);
    }
  });

  it("the wolf: on the dog's bones, longer in the leg, within the dog's caps", () => {
    for (let v = 0; v < WOLF_VARIANTS; v++) {
      const far = wolfArt(v, 'far');
      const near = wolfArt(v, 'near');
      expect(far.breed).toBe(4);
      // Measured 724 far and 4,832 near.
      expect(jointedTris(far)).toBeLessThanOrEqual(800);
      expect(jointedTris(near)).toBeLessThanOrEqual(5000);
      expect(far.hips[0]![1]).toBeGreaterThan(dogArt(6, 'far').hips[0]![1]);
    }
  });
});

describe('the wildlife near make', () => {
  /** Each kind posed at rest, in motion and (the heron) in flight, the frames' parts drawn. */
  function posed(level: 'near' | 'far'): Map<WildKind, WildFrame[]> {
    const base = new Matrix4();
    const out = new Map<WildKind, WildFrame[]>();
    const frames = (n: number) => Array.from({ length: n }, newWildFrame);
    const r = frames(3);
    const rabbit = wildArt('rabbit', level);
    poseRabbit(rabbit, rabbitRest('sit', 1, 7), base, RABBIT_COATS[0]!, r[0]!);
    poseRabbit(rabbit, rabbitHop(0.4, 0.24, false), base, RABBIT_COATS[1]!, r[1]!);
    poseRabbit(rabbit, rabbitRest('wash', 2, 7), base, RABBIT_COATS[2]!, r[2]!);
    out.set('rabbit', r);
    const d = frames(2);
    const deer = wildArt('deer', level);
    const buck = newDeerLook();
    buck.antlers = 1;
    poseDeer(deer, quadRest(deer.legs!, 'stand'), base, buck, d[0]!);
    const fawn = newDeerLook();
    fawn.spots = true;
    poseDeer(
      deer,
      quadGait(deer.legs!, 'walk', 0.3, quadStride(deer.legs!, 'walk', 0.3), newQuadPose()),
      base,
      fawn,
      d[1]!,
    );
    out.set('deer', d);
    const f = frames(1);
    const fox = wildArt('fox', level);
    poseFox(
      fox,
      quadGait(fox.legs!, 'trot', 0.6, quadStride(fox.legs!, 'trot', 0.7), newQuadPose()),
      base,
      newFoxLook(),
      f[0]!,
    );
    out.set('fox', f);
    const h = frames(2);
    const heron = wildArt('heron', level);
    poseHeron(heron, heronStand(0, 1, 3), base, h[0]!);
    poseHeron(heron, heronFly(2), base, h[1]!, true);
    out.set('heron', h);
    return out;
  }

  const frameTris = (f: WildFrame): number => {
    let n = 0;
    for (let i = 0; i < f.n; i++) n += tris(f.geo[i]!);
    return n;
  };

  it('deer, rabbit, fox and heron: two makes about the same pivots, in budget; the starling one', () => {
    const near = posed('near');
    const far = posed('far');
    for (const kind of ['deer', 'rabbit', 'fox', 'heron'] as const) {
      const a = wildArt(kind, 'far');
      const b = wildArt(kind, 'near');
      expect(b.hips).toEqual(a.hips);
      expect(b.neck).toEqual(a.neck);
      expect(b.shoulder).toEqual(a.shoulder);
      expect(b.stride).toBe(a.stride);
      const farMost = Math.max(...far.get(kind)!.map(frameTris));
      const nearMost = Math.max(...near.get(kind)!.map(frameTris));
      // Budget (cycle-p17-livelier-folk-and-beasts.md): far under 900 an animal, near under 5,000.
      // Measured, the most of its poses: rabbit 832 / 4588, deer 834 (a buck) / 4868 (a spotted fawn),
      // fox 876 / 4236, heron 849 / 4437 (in flight, the wings out).
      expect(farMost, `${kind} far`).toBeLessThanOrEqual(900);
      expect(nearMost, `${kind} near`).toBeLessThanOrEqual(5000);
      expect(nearMost).toBeGreaterThan(farMost * 2);
      // (Each is built at its coat's grain, wildFrame.ts: read at life size.)
      const top = (g: BufferGeometry): number => {
        g.computeBoundingBox();
        return g.boundingBox!.max.y / ((g.userData.grain as number | undefined) ?? 1);
      };
      expect(Math.abs(top(b.body) - top(a.body)), kind).toBeLessThan(0.006);
    }
    expect(wildArt('starling', 'near')).toBe(wildArt('starling', 'far'));
  });

  it('the planted feet reach the ground: the rabbit at rest and hopping, the deer grazing', () => {
    const rabbit = wildArt('rabbit', 'near');
    const frame = newWildFrame();
    for (const what of ['sit', 'nibble', 'up', 'wash', 'freeze'] as const) {
      frame.n = 0;
      poseRabbit(rabbit, rabbitRest(what, 1.3, 5), new Matrix4(), RABBIT_COATS[0]!, frame);
      expect(rabbitMiss.value, what).toBeLessThan(0.002);
    }
    for (let ph = 0; ph < 1; ph += 0.05) {
      frame.n = 0;
      poseRabbit(rabbit, rabbitHop(ph, 0.24, false), new Matrix4(), RABBIT_COATS[0]!, frame);
      expect(rabbitMiss.value, `hop ${ph}`).toBeLessThan(0.002);
    }
    const deer = wildArt('deer', 'far');
    for (const down of [0, 0.5, 1])
      expect(deerGraze(deer.legs!, down, 2).miss, `graze ${down}`).toBeLessThan(0.002);
  });

  it('every kind out at once takes at most 21 instanced draws at one make', () => {
    for (const level of ['far', 'near'] as const) {
      const geos = new Set<BufferGeometry>([wildArt('starling', level).body]);
      for (const fs of posed(level).values())
        for (const f of fs) for (let i = 0; i < f.n; i++) geos.add(f.geo[i]!);
      // 18 at the far make; 21 near, where a deer's hind uppers and ears and a fox's shanks are parts of their own.
      // One stick serves every kind that has any (a buck's antlers, a fawn's spots, a fox's and a heron's legs).
      expect(geos.size, level).toBeLessThanOrEqual(level === 'far' ? 18 : 21);
    }
  });
});
