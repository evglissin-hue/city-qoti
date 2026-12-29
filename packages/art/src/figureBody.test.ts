// The body is one skin: whole wherever it is not meant to be open, bent by degrees where a limb grows out of the trunk,
// and given each person's build and each hand's grip by sums the shader and the tests agree on.
import { type BufferGeometry, ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import {
  FIGURE_SHAPE,
  type FigureShape,
  packShape,
  PLAIN_SHAPE,
  shapeGlsl,
  shapePoint,
  shoulderRise,
  unpackShape,
} from './figureShape';
import type { V3 } from './geometry';
import { type GlslProgram, runGlsl, vertexProgram } from './glslRun';
import { handAxes, handGlsl, handPoint } from './hands';
import { SEAT_SINK } from './armPoses';
import { bodyGeometry, trunkLift } from './kits/residents';
import { createResidentMaterial, MOTION, SIT_GROUND, STAND } from './materials';
import { FIGURE, GROW, limbShare, limbValue, PALM_L, RIG, rigGroup, rigidLimb, type Rig } from './rig';

interface Mesh {
  /** The corners that share a place, once each: where they are and what moves them (every `rig` value found there). */
  places: { p: V3; rigs: number[] }[];
  /** The faces, by place. */
  faces: [number, number, number][];
}

/** The skin of a body, without the small things a tailor puts on it (which grow in up close). */
function skinOf(g: BufferGeometry): Mesh {
  const pos = g.getAttribute('position');
  const rig = g.getAttribute('rig');
  const grow = g.getAttribute('grow');
  const at = new Map<string, number>();
  const places: Mesh['places'] = [];
  const faces: Mesh['faces'] = [];
  for (let t = 0; t < pos.count; t += 3) {
    if (grow && grow.getW(t) === GROW.near) continue;
    faces.push(
      [0, 1, 2].map((k) => {
        const p: V3 = [pos.getX(t + k), pos.getY(t + k), pos.getZ(t + k)];
        const key = p.map((v) => (v * 1e6).toFixed(0)).join();
        let i = at.get(key);
        if (i === undefined) {
          at.set(key, (i = places.length));
          places.push({ p, rigs: [] });
        }
        places[i]!.rigs.push(rig.getX(t + k));
        return i;
      }) as [number, number, number],
    );
  }
  return { places, faces };
}

/** How much of a limb's turn a `rig` value takes: a limb's own whole, where it grows out of the trunk a share, else none. */
const takes = (value: number, limb: Rig): number => (rigidLimb(value as Rig) === limb ? limbShare(value) : 0);

describe('the one skin of a body', () => {
  for (const level of ['full', 'near'] as const) {
    const m = skinOf(bodyGeometry(level));

    it(`${level}: is whole but for the neck's end inside the jaw and a shoe's inside a trouser hem`, () => {
      const sides = new Map<string, number>();
      for (const f of m.faces)
        for (let k = 0; k < 3; k++) {
          const [a, b] = [f[k]!, f[(k + 1) % 3]!];
          expect(a).not.toBe(b);
          sides.set(`${a} ${b}`, (sides.get(`${a} ${b}`) ?? 0) + 1);
        }
      let open = 0;
      for (const [side, n] of sides) {
        // No side of a face is walked the same way twice, so no two faces lie on one another or face apart.
        expect(n, side).toBe(1);
        const [a, b] = side.split(' ').map(Number) as [number, number];
        if (sides.has(`${b} ${a}`)) continue;
        open++;
        for (const i of [a, b]) {
          const [x, y] = m.places[i]!.p;
          const neck = y > 0.2304;
          const shoe = y > 0.0205 && y < 0.0235 && Math.abs(Math.abs(x) - FIGURE.hipX) < 0.0076;
          expect(neck || shoe, `open at ${m.places[i]!.p.map((v) => v.toFixed(4)).join()}`).toBe(true);
        }
      }
      // The neck's ring, and each shoe's collar.
      expect(open).toBe(level === 'near' ? 20 + 2 * 12 : 10 + 2 * 6);
    });

    it(`${level}: turns with its limbs by degrees: no two corners of a face more than a third apart`, () => {
      let most = 0;
      for (const f of m.faces)
        for (let k = 0; k < 3; k++) {
          const [a, b] = [m.places[f[k]!]!, m.places[f[(k + 1) % 3]!]!];
          for (const limb of [RIG.armL, RIG.armR, RIG.legL, RIG.legR]) {
            const [p, q] = [a, b].map((v) => v.rigs.map((r) => takes(r, limb)));
            // (Every corner at a place takes the same share, or the skin would open there.)
            for (const v of [p!, q!]) expect(Math.max(...v) - Math.min(...v)).toBeLessThan(1e-6);
            most = Math.max(most, Math.abs(p![0]! - q![0]!));
          }
        }
      expect(most).toBeLessThan(1 / 3 + 1e-3);
      expect(most).toBeGreaterThan(0.1);
    });

    it(`${level}: is the same on both sides`, () => {
      const key = (p: V3): string => p.map((v) => Math.round(v * 1e6) + 0).join();
      const all = new Set(m.places.map((v) => key(v.p)));
      for (const { p } of m.places) expect(all.has(key([-p[0], p[1], p[2]])), key(p)).toBe(true);
    });
  }
});

describe('the body under what is worn', () => {
  it('keeps to the trunk everything is cut on, to a hair, and comes out of it only at a collar', () => {
    for (const level of ['full', 'near'] as const)
      for (const { p, rigs } of skinOf(bodyGeometry(level)).places) {
        const trunk = rigs.every(
          (r) => rigGroup(r) === RIG.none || (rigGroup(r) <= RIG.legR && limbShare(r) < 0.335),
        );
        // (Over the shoulder's slope, which is nearly level, a lift to the side means nothing.)
        if (!trunk || p[1] < FIGURE.fork + 0.002 || p[1] > 0.2165) continue;
        expect(trunkLift(p), `${level} at ${p.map((v) => v.toFixed(4)).join()}`).toBeLessThan(0.0006);
      }
  });
});

/** The vertex program of the resident material, run on the CPU. */
function residentProgram(near: boolean): GlslProgram {
  const s = {
    uniforms: {},
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
  createResidentMaterial(undefined, undefined, near).onBeforeCompile(s, null as never);
  return vertexProgram(s.vertexShader, near ? ['Q_RESIDENT_NEAR'] : []);
}

/** Where a corner of a body is drawn. */
function poser(near: boolean): (p: V3, rig: number, motion: Motion) => V3 {
  const q = residentProgram(near);
  q.set({
    normal: [0, 0, 1],
    color: [1, 1, 1],
    paint: 1,
    iFur: [0xffffff, 0xffffff, 0, 0],
    grow: [0, 0, 0, 0],
  });
  return (p, rig, m) => {
    q.set({
      position: [...p],
      rig,
      uTime: m.time ?? 0.4,
      iMotion: [m.motion, m.phase ?? 0, 0, 4 * (m.kind ?? 0)],
      iGait: [m.damp ?? 0, 0, 0, 0],
    });
    q.call('run');
    return q.get('transformed') as V3;
  };
}
interface Motion {
  name: string;
  motion: number;
  phase?: number;
  kind?: number;
  damp?: number;
  time?: number;
}
const MOTIONS: Motion[] = [
  { name: 'standing', motion: MOTION.stand },
  ...[0, 1.57, 3.14, 4.71].map((phase) => ({ name: `walking ${phase}`, motion: 1, phase })),
  { name: 'hands on hips', motion: MOTION.stand, kind: STAND.hips, damp: 0.5 },
  { name: 'a hand over the brow', motion: MOTION.stand, kind: STAND.sky, damp: 0.5 },
  { name: 'a stretch', motion: MOTION.stand, kind: STAND.stretch, damp: 0.5 },
  { name: 'waving', motion: MOTION.waveStill },
  { name: 'cheering', motion: 3 },
  { name: 'on a bench', motion: MOTION.sit },
  { name: 'on the ground', motion: MOTION.sit, kind: SIT_GROUND },
  { name: 'dancing', motion: MOTION.dance, phase: 1 },
];

describe('the skin in motion', () => {
  it('stretches where a limb opens and nowhere tears: no edge longer than a hand is wide', () => {
    const m = skinOf(bodyGeometry('full'));
    const pose = poser(false);
    const long = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (const o of MOTIONS) {
      const at = m.places.map((v) => pose(v.p, v.rigs[0]!, o));
      let most = 0;
      for (const f of m.faces)
        for (let k = 0; k < 3; k++) {
          const [a, b] = [f[k]!, f[(k + 1) % 3]!];
          most = Math.max(most, long(at[a]!, at[b]!) - long(m.places[a]!.p, m.places[b]!.p));
        }
      // Measured: 0.0008 standing, 0.003 walking, 0.0126 with both arms over the head, 0.0223 round the seat of
      // somebody who hugs their knees on the ground.
      expect(most, o.name).toBeLessThan(o.kind === SIT_GROUND ? 0.0228 : 0.0135);
    }
  });

  it('raises a shoulder with its arm: no notch beside the neck, and the arm where it was', () => {
    for (const near of [true, false]) {
      const m = skinOf(bodyGeometry(near ? 'near' : 'full'));
      const pose = poser(near);
      // The armhole's top edge, where a shoulder's slope runs out into the arm.
      const edge = m.places.filter((v) => Math.abs(v.p[1] - 0.2162) < 1e-6 && Math.abs(v.p[0]) > 0.0255);
      expect(edge.length).toBe(near ? 6 : 2);
      for (const o of MOTIONS.filter((v) => ['a stretch', 'cheering'].includes(v.name))) {
        // (Front and back together: the back leans a little one way or the other. And against the foot of the neck,
        // which goes down with the whole trunk when its owner stoops or crouches.)
        const trunk = m.places.filter((v) => rigGroup(v.rigs[0]!) === RIG.none && v.p[1] < 0.2235);
        const top = Math.max(...trunk.map((v) => v.p[1]));
        const neck = trunk.filter((v) => v.p[1] > top - 0.0004);
        const rise = (at: readonly { p: V3; rigs: readonly number[] }[]): number =>
          at.reduce(
            (sum, v) => sum + pose(v.p, v.rigs[0]!, o)[1] - pose(v.p, v.rigs[0]!, MOTIONS[0]!)[1],
            0,
          ) / at.length;
        const mean = rise(edge) - rise(neck);
        // Measured: up by 0.003 in a stretch and level in a cheer. Turned about the joint alone the edge went down by
        // 0.0037 and 0.0046.
        expect(mean, `${near} ${o.name}`).toBeGreaterThan(-0.0006);
      }
    }
    expect(shoulderRise(0, 2.5, 1)).toBe(0);
    expect(shoulderRise(0, 2.5, 0)).toBe(0);
    expect(shoulderRise(0, 0.05, 0.5)).toBe(0);
    expect(shoulderRise(0, 2.8, 0.5)).toBeCloseTo(FIGURE_SHAPE.rise, 4);
  });

  it('seats a body on a round seat: nothing of it lower than the ground it sits on, and no block left behind', () => {
    const m = skinOf(bodyGeometry('near'));
    const pose = poser(true);
    for (const kind of [0, SIT_GROUND]) {
      const o: Motion = { name: 'seated', motion: MOTION.sit, kind };
      const seat = m.places
        .filter(
          (v) => v.rigs.every((r) => [0, RIG.legL, RIG.legR].includes(rigGroup(r) as never)) && v.p[1] < 0.16,
        )
        .map((v) => pose(v.p, v.rigs[0]!, o));
      const low = Math.min(...seat.map((p) => p[1]));
      // (The client sets a sitter down 0.117 on the ground and 0.125 on a bench: SEAT_DROP in its gait.ts. On the grass
      // the rig sinks them by SEAT_SINK more, as whoever sits on something soft does.)
      const sunk = kind === SIT_GROUND ? SEAT_SINK : 0;
      expect(low + sunk, `kind ${kind}`).toBeGreaterThan(0.1125);
      expect(low + sunk, `kind ${kind}`).toBeLessThan(0.121);
      // Its lowest is under the hips, and it rises behind: at the back of it the seat is well off the ground.
      const behind = Math.min(...seat.filter((p) => p[2] < -0.014).map((p) => p[1]));
      expect(behind - low, `kind ${kind}`).toBeGreaterThan(0.004);
    }
  });
});

describe('shoes', () => {
  it('are of six leathers, one a person, and nothing else takes the color', () => {
    const q = residentProgram(false);
    q.set({ iFur: [0xffffff, 0xffffff, 0, 0], iGait: [0, 0, 0, 0], normal: [0, 1, 0], uTime: 0 });
    const color = (rig: number, y: number, shade: number, seed: number): string => {
      q.set({
        position: [0.017, y, 0.01],
        rig,
        paint: 0,
        color: [shade, shade, shade],
        iMotion: [0, 0, seed, 0],
      });
      q.call('run');
      return (q.get('vColor') as number[]).map((v) => v.toFixed(4)).join();
    };
    const people = Array.from({ length: 40 }, (_, i) => i * 1.03);
    const all = (rig: number, y: number, shade: number): number =>
      new Set(people.map((seed) => color(rig, y, shade, seed))).size;
    expect(all(RIG.shoeL, 0.008, 0.07)).toBe(6);
    expect(all(RIG.legR, 0.008, 0.07)).toBe(6);
    // The sole, the belt, and a spade's blade on the ground beside it.
    expect(all(RIG.shoeL, 0.001, 0.028)).toBe(1);
    expect(all(RIG.none, 0.163, 0.1)).toBe(1);
    expect(all(RIG.forearmR, 0.008, 0.07)).toBe(1);
  });
});

/** The attributes the shader's own sums read. */
const GIVEN = 'attribute vec3 position; attribute float rig; attribute float paint; attribute vec4 iFur;\n';
const ROUGHLY: readonly FigureShape[] = [
  PLAIN_SHAPE,
  { shoulders: 1, waist: -1, hips: -1, limbs: 1, bust: 0, belly: 0 },
  { shoulders: -0.6, waist: -0.4, hips: 0.8, limbs: -0.5, bust: 0.7, belly: 0 },
  { shoulders: 0.3, waist: 0.9, hips: 0.2, limbs: 0.6, bust: 0, belly: 1 },
];

describe("a person's build", () => {
  it('packs into one exact float and back, in sevenths', () => {
    for (const s of ROUGHLY) {
      const v = packShape(s);
      expect(Math.fround(v)).toBe(v);
      const back = unpackShape(v);
      for (const k of Object.keys(s) as (keyof FigureShape)[])
        expect(Math.abs((back[k] ?? 0) - (s[k] ?? 0))).toBeLessThan(0.0715);
    }
  });

  it("is the shader's sum and the TypeScript's alike, a long sleeve's with it", () => {
    const q = runGlsl(`${GIVEN}${shapeGlsl()}`);
    let n = 0;
    for (const s of ROUGHLY)
      for (const sleeves of [false, true]) {
        const v = packShape(s);
        const own = unpackShape(v);
        q.set({ iFur: [sleeves ? -1 : 1, 0, v, 0] });
        q.call('qShapeSet');
        for (const [rig, x0, x1, y0, y1] of [
          [RIG.none, -0.03, 0.03, 0.05, 0.23],
          [RIG.armL, 0.024, 0.042, 0.105, 0.216],
          [RIG.forearmR, -0.042, -0.024, 0.105, 0.17],
          [RIG.legR, -0.03, -0.001, 0, 0.14],
          [RIG.shoeL, 0.008, 0.026, 0, 0.02],
        ] as const)
          for (let i = 0; i < 60; i++) {
            const p: V3 = [
              x0 + (x1 - x0) * ((i * 0.37) % 1),
              y0 + (y1 - y0) * ((i * 0.71) % 1),
              -0.02 + 0.04 * ((i * 0.53) % 1),
            ];
            const limb = rig === RIG.none ? 0 : 1;
            const arm = rig === RIG.armL || rig === RIG.forearmR ? 1 : 0;
            // (Every other one of a forearm's is a thing in the hand: cloth or wood, not skin or a sleeve.)
            const held = rig === RIG.forearmR && i % 2 === 1;
            q.set({ rig, paint: held ? 1 : 2 });
            for (const share of limb && !held ? [0, 0.4, 1] : [1]) {
              const want = shapePoint(own, p, rig, share, sleeves, held);
              const got = q.call('qShapeAt', [...p], arm, limb - arm, share) as number[];
              for (let c = 0; c < 3; c++)
                expect(got[c]! * 1000, `${rig} ${p.join()} ${share}`).toBeCloseTo(want[c]! * 1000, 4);
              n++;
            }
          }
      }
    expect(n).toBeGreaterThan(3000);
    // And a shoulder's rise with its arm, whichever way the arm goes up.
    for (let i = 0; i < 200; i++) {
      const [ax, az, share] = [-3 + ((i * 0.37) % 1) * 4, -3 + ((i * 0.71) % 1) * 6, (i * 0.53) % 1];
      const got = q.call('qShapeRise', ax, az, share) as number;
      expect(got * 1000, `${ax} ${az} ${share}`).toBeCloseTo(shoulderRise(ax, az, share) * 1000, 4);
    }
  });

  it('turns a normal with the form: square to it, whoever has it', () => {
    const q = runGlsl(`${GIVEN}${shapeGlsl()}`);
    q.set({ iFur: [1, 0, packShape(ROUGHLY[3]!), 0], rig: RIG.none, paint: 1 });
    q.call('qShapeSet');
    // On the front of a belly the skin leans up over its top and down under it.
    const up = q.call('qShapeN', [0, FIGURE_SHAPE.bellyY + 0.012, 0.015], [0, 0, 1], 0, 0, 1) as number[];
    const under = q.call('qShapeN', [0, FIGURE_SHAPE.bellyY - 0.009, 0.015], [0, 0, 1], 0, 0, 1) as number[];
    expect(up[1]!).toBeGreaterThan(0.2);
    expect(under[1]!).toBeLessThan(-0.2);
    for (const n of [up, under]) expect(Math.hypot(...n)).toBeCloseTo(1, 6);
  });
});

describe('a hand', () => {
  const m = skinOf(bodyGeometry('near'));
  const hand = m.places.filter(
    (v) => v.p[1] < FIGURE.wrist && v.p[0] > 0.028 && v.rigs.every((r) => rigGroup(r) === RIG.forearmL),
  );
  const { across, back } = handAxes();
  /** Where a point is on a hand: across it toward the thumb and out of its back from the palm's middle. */
  const local = (p: readonly number[]): { u: number; v: number; y: number } => {
    const o = handPoint(p[1]!, 0, 0);
    const d = [p[0]! - o[0], p[2]! - o[2]];
    return { u: d[0]! * across[0] + d[1]! * across[2], v: d[0]! * back[0] + d[1]! * back[2], y: p[1]! };
  };
  const program = (): GlslProgram => {
    const q = runGlsl(`${GIVEN}float qGrip; vec2 qWrist; float qTurnIn;\n${shapeGlsl()}\n${handGlsl()}`, [
      'Q_RESIDENT_NEAR',
    ]);
    q.set({ qGrip: 0, qWrist: [0, 0], qTurnIn: 0, iFur: [1, 1, 0, 0] });
    q.call('qShapeSet');
    return q;
  };
  /** A point of a hand (skin), or of what is in it (`paint` 0 or 1), as the hand has it. */
  const moved = (
    q: GlslProgram,
    p: V3,
    paint = 2,
    rig: Rig = p[0] < 0 ? RIG.forearmR : RIG.forearmL,
  ): number[] => {
    q.set({ position: [...p], rig, paint });
    return q.call('qHand', [...p], p[1]) as number[];
  };

  it('has four fingers and a thumb, and hangs turned in as it was made when nothing moves it', () => {
    expect(hand.length).toBeGreaterThan(120);
    const q = program();
    for (const { p } of hand) moved(q, p).forEach((v, c) => expect(v).toBeCloseTo(p[c]!, 9));
    // Across the fingers' middles: four crests and the dark between them.
    const crests = new Set(
      hand.filter((v) => v.p[1] < 0.1145).map((v) => Math.round(local(v.p).u * 1000 * 0.68)),
    );
    expect(crests.size).toBeGreaterThanOrEqual(4);
    expect(Math.min(...hand.map((v) => v.p[1]))).toBeCloseTo(FIGURE.fingertips, 2);
  });

  it('closes round what stands at the palm, opens flat, and never turns inside out', () => {
    const q = program();
    q.set({ qGrip: 1 });
    // A handle stands through the palm's middle, level from the back of the hand's edge to its front.
    const fist = hand.map((v) => ({ rest: local(v.p), now: local(moved(q, v.p)) }));
    const fingers = fist.filter((f) => f.rest.y < 0.1165 && f.rest.u < 0.006);
    for (const { now } of fingers) {
      // Every finger is folded up against the palm: nothing of one hangs below the knuckles or stands off.
      expect(now.y).toBeGreaterThan(0.1125);
      expect(now.y).toBeLessThan(0.1285);
      expect(now.v).toBeGreaterThan(-0.0075);
      expect(now.v).toBeLessThan(0.0065);
    }
    // And round it: some of each hand on every side of the handle.
    const sides = new Set(
      fist
        .filter((f) => Math.abs(f.now.u) < 0.005)
        .map((f) => Math.round((Math.atan2(f.now.y - PALM_L[1], f.now.v) / Math.PI) * 4 + 8) % 8),
    );
    expect(sides.size).toBe(8);
    q.set({ qGrip: -0.4 });
    for (const { p } of hand.filter((v) => v.p[1] < 0.111 && local(v.p).u < 0.006))
      expect(local(moved(q, p)).v).toBeGreaterThan(-0.0045);
  });

  it('mirrors: the right hand does as the left does', () => {
    const q = program();
    q.set({ qGrip: 0.7, qWrist: [0.3, -0.2], qTurnIn: 0.4 });
    for (const { p } of hand.filter((_, i) => i % 5 === 0)) {
      const l = moved(q, p);
      const r = moved(q, [-p[0], p[1], p[2]]);
      expect(r[0]!).toBeCloseTo(-l[0]!, 9);
      expect(r[1]!).toBeCloseTo(l[1]!, 9);
      expect(r[2]!).toBeCloseTo(l[2]!, 9);
    }
  });
});

describe('what a hand holds', () => {
  it('goes with the hand as one piece, and nothing of it closes', () => {
    const q = runGlsl(`${GIVEN}float qGrip; vec2 qWrist; float qTurnIn;\n${shapeGlsl()}\n${handGlsl()}`, [
      'Q_RESIDENT_NEAR',
    ]);
    q.set({ iFur: [1, 1, 0, 0], rig: RIG.forearmR, paint: 0 });
    q.call('qShapeSet');
    const at = (p: V3): number[] => {
      q.set({ position: [...p] });
      return q.call('qHand', [...p], p[1]) as number[];
    };
    // A broom in the right hand: its handle's end over on the left, its head by the floor.
    const broom: V3[] = [
      [0.03, 0.3, -0.01],
      [-FIGURE.palmX, FIGURE.palm, 0.0015],
      [-0.06, 0.01, 0.03],
    ];
    q.set({ qGrip: 1, qWrist: [0, 0], qTurnIn: 0 });
    for (const p of broom) at(p).forEach((v, c) => expect(v).toBeCloseTo(p[c]!, 9));
    q.set({ qGrip: 1, qWrist: [0.3, 0.2], qTurnIn: -0.4 });
    const now = broom.map(at);
    const long = (a: readonly number[], b: readonly number[]): number =>
      Math.hypot(...a.map((v, c) => v - b[c]!));
    for (const [i, j] of [
      [0, 1],
      [1, 2],
      [0, 2],
    ] as const)
      expect(long(now[i]!, now[j]!)).toBeCloseTo(long(broom[i]!, broom[j]!), 7);
    // It turns about the wrist, so the palm it stands in is still where it is held.
    expect(long(now[1]!, broom[1]!)).toBeLessThan(0.006);
  });
});

describe('how a share is written', () => {
  it('reads back out of the rig value, and leaves the group what it is', () => {
    for (const limb of [RIG.armL, RIG.armR, RIG.legL, RIG.legR])
      for (const share of [0, 0.01, 0.3, 0.66, 1]) {
        const v = limbValue(limb, share);
        expect(rigGroup(v)).toBe(limb);
        expect(limbShare(Math.fround(v))).toBeCloseTo(share, 5);
      }
  });
});
