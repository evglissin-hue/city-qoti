// How the wild ones go: a rabbit bends and stretches its back over feet that stay where they were put, joints that
// swing and never snap over, a heron's head that holds still while it walks, gaits whose feet all reach the ground.
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { flexPoint, newFlex, setBack } from './flex';
import type { V3 } from './geometry';
import {
  BADGER_WALK,
  DEER_TROT,
  DEER_WALK,
  deerBound,
  deerGraze,
  FOX_TROT,
  FOX_WALK,
  foxGo,
  heronHeadJoint,
  heronStalk,
  heronStand,
  heronStrike,
  newFoxLook,
  newWildFrame,
  poseFox,
  poseHeron,
  poseRabbit,
  poseSquirrelGoing,
  rabbitHop,
  rabbitMiss,
  type WildFrame,
} from './kits/wildMotion';
import { RABBIT, wildArt } from './kits/wildlife';
import { newQuadPose, quadGait, quadRest, quadStride, type QuadGaitDef } from './quadGait';

const phases = Array.from({ length: 64 }, (_, i) => i / 64);

/** How long and how tall the rabbit's body lies in a pose, over all of its skin (tiles). */
function lies(p: ReturnType<typeof rabbitHop>): [long: number, tall: number] {
  const g = wildArt('rabbit', 'far').body;
  const pos = g.getAttribute('position');
  const grain = g.userData.grain as number;
  const b = RABBIT.back;
  const f = setBack(newFlex(), b.y, b.z, b.half, p.arch, p.side, 0, p.stretch);
  const at: V3 = [0, 0, 0];
  let [low, high, back, front] = [9, -9, 9, -9];
  for (let i = 0; i < pos.count; i++) {
    flexPoint(f, [pos.getX(i) / grain, pos.getY(i) / grain, pos.getZ(i) / grain], at);
    const [y, z] = [at[1] - p.pivot[0], at[2] - p.pivot[1]];
    const up = y * Math.cos(p.pitch) - z * Math.sin(p.pitch) + p.rise;
    const along = y * Math.sin(p.pitch) + z * Math.cos(p.pitch);
    [low, high] = [Math.min(low, up), Math.max(high, up)];
    [back, front] = [Math.min(back, along), Math.max(front, along)];
  }
  return [front - back, high - low];
}

/** Which way a part drawn along its own +z points in a frame (its angle under level, rad), and where it starts. */
function thigh(frame: WildFrame, part: unknown): number {
  const i = frame.geo.slice(0, frame.n).findIndex((g) => g === part);
  const z = new Vector3().setFromMatrixColumn(frame.m[i]!, 2);
  const a = Math.atan2(-z.y, z.z);
  // (Straight out behind is half a turn, whether it is a hair under level or over it.)
  return a < -Math.PI / 2 ? a + 2 * Math.PI : a;
}

describe('the rabbit', () => {
  it('bunches into a tight high arch and stretches out long and hollow, in the hop and more in the bolt', () => {
    // Measured over its skin, long by tall: the hop 0.121 by 0.112 gathered and 0.169 by 0.080 out, the bolt 0.122 by
    // 0.112 and 0.175 by 0.080. (An arch alone fans the coat out and makes it longer: it must be drawn together.)
    for (const [len, bolt, most] of [
      [0.27, false, 1.35],
      [0.5, true, 1.4],
    ] as const) {
      const [gathered, out] = [rabbitHop(0.86, len, bolt), rabbitHop(0.35, len, bolt)];
      const [a, b] = [lies(gathered), lies(out)];
      expect(b[0] / a[0], `${bolt ? 'bolt' : 'hop'}, how long`).toBeGreaterThan(most);
      expect(a[1] / b[1], `${bolt ? 'bolt' : 'hop'}, how tall`).toBeGreaterThan(1.3);
      expect(gathered.arch).toBeGreaterThan(0.5);
      expect(out.arch).toBeLessThan(0);
      // Gathered over both its hind feet; all four off the ground as it goes out.
      expect(gathered.planted).toEqual([true, true, false, false]);
      expect(out.planted.some(Boolean)).toBe(false);
    }
  });

  it('leaves its feet where it set them, and reaches them', () => {
    const rabbit = wildArt('rabbit', 'far');
    const frame = newWildFrame();
    for (const [len, bolt] of [
      [0.14, false],
      [0.27, false],
      [0.34, false],
      [0.5, true],
      [0.8, true],
    ] as const) {
      const spots: (number | null)[] = [null, null, null, null];
      for (const ph of [...phases, ...phases.map((x) => x + 1)]) {
        const p = rabbitHop(ph, len, bolt);
        const body = len * ph + p.ahead;
        frame.n = 0;
        poseRabbit(rabbit, p, new Matrix4(), 0xffffff, frame);
        expect(rabbitMiss.value, `${len} ${ph}`).toBeLessThan(0.002);
        const at = [p.hind[0], p.hind[1], p.foreGround[0], p.foreGround[1]].map((f) => f[2] + body);
        for (let i = 0; i < 4; i++) {
          if (p.planted[i] && spots[i] !== null) expect(Math.abs(at[i]! - spots[i]!)).toBeLessThan(1e-6);
          spots[i] = p.planted[i] ? at[i]! : null;
        }
      }
    }
  });

  it('swings its thighs through under it and never snaps a knee over', () => {
    const rabbit = wildArt('rabbit', 'far');
    const frame = newWildFrame();
    for (const [len, bolt] of [
      [0.27, false],
      [0.5, true],
    ] as const) {
      let last: number | null = null;
      for (let i = 0; i <= 256; i++) {
        frame.n = 0;
        poseRabbit(rabbit, rabbitHop(i / 256, len, bolt), new Matrix4(), 0xffffff, frame);
        const a = thigh(frame, rabbit.parts.haunch);
        // From forward and a little up to straight out behind, always by way of below.
        expect(a).toBeGreaterThan(-0.6);
        if (last !== null) expect(Math.abs(a - last), `${len} ${i / 256}`).toBeLessThan(0.35);
        last = a;
      }
    }
  });

  it('carries its ears a moment behind: streaming as it goes out, tipped on as it comes down', () => {
    const at = (ph: number) => rabbitHop(ph, 0.27, false);
    expect(at(0.36).ears[0]).toBeGreaterThan(at(0.02).ears[0] + 0.4);
    expect(at(0.28).ears[3]).toBeGreaterThan(0.3);
    expect(at(0.7).ears[3]).toBeLessThan(-0.2);
  });
});

describe('the heron', () => {
  const heron = wildArt('heron', 'far');
  const frame = newWildFrame();
  const poll = (p: ReturnType<typeof heronStand>): V3 => {
    frame.n = 0;
    poseHeron(heron, p, new Matrix4(), frame);
    return heronHeadJoint();
  };

  it('puts its head where the pose says, by its neck', () => {
    for (const ph of phases) {
      const p = heronStalk(ph, 0.16);
      const [, y, z] = poll(p);
      expect(Math.hypot(y - p.poll[0], z - p.poll[1] - p.ahead), `stalk ${ph}`).toBeLessThan(0.0005);
    }
    for (const u of phases) {
      const p = heronStrike(u);
      const [, y, z] = poll(p);
      // (Its bill goes in as far as the neck reaches.)
      expect(Math.hypot(y - p.poll[0], z - p.poll[1]), `strike ${u}`).toBeLessThan(0.03);
    }
    const [, tall] = poll(heronStand(1, 0, 1));
    const [, sunk] = poll(heronStand(0, 0, 1));
    expect(tall).toBeGreaterThan(sunk + 0.1);
  });

  it('holds its head still in the air while the body walks on under it', () => {
    const len = 0.16;
    const head = (ph: number): number => {
      const p = heronStalk(ph, len);
      return len * ph + p.ahead + p.poll[1];
    };
    const body = (ph: number): number => len * ph + heronStalk(ph, len).ahead;
    for (const ph of [0.05, 0.12, 0.2, 0.26]) expect(head(ph)).toBeCloseTo(head(0), 9);
    expect(body(0.26) - body(0)).toBeGreaterThan(0.3 * len);
    expect(head(0.48) - head(0)).toBeCloseTo(len / 2, 6);
  });
});

describe('the wild ones on four legs', () => {
  it('reach the ground with every foot that is on it', () => {
    const [deer, fox, badger] = (['deer', 'fox', 'badger'] as const).map((k) => wildArt(k, 'far').legs!);
    const q = newQuadPose();
    // (At the speeds they go at, for their size near the eye, and with the long strides the layer asks of them.)
    const gaits: [string, NonNullable<typeof deer>, QuadGaitDef, number, number][] = [
      ['deer walk', deer!, DEER_WALK, 0.43, 0.05],
      ['deer trot', deer!, DEER_TROT, 1.28, 0.05],
      ['fox walk', fox!, FOX_WALK, 0.27, 0.05],
      ['fox trot', fox!, FOX_TROT, 1, 0.05],
      ['badger walk', badger!, BADGER_WALK, 0.28, 0.08],
    ];
    for (const [name, legs, gait, speed, dip] of gaits) {
      const stride = quadStride(legs, gait, speed, dip);
      // An unhurried step: a longer one is a slower one.
      expect(speed / stride, `${name}, a second`).toBeLessThan(3.2);
      const go = legs === fox ? foxGo : quadGait;
      for (const ph of phases)
        expect(go(legs, gait, ph, stride, q).miss, `${name} ${ph}`).toBeLessThan(0.002);
    }
    for (const ph of phases) {
      expect(deerBound(deer!, ph, 1.15, q).miss, `bound ${ph}`).toBeLessThan(0.002);
      expect(deerBound(deer!, ph, 1.64, q).miss, `long bound ${ph}`).toBeLessThan(0.004);
    }
    for (const down of [0, 0.5, 1]) expect(deerGraze(deer!, down, 0.2, q).miss).toBeLessThan(0.002);
  });
});

describe('a coat finer than a cow’s', () => {
  it('is on a beast its own size: the grain it is built at is undone as it is drawn', () => {
    const frame = newWildFrame();
    const v = new Vector3();
    const tall = (): number => {
      let top = 0;
      for (let i = 0; i < frame.n; i++) {
        const pos = frame.geo[i]!.getAttribute('position');
        for (let k = 0; k < pos.count; k += 3)
          top = Math.max(top, v.fromBufferAttribute(pos, k).applyMatrix4(frame.m[i]!).y);
      }
      return top;
    };
    for (const level of ['near', 'far'] as const) {
      frame.n = 0;
      const fox = wildArt('fox', level);
      poseFox(fox, quadRest(fox.legs!, 'stand'), new Matrix4(), newFoxLook(), frame);
      expect(tall(), `fox ${level}`).toBeGreaterThan(0.24);
      expect(tall(), `fox ${level}`).toBeLessThan(0.3);
      frame.n = 0;
      poseSquirrelGoing(wildArt('squirrel', level), 0.5, new Matrix4(), frame);
      expect(tall(), `squirrel ${level}`).toBeLessThan(0.12);
    }
  });
});
