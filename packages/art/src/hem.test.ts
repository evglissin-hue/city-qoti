// A hem goes round the legs under it. The sums are the shader's own text (hem.ts), read back here and run, so what
// is tested is what is drawn: over the whole of a walk and up to a run, for every build and length, no leg is outside
// its skirt; seated the cloth lies on the lap and nothing of it flies off; and a garment over another stays over it.
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { SEAT_SINK } from './armPoses';
import {
  FIGURE_SHAPE,
  packShape,
  shapePoint,
  stockingRing,
  unpackShape,
  type FigureShape,
} from './figureShape';
import type { V3 } from './geometry';
import { FOLD, HEM, HEM_KIND, hemGlsl, SKIRT_BAND, skirtRing } from './hem';
import { bodyGeometry, extraGeometry, residentLook, type ExtraKind } from './kits/residents';
import { FIGURE, HEM_LINE, limbShare, PAINT, RIG, rigGroup, ringShare } from './rig';
import { legCycle, walkLeg, walkLegs, walkRun, walkSwing } from './walk';

interface V4 {
  x: number;
  y: number;
  z: number;
  w: number;
}
interface Hem {
  set(o: Record<string, unknown>): void;
  qHem(px: number, py: number, pz: number, x: number, y: number, z: number, wide: number, kind: number): V4;
  qHemWalk(ph: number, a: number, run: number, damp: number): V4;
}

/** The shader's text as JavaScript: the plain part of GLSL it keeps to (the test's own reading, nothing a player supplies). */
function readHem(): Hem {
  const js = hemGlsl()
    .replace(/^(?:float|vec\d) qHem\w+;$/gm, '')
    .replace(
      /^(?:float|vec\d) (\w+)\(([^)]*)\) \{/gm,
      (_all, name: string, args: string) => `function ${name}(${args.replace(/float /g, '')}) {`,
    )
    .replace(/\b(?:float|vec\d) (\w+) =/g, 'let $1 =')
    .replace(/\b(sin|cos|min|max|sqrt|abs|exp|log)\(/g, 'Math.$1(')
    .replace(/\bvec([34])\(/g, 'V$1(');
  expect(js).not.toMatch(/\b(?:float|vec\d)\b/);
  return new Function(`
    const V3 = (x, y, z) => ({ x, y, z });
    const V4 = (x, y, z, w) => ({ x, y, z, w });
    const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
    const mix = (a, b, t) => a + (b - a) * t;
    const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    let qHemL, qHemR, qHemUp, qHemSway, qHemWay, qHemThick, qHemSkirt, qHemFull, qHemOver;
    ${js}
    return {
      set(o) { ({ qHemL, qHemR, qHemUp, qHemSway, qHemWay, qHemThick, qHemSkirt, qHemFull, qHemOver } = o); },
      qHem, qHemWalk,
    };`)() as Hem;
}
const hem = readHem();

const v4 = (x = 0, y = 0, z = 0, w = 0): V4 => ({ x, y, z, w });
/** The two legs (the hip's turn, the knee's, about z, about y), their lifts, the swing and the way the cloth is laid. */
interface Pose {
  legs: readonly [V4, V4];
  up: readonly [number, number];
  sway: V4;
  way: V4;
}

/** A moment of a walk, as the rig has it (materials.ts, the leg's branch and the hem's). */
function walking(ph: number, stride: number, damp: number): Pose {
  const live = 1 - damp;
  const run = walkRun(stride);
  const legs = walkLegs();
  const swing = walkSwing(stride, legs) * live;
  const l = { ...walkLeg(legCycle(ph, 1), swing, live, run, legs) };
  const r = { ...walkLeg(legCycle(ph, -1), swing, live, run, legs) };
  return {
    legs: [v4(l.hip, l.knee), v4(r.hip, r.knee)],
    up: [l.lift, r.lift],
    sway: hem.qHemWalk(ph, live * (1 + stride), run, damp),
    way: v4(0, 0, -1, swing * Math.abs(Math.sin(ph - 0.75))),
  };
}
const seated = (hip: number, knee: number, az: number, ay: number, ground: number): Pose => ({
  legs: [v4(hip, knee, az, ay), v4(hip, knee, -az, -ay)],
  up: [0, 0],
  sway: v4(),
  way: v4(1, 0, ground),
});

/** On the grass with the legs folded to one side (1 the right), as the rig has it (`SEATED_LOW.side` and `.left`). */
const folded = (over: 1 | -1): Pose => {
  const leg = (side: 1 | -1): V4 =>
    side * over > 0 ? v4(-1, 2.1, over * -1.5, 0) : v4(-0.78, 2, over * -1.56, 0);
  return { legs: [leg(1), leg(-1)], up: [0, 0], sway: v4(), way: v4(3, 0, HEM.ground + SEAT_SINK) };
};

const turn = (a: number, b: number, t: number): [number, number] => [
  a * Math.cos(t) - b * Math.sin(t),
  a * Math.sin(t) + b * Math.cos(t),
];

/** A point of a leg (not its shoe) where the pose has it. */
function legPoint(p: V3, rig: number, shape: FigureShape, pose: Pose): V3 {
  const side = p[0] < 0 ? -1 : 1;
  const leg = pose.legs[side > 0 ? 0 : 1];
  const share = limbShare(rig);
  let [x, y, z] = shapePoint(shape, p, rig as never, share, false, false, true);
  const hx = side * (FIGURE.hipX + FIGURE_SHAPE.leg * shape.hips);
  [y, z] = turn(y - FIGURE.knee, z, leg.y * ringShare(rig));
  [y, z] = turn(y + FIGURE.knee - FIGURE.hipY, z, leg.x * share);
  [x, y] = turn(x - hx, y, leg.z * share);
  const [z2, x2] = turn(z, x, leg.w * share);
  return [x2 + hx, y + FIGURE.hipY + pose.up[side > 0 ? 0 : 1], z2];
}

/** A point of a garment where the pose has it. */
function clothPoint(p: V3, rig: number, shape: FigureShape, pose: Pose, over: number = HEM.over.near): V3 {
  const q = shapePoint(shape, p, RIG.none);
  if (rigGroup(rig) !== RIG.tail || p[1] >= HEM_LINE) return q;
  hem.set({
    qHemL: pose.legs[0],
    qHemR: pose.legs[1],
    qHemUp: { x: pose.up[0], y: pose.up[1] },
    qHemSway: pose.sway,
    qHemWay: pose.way,
    qHemThick:
      (1 + FIGURE_SHAPE.legThick * shape.limbs + 0.06 * shape.hips) * (shape.skirt ? HEM.stocking : 1),
    qHemSkirt: shape.skirt ?? 0,
    // (As narrow a skirt as anybody has.)
    qHemFull: -0.1,
    // (The near level's, or what is asked; materials.ts says it.)
    qHemOver: over,
  });
  const o = hem.qHem(q[0], q[1], q[2], p[0], p[1], p[2], FIGURE_SHAPE.leg * shape.hips, rig - RIG.tail);
  return [o.x, o.y, o.z];
}

interface Vert {
  p: V3;
  rig: number;
}
/** A geometry's vertices, and a leg's own (each place once). */
function vertices(g: BufferGeometry): Vert[] {
  const pos = g.getAttribute('position');
  const rig = g.getAttribute('rig');
  return Array.from({ length: pos.count }, (_, i) => ({
    p: [pos.getX(i), pos.getY(i), pos.getZ(i)] as V3,
    rig: rig.getX(i),
  }));
}
function legs(level: 'full' | 'near'): Vert[] {
  const g = bodyGeometry(level);
  const paint = g.getAttribute('paint');
  const of: number[] = [RIG.legL, RIG.legR, RIG.kneeL, RIG.kneeR, RIG.shinL, RIG.shinR];
  const seen = new Set<string>();
  return vertices(g).filter((v, i) => {
    // (What is inside the seat is not a leg's skin, and a shoe is out of the hem.)
    if (paint.getX(i) !== PAINT.furLight || !of.includes(rigGroup(v.rig)) || v.p[1] > 0.1275) return false;
    const key = v.p.map((x) => x.toFixed(4)).join();
    return !seen.has(key) && !!seen.add(key);
  });
}

/** How far along a level ray (from `o` toward `d`) it first meets a triangle of the cloth; infinity when it does not. */
function meets(cloth: readonly V3[], o: V3, d: readonly [number, number]): number {
  let first = Infinity;
  for (let t = 0; t < cloth.length; t += 3) {
    const [a, b, c] = [cloth[t]!, cloth[t + 1]!, cloth[t + 2]!];
    if ((a[1] < o[1] && b[1] < o[1] && c[1] < o[1]) || (a[1] > o[1] && b[1] > o[1] && c[1] > o[1])) continue;
    // Where the triangle crosses the ray's height, a stretch of line; and where the ray crosses that.
    const at: [number, number][] = [];
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      if (p[1] < o[1] === q[1] < o[1]) continue;
      const k = (o[1] - p[1]) / (q[1] - p[1]);
      at.push([p[0] + (q[0] - p[0]) * k - o[0], p[2] + (q[2] - p[2]) * k - o[2]]);
    }
    if (at.length < 2) continue;
    const [m, n] = at as [[number, number], [number, number]];
    const [um, un] = [m[0] * d[1] - m[1] * d[0], n[0] * d[1] - n[1] * d[0]];
    if (um < 0 === un < 0) continue;
    const k = um / (um - un);
    const along = (m[0] + (n[0] - m[0]) * k) * d[0] + (m[1] + (n[1] - m[1]) * k) * d[1];
    if (along > 0) first = Math.min(first, along);
  }
  return first;
}

const person = (over: Partial<FigureShape>): FigureShape => ({
  shoulders: -0.5,
  waist: -0.2,
  hips: 0.4,
  limbs: -0.3,
  bust: 0.5,
  belly: 0.1,
  skirt: 2,
  ...over,
});
const WEARERS: [string, FigureShape][] = [
  ['somebody slight, to the shin', person({ hips: 0, limbs: -0.8, waist: -0.7 })],
  ['somebody stout, to the shoe', person({ hips: 1, limbs: 0.3, waist: 0.6, belly: 0.9, skirt: 3 })],
  ['a girl, to the knee', person({ hips: -0.6, limbs: 0, waist: 0.3, bust: 0, skirt: 1 })],
];

describe('a skirt round the legs', () => {
  const skirts = {
    near: vertices(extraGeometry('skirt', 'near')),
    full: vertices(extraGeometry('skirt', 'full')),
  };
  const skin = { near: legs('near'), full: legs('full') };

  for (const level of ['near', 'full'] as const)
    it(`${level}: no leg comes through it, over the whole of a walk, at every stride up to a run`, () => {
      expect(skin[level].length).toBeGreaterThan(80);
      let covered = 0;
      const out: string[] = [];
      for (const [who, shape] of WEARERS) {
        const foot = FIGURE.hipY - (FIGURE.hipY - HEM.foot) * HEM.long[shape.skirt! - 1]!;
        for (const [stride, damp] of [
          [-0.25, 0],
          [0, 0],
          [0, 0.5],
          [0.3, 0],
          [0.6, 0],
        ] as const)
          for (let k = 0; k < 16; k++) {
            const pose = walking((k / 16) * Math.PI * 2, stride, damp);
            const cloth = skirts[level].map((v) => clothPoint(v.p, v.rig, shape, pose));
            for (const v of skin[level]) {
              if (v.p[1] < foot) continue;
              const q = legPoint(v.p, v.rig, shape, pose);
              const far = Math.hypot(q[0], q[2]) || 1;
              const d = [q[0] / far, q[2] / far] as const;
              // Within the cloth, there is cloth further out; and below the hem (it rises on a knee) there is none at all.
              if (meets(cloth, q, d) < Infinity) covered++;
              else if (meets(cloth, [0, q[1], 0], d) < far - 0.0002)
                out.push(
                  `${who}: stride ${stride} damp ${damp} at ${k}/16, ${v.p.map((x) => x.toFixed(3)).join(' ')}`,
                );
            }
          }
      }
      expect(out.slice(0, 12)).toEqual([]);
      expect(covered).toBeGreaterThan(5000);
    });

  it('does not stretch like rubber: what the legs take before and behind comes in at the sides', () => {
    // The way round it at each height, against the way round it standing still, folds and all.
    const [, shape] = WEARERS[0]!;
    const rows = new Map<string, Vert[]>();
    for (const v of skirts.near) {
      if (rigGroup(v.rig) !== RIG.tail) continue;
      // (The hem's own ring is waved, so a row is found by its columns' order and not by its height alone.)
      const key = Math.round(v.p[1] * 250).toString();
      rows.set(key, [...(rows.get(key) ?? []), v]);
    }
    const around = (vs: Vert[], pose: Pose): number => {
      const ring = [...new Map(vs.map((v) => [Math.atan2(v.p[0], v.p[2]).toFixed(3), v])).entries()]
        .sort((a, b) => Number(a[0]) - Number(b[0]))
        .map(([, v]) => clothPoint(v.p, v.rig, shape, pose));
      return ring.reduce((sum, p, i) => {
        const q = ring[(i + 1) % ring.length]!;
        return sum + Math.hypot(q[0] - p[0], q[2] - p[2]);
      }, 0);
    };
    let most = 0;
    for (const vs of rows.values()) {
      if (new Set(vs.map((v) => v.p[0].toFixed(4))).size < 24) continue;
      const still = around(vs, walking(0, 0, 1));
      for (let k = 0; k < 16; k++)
        most = Math.max(most, around(vs, walking((k / 16) * Math.PI * 2, 0, 0)) / still);
    }
    expect(most).toBeGreaterThan(1.02);
    expect(most).toBeLessThan(1.3);
  });

  it('comes after the hips and settles: a stopped walk leaves it hanging as it was made', () => {
    const [, shape] = WEARERS[0]!;
    const low = skirts.near.filter((v) => rigGroup(v.rig) === RIG.tail && v.p[1] < 0.045);
    const middle = (pose: Pose): [number, number] => {
      const at = low.map((v) => clothPoint(v.p, v.rig, shape, pose));
      return [at.reduce((s, p) => s + p[0], 0) / at.length, at.reduce((s, p) => s + p[2], 0) / at.length];
    };
    const still = middle(walking(0, 0, 1));
    // Side to side through a stride, a beat after the hips (which are over the right foot at half a turn).
    const side = Array.from(
      { length: 16 },
      (_, k) => middle(walking((k / 16) * Math.PI * 2, 0, 0))[0] - still[0],
    );
    const right = side.indexOf(Math.max(...side)) / 16;
    expect(Math.max(...side)).toBeGreaterThan(0.002);
    expect(right).toBeGreaterThan(0.5);
    expect(right).toBeLessThan(0.7);
    // And with the walk all but gone it is all but still.
    const last = middle(walking(1.2, 0, 0.98));
    expect(Math.hypot(last[0] - still[0], last[1] - still[1])).toBeLessThan(0.0012);
  });
});

describe('a skirt on somebody seated', () => {
  const skirt = vertices(extraGeometry('skirt', 'near'));
  for (const [name, pose, hold] of [
    ['on a bench', seated(-1.51, 1.54, 0.03, 0, -1), 0.055],
    ['on the grass, the knees up', seated(-2.17, 1.56, 0.08, 0, HEM.ground), 0.08],
    ['on the grass, the legs out', seated(-1.5, 0.1, 0.06, 0.05, HEM.ground), 0.075],
  ] as const)
    it(`${name}: lies on the lap, and nothing of it flies off`, () => {
      for (const [who, shape] of WEARERS) {
        const at = skirt.map((v) => clothPoint(v.p, v.rig, shape, pose));
        const knee = legPoint([FIGURE.hipX, FIGURE.knee, 0.01], RIG.legL, shape, pose);
        for (const p of at) {
          expect(p.every(Number.isFinite), who).toBe(true);
          // Not over the belly nor beyond the knees by more than cloth is thick there, nor wider than it can lie.
          expect(p[1], who).toBeLessThan(Math.max(0.172, knee[1] + 0.026));
          expect(p[2], who).toBeLessThan(Math.max(knee[2] + 0.042, name.includes('out') ? 0.12 : 0));
          // (Up over the knees it falls to the grass well out to the sides: measured 0.075.)
          expect(Math.abs(p[0]), who).toBeLessThan(hold);
          if (pose.way.z > 0) expect(p[1], who).toBeGreaterThan(HEM.ground - 1e-6);
        }
        // And no thread of it is torn long: the longest side of a triangle (where it goes under the seat) is 0.043.
        for (let t = 0; t < at.length; t += 3)
          for (const [i, j] of [
            [0, 1],
            [1, 2],
            [2, 0],
          ] as const) {
            const [p, q] = [at[t + i]!, at[t + j]!];
            expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), who).toBeLessThan(0.05);
          }
      }
    });
});

/** How high a cloth lies at a place seen from above; -Infinity where there is none. */
function heightOver(cloth: readonly V3[], x: number, z: number): number {
  let top = -Infinity;
  for (let t = 0; t < cloth.length; t += 3) {
    const [a, b, c] = [cloth[t]!, cloth[t + 1]!, cloth[t + 2]!];
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-12) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    if (u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top, u * a[1] + v * b[1] + (1 - u - v) * c[1]);
  }
  return top;
}

describe('a skirt spread on the grass', () => {
  const ground = HEM.ground + SEAT_SINK;
  for (const over of [1, -1] as const)
    for (const level of ['near', 'full'] as const)
      it(`${level}, the legs to the ${over > 0 ? 'right' : 'left'}: lies over them and on the grass, and an apron over it`, () => {
        const pose = folded(over);
        const skirt = vertices(extraGeometry('skirt', level));
        const apron = vertices(extraGeometry('apron', level));
        const skin = legs(level);
        for (const [who, shape] of WEARERS) {
          const cloth = skirt.map((v) => clothPoint(v.p, v.rig, shape, pose));
          for (const p of cloth) {
            expect(p.every(Number.isFinite), who).toBe(true);
            // It goes nowhere but down and out: no higher than her waist, a hand past her knees at the most.
            expect(p[1], who).toBeLessThan(0.1705);
            expect(Math.hypot(p[0], p[2]), who).toBeLessThan(0.115);
          }
          const hem = cloth.filter((_, i) => skirt[i]!.p[1] < 0.12 && rigGroup(skirt[i]!.rig) === RIG.tail);
          for (const p of hem) expect(p[1], who).toBeGreaterThan(ground - 1e-6);
          // It is wide: most of the way round it lies on the grass well outside her hips.
          expect(Math.max(...hem.map((p) => p[0])) - Math.min(...hem.map((p) => p[0])), who).toBeGreaterThan(
            0.11,
          );
          let covered = 0;
          for (const v of skin) {
            const q = legPoint(v.p, v.rig, shape, pose);
            const top = heightOver(cloth, q[0], q[2]);
            if (top === -Infinity || q[1] < ground) continue;
            covered++;
            expect(q[1] - top, `${who} at ${v.p.map((x) => x.toFixed(3)).join(' ')}`).toBeLessThan(0.0004);
          }
          expect(covered, who).toBeGreaterThan(level === 'near' ? 60 : 24);
          // And what is worn over it is over it, but for a thread at a fold's edge.
          let n = 0;
          let under = 0;
          for (const v of apron) {
            if (rigGroup(v.rig) !== RIG.tail || v.p[1] > 0.14) continue;
            const p = clothPoint(v.p, v.rig, shape, pose, HEM.over[level]);
            n++;
            if (heightOver(cloth, p[0], p[2]) > p[1] + 0.0002) under++;
          }
          expect(n, who).toBeGreaterThan(40);
          expect(under / n, who).toBeLessThan(0.02);
        }
      });
});

describe('what hangs over a skirt', () => {
  it('stays over it: an apron over the front of it and a coat all round, standing, walking and seated', () => {
    const shape = person({});
    const skirt = vertices(extraGeometry('skirt', 'near'));
    for (const kind of ['apron', 'coat'] as const) {
      const over = vertices(extraGeometry(kind, 'near')).filter(
        (v) => rigGroup(v.rig) === RIG.tail && v.p[1] < 0.14 && v.p[2] > (kind === 'apron' ? 0.012 : -1),
      );
      // (Not a coat's lining, which lies against what is under it.)
      const outer = over.filter((v) => {
        const [rx, zf, zb] = skirtRing(v.p[1]);
        return Math.hypot(v.p[0] / rx, v.p[2] / (v.p[2] > 0 ? zf : zb)) > 1.06;
      });
      expect(outer.length, kind).toBeGreaterThan(100);
      let under = 0;
      let n = 0;
      for (let k = 0; k < 8; k++) {
        const pose = walking((k / 8) * Math.PI * 2, 0, 0);
        const cloth = skirt.map((v) => clothPoint(v.p, v.rig, shape, pose));
        for (const v of outer) {
          const p = clothPoint(v.p, v.rig, shape, pose);
          const far = Math.hypot(p[0], p[2]);
          n++;
          if (meets(cloth, p, [p[0] / far, p[2] / far]) < 0.02) under++;
        }
      }
      // A corner here and there may touch; the garment as a whole does not go in.
      expect(under / n, kind).toBeLessThan(0.02);
    }
  });

  it('is taken in where there is no skirt under it', () => {
    const pose = walking(0, 0, 1);
    const deep = (kind: ExtraKind, skirt: number): number => {
      const zs = vertices(extraGeometry(kind, 'near'))
        .filter((v) => rigGroup(v.rig) === RIG.tail && v.p[1] < 0.11)
        .map((v) => clothPoint(v.p, v.rig, person({ skirt }), pose)[2]);
      return Math.max(...zs) - Math.min(...zs);
    };
    expect(deep('coat', 0)).toBeLessThan(deep('coat', 2) * 0.9);
  });
});

describe('what a build says of a skirt', () => {
  it('is packed in the two bits a float has left, and read back', () => {
    for (const skirt of [0, 1, 2, 3]) {
      const s = person({ hips: 1, limbs: 1, shoulders: 1, waist: 1, bust: 1, belly: 1, skirt });
      const v = packShape(s);
      expect(Math.fround(v)).toBe(v);
      expect(v).toBeGreaterThan(-16777216);
      expect(unpackShape(v).skirt ?? 0).toBe(skirt);
      expect(unpackShape(v).belly).toBeCloseTo(1, 9);
    }
  });

  it('puts whoever wears one in stockings, which the cloth clears, and nobody else', () => {
    for (let id = 1; id < 200; id++) {
      const look = residentLook({
        species: 'otter',
        look: id,
        id,
        family: 'Marsh',
        stage: id % 5 ? 'adult' : 'child',
      });
      const worn = look.extras.some((e) => e.kind === 'skirt');
      expect(!!look.shape.skirt, `${id}`).toBe(worn);
      if (worn && look.child) expect(look.shape.skirt).toBe(1);
    }
    for (const y of [0.03, 0.05, FIGURE.knee, 0.1]) {
      const [rx, zf, zb] = stockingRing(y);
      const thick = (HEM.leg[0] - HEM.leg[1] * (FIGURE.hipY - y)) * HEM.stocking;
      expect(Math.max(rx, zf, zb), `at ${y}`).toBeLessThan(thick + HEM.room);
    }
  });

  it('marks a garment by its kind in the fraction of its group, clear of the next group', () => {
    const marks = Object.values(HEM_KIND);
    expect(new Set(marks).size).toBe(marks.length);
    for (const k of marks) expect(rigGroup(RIG.tail + k + SKIRT_BAND)).toBe(RIG.tail);
    // The folds go right round, whole.
    expect(Number.isInteger(FOLD.n)).toBe(true);
    // And the shader's text is whole.
    expect(hemGlsl()).not.toMatch(/\$\{|undefined|NaN/);
  });
});
