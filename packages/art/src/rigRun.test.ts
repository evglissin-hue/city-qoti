// The resident shader's own rig, run on the CPU (glslRun.ts): what the pose tables and the walk's sums promise, asked of
// the code that draws. A hand is where its pose says, a stop is a stand, and every pose begins from one.
import { ShaderLib, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { GESTURE, GESTURE_LEFT, HELD, IN_POCKET, SAID, SEATS, SEAT_SINK, type HeldPose } from './armPoses';
import { rigSource, runGlsl, type GlslProgram } from './glslRun';
import { hatMatrix, headMatrix, propGeometry } from './kits/residents';
import {
  createResidentMaterial,
  MANNER,
  MOTION,
  packScale,
  partnerHand,
  SEATED_LOW,
  SIT_GROUND,
  SIT_MOUTH,
  SLEEP,
  STAND,
  writeGait,
  type Gait,
  type Manner,
} from './materials';
import { FACE, FIGURE, RIG, RIG_PIVOTS } from './rig';
import { STAND_HIP } from './walk';
import { WAY, WAY_IDS } from './ways';

type V3 = [number, number, number];
let rig: GlslProgram;

/** Points on the figure at rest, each with the rig group it rides and its paint (skin, or cloth for the rest). */
const MARKS: Record<string, readonly [number, V3, number]> = {
  handL: [RIG.forearmL, [FIGURE.palmX, FIGURE.palm, 0.0015], 2],
  handR: [RIG.forearmR, [-FIGURE.palmX, FIGURE.palm, 0.0015], 2],
  elbowL: [RIG.armL, [FIGURE.elbowX, RIG_PIVOTS[RIG.forearmL][1], 0], 1],
  elbowR: [RIG.armR, [-FIGURE.elbowX, RIG_PIVOTS[RIG.forearmR][1], 0], 1],
  nose: [RIG.head, [0, 0.24, 0.022], 2],
  kneeL: [RIG.legL, [FIGURE.hipX, RIG_PIVOTS[RIG.shinL][1], 0], 3],
  kneeR: [RIG.legR, [-FIGURE.hipX, RIG_PIVOTS[RIG.shinR][1], 0], 3],
  toeL: [RIG.shoeL, [FIGURE.hipX, 0.003, 0.02], 0],
  toeR: [RIG.shoeR, [-FIGURE.hipX, 0.003, 0.02], 0],
};
const NAMES = Object.keys(MARKS);

interface Told {
  motion: number;
  phase?: number;
  kind?: number;
  hold?: number;
  seed?: number;
  time?: number;
  gait?: Partial<Gait>;
}

/** Where a mark is when the rig is told so. */
function at(mark: string, told: Told): V3 {
  const [group, p, paint] = MARKS[mark]!;
  const { G, F } = rig;
  G.iMotion = [told.motion, told.phase ?? 0, told.seed ?? 0, (told.hold ?? 0) + 4 * (told.kind ?? 0)];
  G.uTime = told.time ?? 0;
  const out = new Float32Array(4);
  writeGait(out, 0, { damp: 0, stride: 0, posture: 0, ...told.gait });
  G.iGait = Array.from(out);
  G.position = p;
  G.paint = paint;
  G.rig = group;
  F.qRigSetup!();
  return F.qRigPoint!(p) as V3;
}
const apart = (a: Readonly<V3>, b: Readonly<V3>): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The furthest any mark is from where it is when the rig is told the other. */
function furthest(a: Told, b: Told, names: readonly string[] = NAMES): number {
  return Math.max(...names.map((n) => apart(at(n, a), at(n, b))));
}

beforeAll(() => {
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
  createResidentMaterial().onBeforeCompile(shader, null as never);
  rig = runGlsl(rigSource(shader.vertexShader));
  const { G } = rig;
  const rows = shader.uniforms.uWay!.value as { x: number; y: number; z: number; w: number }[];
  G.uWay = rows.map((v) => [v.x, v.y, v.z, v.w]);
  G.iFur = [0, 0, 0, 0];
});

describe('the rig itself', () => {
  /** A pose's palm for the side it is wanted on (the table has one side of each). */
  const place = (p: HeldPose, side: 1 | -1): V3 => [p.at[0] * p.side * side, p.at[1], p.at[2]];

  it('puts the hands where each way of carrying them says, standing and in the middle of a walk', () => {
    const hands: [Manner, HeldPose | null, HeldPose | null][] = [
      [MANNER.behind, HELD.behindL, HELD.behindR],
      [MANNER.pockets, IN_POCKET, IN_POCKET],
      [MANNER.pocketL, IN_POCKET, null],
      [MANNER.pocketR, null, IN_POCKET],
      [MANNER.folded, HELD.foldedL, HELD.foldedR],
      [MANNER.clasped, HELD.claspedL, HELD.claspedR],
      [MANNER.hipL, HELD.onHip, null],
      [MANNER.hipR, null, HELD.onHip],
    ];
    for (const [manner, left, right] of hands)
      for (const motion of [MOTION.stand, 1]) {
        const told = (settled: number, phase: number): Told => ({
          motion,
          phase,
          time: 3,
          gait: { manner, settled },
        });
        for (const phase of motion === MOTION.stand ? [0] : [0, 1.1, 2.2, 3.3, 4.4, 5.5])
          for (const [mark, pose, side] of [
            ['handL', left, 1],
            ['handR', right, -1],
          ] as const) {
            const now = at(mark, told(1, phase));
            // (On a walk the whole trunk moves over the hips, and they with it.)
            if (pose)
              expect(apart(now, place(pose, side)), `${manner} ${mark} ${motion} ${phase}`).toBeLessThan(
                motion === MOTION.stand ? 0.006 : 0.019,
              );
            // A hand that is its owner's own is wherever it would be.
            else expect(apart(now, at(mark, told(0, phase)))).toBeLessThan(1e-9);
          }
      }
  });

  it('keeps folded arms folded while their owner nods, and lets the left one be while the right one waves', () => {
    const folded = (over: Told): Told => ({
      ...over,
      gait: { manner: MANNER.folded, settled: 1, ...over.gait },
    });
    for (const mark of ['handL', 'handR'])
      for (const damp of [0.06, 0.3, 0.7, 1])
        expect(
          apart(
            at(mark, folded({ motion: MOTION.stand, gait: { damp } })),
            at(mark, folded({ motion: MOTION.stand })),
          ),
        ).toBeLessThan(0.002);
    const pockets = { manner: MANNER.pockets, settled: 1 } as const;
    const walks: Told = { motion: 1, phase: 1.2, time: 2, gait: pockets };
    const waves: Told = { ...walks, motion: MOTION.wave, gait: { ...pockets, raised: 1 } };
    expect(apart(at('handL', walks), at('handL', waves))).toBeLessThan(1e-9);
    expect(at('handR', waves)[1]).toBeGreaterThan(FIGURE.shoulderY);
    // It goes up from the pocket by degrees.
    expect(
      apart(at('handR', walks), at('handR', { ...waves, gait: { ...pockets, raised: 0.05 } })),
    ).toBeLessThan(0.004);
    // And somebody told to wave with nothing said of how far has the hand up.
    expect(at('handR', { motion: MOTION.wave, phase: 1.2 })[1]).toBeGreaterThan(FIGURE.shoulderY);
  });

  it('holds a hand out to a partner by degrees, the one and not the other', () => {
    for (const [hand, mark, other] of [
      [1, 'handL', 'handR'],
      [2, 'handR', 'handL'],
    ] as const)
      for (const motion of [1, MOTION.stand, MOTION.talk]) {
        const told = (hold: number): Told => ({ motion, phase: motion === 1 ? 1.3 : 1, time: 0, hold });
        const free = at(mark, told(0));
        const held = at(mark, told(partnerHand(hand)));
        const side = hand === 1 ? 1 : -1;
        // (The chest's turn is let off; the trunk goes over the standing foot, and the hand with it.)
        expect(apart(held, place(HELD.partner, side)), `${mark} ${motion}`).toBeLessThan(
          STAND_HIP.shift + 0.002,
        );
        expect(apart(at(other, told(partnerHand(hand))), at(other, told(0)))).toBeLessThan(1e-9);
        let last = free;
        for (let k = 0; k <= 20; k++) {
          const now = at(mark, told(partnerHand(hand, k / 20)));
          expect(apart(now, last)).toBeLessThan(0.02);
          last = now;
        }
        expect(apart(last, held)).toBeLessThan(1e-9);
      }
  });

  it('has a gesture at its place at the height of it, by either hand, and at rest at both its ends', () => {
    const said: [number, HeldPose][] = [
      [GESTURE.palm, SAID.palm],
      [GESTURE.there, SAID.there],
      [GESTURE.heart, SAID.heart],
      [GESTURE.shrug, SAID.shrug],
    ];
    for (const [gesture, pose] of said)
      for (const left of [false, true]) {
        const kind = gesture + (left ? GESTURE_LEFT : 0);
        const mark = left ? 'handL' : 'handR';
        const told = (damp: number): Told => ({ motion: MOTION.talk, kind, time: 5, gait: { damp } });
        // (It beats as it is made, so near its place and not on it.)
        const near = Math.min(
          ...[0.3, 0.4, 0.5, 0.6, 0.7].map((d) => apart(at(mark, told(d)), place(pose, left ? 1 : -1))),
        );
        expect(near, `gesture ${kind}`).toBeLessThan(0.013);
        for (const end of [0, 1])
          for (const m of ['handL', 'handR'])
            expect(apart(at(m, told(end)), at(m, { motion: MOTION.stand, time: 5 }))).toBeLessThan(0.002);
      }
  });

  it('ends every way of walking in the stand it stops in, on whichever leg that is', () => {
    for (const way of WAY_IDS)
      for (const seed of [0, 2.3, 7.9])
        for (const posture of [-0.6, 0.4])
          for (const [phase, weight] of [
            [0, 1],
            [Math.PI, -1],
          ] as const) {
            const gait = { way, posture };
            const stops: Told = {
              motion: 1,
              phase,
              seed,
              time: 6.1,
              gait: { ...gait, damp: 1, stride: 0.1 },
            };
            const stands: Told = { motion: MOTION.stand, phase: weight, seed, time: 6.1, gait };
            expect(furthest(stops, stands), `way ${way} on ${weight}`).toBeLessThan(0.0015);
          }
  });

  it('begins every pose from a stand on the leg that has the weight', () => {
    const poses: Told[] = [
      ...[0, 1, 2, 3].map((kind) => ({ motion: 4, kind })),
      { motion: MOTION.clap },
      { motion: MOTION.dance },
      { motion: MOTION.play },
      { motion: MOTION.puff },
      { motion: MOTION.reach },
      { motion: MOTION.hold },
      { motion: MOTION.task },
      { motion: MOTION.sleep, kind: SLEEP.flat },
      { motion: MOTION.sit },
      ...Object.values(SEATED_LOW).map((phase) => ({ motion: MOTION.sit, kind: SIT_GROUND, phase })),
    ];
    for (const pose of poses)
      for (const from of [1, -1] as const)
        for (const manner of [MANNER.free, MANNER.behind]) {
          const beside: Told = {
            ...pose,
            time: 4.4,
            gait: { damp: 1, from, way: WAY.old, posture: -0.4, manner, settled: manner ? 1 : 0 },
          };
          const stands: Told = {
            motion: MOTION.stand,
            phase: from,
            time: 4.4,
            gait: { way: WAY.old, posture: -0.4, manner, settled: manner ? 1 : 0 },
          };
          // (The client has the body's own part of it, which is none yet.)
          expect(
            furthest(beside, stands),
            `motion ${pose.motion} kind ${pose.kind ?? 0} ${pose.phase ?? 0}`,
          ).toBeLessThan(0.003);
        }
  });

  it('folds the legs to either side alike, and leans on the other hand', () => {
    const sits = (phase: number): Told => ({ motion: MOTION.sit, kind: SIT_GROUND, phase, seed: 0, time: 0 });
    for (const [l, r] of [
      ['handL', 'handR'],
      ['kneeL', 'kneeR'],
      ['toeL', 'toeR'],
    ] as const) {
      const a = at(l, sits(SEATED_LOW.side));
      const b = at(r, sits(SEATED_LOW.left));
      expect(apart(a, [-b[0], b[1], b[2]])).toBeLessThan(0.004);
    }
    // Cross-legged, the hands are on the knees.
    const hand = at('handL', sits(SEATED_LOW.crossed));
    expect(
      apart(hand, [SEATS.crossed.at[0], SEATS.crossed.at[1] - SEAT_SINK, SEATS.crossed.at[2]]),
    ).toBeLessThan(0.006);
  });

  it('brings what one eats or drinks to the lips, not to the eye, however one sits', () => {
    const { G, F } = rig;
    for (const kind of ['crust', 'cup'] as const) {
      const g = propGeometry(kind, true);
      const [pos, r, pt] = [g.getAttribute('position'), g.getAttribute('rig'), g.getAttribute('paint')];
      const middle: V3 = [0, 0, 0];
      for (let i = 0; i < pos.count; i++)
        [pos.getX(i), pos.getY(i), pos.getZ(i)].forEach((v, k) => (middle[k]! += v / pos.count));
      for (const low of [0, SIT_GROUND])
        for (const phase of [0, 1, 2, 3, 4]) {
          // (At the top of a bite: `draw` in the rig.)
          at('nose', { motion: MOTION.sit, kind: SIT_MOUTH + low, phase, time: Math.PI / 2 / 0.42 });
          const drawn = (group: number, p: V3, paint: number): V3 => {
            G.position = p;
            G.paint = paint;
            G.rig = group;
            F.qRigSetup!();
            return F.qRigPoint!(p) as V3;
          };
          const lips = drawn(RIG.head, [0, FACE.mouthY, 0.0225], 2);
          const bite = drawn(r.getX(0), middle, pt.getX(0));
          const off = bite.map((v, k) => v - lips[k]!);
          expect(Math.abs(off[1]!), `${kind} ${low} ${phase}`).toBeLessThan(0.0045);
          expect(Math.hypot(...off), `${kind} ${low} ${phase}`).toBeLessThan(0.0145);
          expect(off[2]!, `${kind} ${low} ${phase}`).toBeGreaterThan(0.004);
        }
    }
  });

  it('stands with folded arms or a word to say on the act and nothing else: no act, no act of the hands', () => {
    for (const damp of [0.2, 0.5, 0.8])
      expect(
        furthest({ motion: MOTION.stand, kind: STAND.still, gait: { damp } }, { motion: MOTION.stand }, [
          'handL',
          'handR',
          'elbowL',
          'elbowR',
        ]),
      ).toBeLessThan(0.002);
  });

  it('keeps a hat where it sits, brim and all, however its head leans, nods and turns', () => {
    const { G, F } = rig;
    // (The two are drawn with matrices of their own, a hat's with room for the hair under it: `headMatrix`, `hatMatrix`.)
    for (const look of [
      { headScale: [1, 0.97, 1] as V3, hatScale: [1.04, 1.04, 1.05] as V3 },
      { headScale: [1.24, 1.26, 1.24] as V3, hatScale: [1.08, 1.05, 1.1] as V3 },
    ]) {
      const [head, hat] = [headMatrix(look), hatMatrix(look)];
      const back = head.clone().invert();
      const drawn = (p: V3, isHat: boolean, told: Told): Vector3 => {
        G.iMotion = [told.motion, told.phase ?? 0, 1, 4 * (told.kind ?? 0)];
        G.uTime = 3;
        const out = new Float32Array(4);
        writeGait(out, 0, { damp: 0, stride: 0, posture: 0, ...told.gait });
        G.iGait = Array.from(out);
        G.iFur = [0, 0, packScale(look.headScale), isHat ? packScale(look.hatScale) : 0];
        G.position = p;
        G.paint = 1;
        G.rig = RIG.head;
        F.qRigSetup!();
        return new Vector3(...(F.qRigPoint!(p) as V3)).applyMatrix4(isHat ? hat : head);
      };
      for (const told of [
        { motion: MOTION.stand },
        { motion: 1, phase: 1 },
        { motion: MOTION.stand, gait: { head: 1.2 } },
        { motion: MOTION.sit, phase: 2 },
        ...[0, 1, 2, 3].map((phase) => ({ motion: MOTION.sit, kind: SIT_GROUND, phase })),
      ])
        for (const p of [
          [0.0162, 0.2565, 0],
          [-0.03, 0.256, 0],
          [0, 0.2565, 0.02],
          [0, 0.272, 0],
        ] as V3[]) {
          // The place on the head's own frame this point of the hat sits at, at rest.
          const under = new Vector3(...p).applyMatrix4(hat).applyMatrix4(back);
          const off = drawn(p, true, told).distanceTo(drawn([under.x, under.y, under.z], false, told));
          // (As near as a scale packed in eight bits an axis can say.)
          expect(off, JSON.stringify(told)).toBeLessThan(0.0003);
        }
    }
    G.iFur = [0, 0, 0, 0];
  });
});
