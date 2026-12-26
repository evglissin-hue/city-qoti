// What a face does: the shader's sums are the client's, every number stays within what a face can do, and nothing
// on a face jumps from one frame to the next but where a doing begins.
import { ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import {
  blink,
  expression,
  EXPRESSION_KEYS,
  EXPRESSION_RANGE,
  expressionGlsl,
  moodOf,
  MOODS,
  TASK_MOOD,
  type Expression,
  type FaceInput,
} from './expressions';
import { createResidentMaterial, GREET, MOTION, SIT_GROUND, SIT_MOUTH, SLEEP, STAND } from './materials';
import { taskBeat, TASK_KINDS, TASKS } from './tasks';
import { workLean } from './walk';

/** The shader's functions as JavaScript: `expressionGlsl` keeps to scalars, so little has to be told apart. */
function shaderExpression(): (o: Required<FaceInput>) => Expression {
  const js = expressionGlsl()
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\b(?:float|void) (q\w+)\(([^)]*)\) \{/g, (_m, name: string, args: string) => {
      return `function ${name}(${args.replace(/float /g, '')}) {`;
    })
    .replace(/\bfloat /g, 'let ')
    .replace(/\b(sin|cos|min|max|abs|floor|pow)\(/g, 'Math.$1(');
  expect(js).not.toMatch(/\b(?:vec[234]|float|mat[34]|texture)\b/);
  const help = `
    const fract = (v) => v - Math.floor(v);
    const mix = (a, b, t) => a + (b - a) * t;
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const smoothstep = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };`;
  // The test's own reading of the shader's text, nothing a player supplies.
  const run = new Function(
    'o',
    `${help}\n${js}\nqExpression(o.motion, o.kind, o.phase, o.seconds, o.seed, o.damp, o.posture, o.beat);
    return { smile: qSmile, open: qOpen, purse: qPurse, lids: qLids, brow: qBrow, frown: qFrown, look: qLook };`,
  );
  return run as (o: Required<FaceInput>) => Expression;
}

/** Everything a figure can be told to do: a motion, its kinds, how fast its phase runs, and the rig's beat for it. */
interface Doing {
  name: string;
  motion: number;
  kind: number;
  /** Radians of phase a second. */
  pace: number;
  /** Seconds an act of standing takes from its beginning to its end. */
  act?: number;
  beat?: (t: number, seed: number) => number;
}
const smooth = (a: number, b: number, x: number): number => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const draw = (t: number, seed: number): number => smooth(0.35, 0.7, Math.sin(t * 0.55 + seed));
const sip = (t: number, seed: number): number => smooth(0.55, 0.85, Math.sin(t * 0.42 + seed));
const DOINGS: Doing[] = [
  { name: 'idle', motion: 0, kind: 0, pace: 0 },
  { name: 'walk', motion: 1, kind: 0, pace: 6 },
  { name: 'carry', motion: 2, kind: 0, pace: 6 },
  { name: 'hop', motion: 3, kind: 0, pace: 0 },
  ...[0, 1, 2, 3].map((kind) => ({
    name: `work ${kind}`,
    motion: 4,
    kind,
    pace: 0,
    beat: (t: number, seed: number) => 0.5 + 0.5 * workLean(kind, t, seed).beat,
  })),
  { name: 'talk', motion: MOTION.talk, kind: 0, pace: 0 },
  { name: 'wave', motion: MOTION.wave, kind: 0, pace: 6 },
  { name: 'hat', motion: MOTION.wave, kind: 4 * GREET.hat, pace: 6 },
  { name: 'nod', motion: MOTION.wave, kind: 4 * GREET.nod, pace: 6 },
  { name: 'waveStill', motion: MOTION.waveStill, kind: 0, pace: 0 },
  ...[0, 1, 2, SIT_MOUTH, SIT_GROUND, SIT_GROUND + 1, SIT_GROUND + 2, SIT_GROUND + SIT_MOUTH].map((kind) => ({
    name: `sit ${kind}`,
    motion: MOTION.sit,
    kind,
    pace: 0,
    ...(kind % 4 === 2 ? { beat: draw } : kind % 4 === 3 ? { beat: sip } : {}),
  })),
  ...[0, 1, 2].map((kind) => ({ name: `dance ${kind}`, motion: MOTION.dance, kind, pace: 6 })),
  { name: 'clap', motion: MOTION.clap, kind: 0, pace: 6 },
  ...[0, 1, 2, 3, 4, 5].map((kind) => ({ name: `play ${kind}`, motion: MOTION.play, kind, pace: 6 })),
  { name: 'reach', motion: MOTION.reach, kind: 0, pace: 0 },
  { name: 'throw', motion: MOTION.throw, kind: 0, pace: 5 },
  { name: 'skip', motion: MOTION.skip, kind: 0, pace: 9 },
  { name: 'puff', motion: MOTION.puff, kind: 0, pace: 0, beat: draw },
  { name: 'turn', motion: MOTION.turn, kind: 0, pace: 6 },
  { name: 'hold', motion: MOTION.hold, kind: 0, pace: 0 },
  { name: 'crier', motion: MOTION.hold, kind: 1, pace: 0 },
  ...Object.entries(STAND).map(([name, kind]) => ({
    name: `stand ${name}`,
    motion: MOTION.stand,
    kind,
    pace: 0,
    act: kind === STAND.wave ? 1.3 : 3,
  })),
  ...TASK_KINDS.map((kind) => ({
    name: `task ${kind}`,
    motion: MOTION.task,
    kind,
    pace: 0,
    beat: (t: number, seed: number) =>
      TASKS[kind].rate > 0 ? taskBeat(TASKS[kind], t, seed) : 0.5 - 0.5 * Math.cos(t * 3),
  })),
  { name: 'sleep', motion: MOTION.sleep, kind: SLEEP.trunk, pace: 0 },
  { name: 'sleep flat', motion: MOTION.sleep, kind: SLEEP.flat, pace: 0 },
];
/** The game's seeds run from 0 to 40, one a person. */
const SEEDS = [0, 0.37, 3.1, 7.77, 12.5, 19.94, 26.4, 33.3, 39.9];

const told = (d: Doing, t: number, seed: number, posture = 0): Required<FaceInput> => ({
  motion: d.motion,
  kind: d.kind,
  phase: d.pace * t,
  seconds: t,
  seed,
  damp: d.act ? (t % d.act) / d.act : 0,
  posture,
  beat: d.beat ? d.beat(t, seed) : 0,
});

describe('what a face does', () => {
  it("is the same in the shader as in the client's sums, whoever does whatever", () => {
    const q = shaderExpression();
    let n = 0;
    for (const d of DOINGS)
      for (const seed of SEEDS)
        for (const posture of [0.3, 0, -0.5, -1])
          for (let i = 0; i < 40; i++) {
            const o = told(d, i * 0.731 + seed, seed, posture);
            const a = q(o);
            const b = expression(o);
            for (const k of EXPRESSION_KEYS)
              expect(a[k], `${d.name} ${k} at ${o.seconds}`).toBeCloseTo(b[k], 6);
            n++;
          }
    expect(n).toBeGreaterThan(50000);
  });

  it('stays within what a face can do, for every doing, seed and moment', () => {
    const out: string[] = [];
    for (const d of DOINGS)
      for (const seed of SEEDS)
        for (let i = 0; i < 400; i++) {
          const e = expression(told(d, i * 0.173, seed, i % 3 === 0 ? -1 : 0));
          for (const k of EXPRESSION_KEYS) {
            const [lo, hi] = EXPRESSION_RANGE[k];
            if (!(e[k] >= lo && e[k] <= hi)) out.push(`${d.name} ${k}: ${e[k]}`);
          }
        }
    expect(out).toEqual([]);
  });

  it('never jumps between two frames, but where a doing begins', () => {
    // The most of its range a number may cross in a sixtieth of a second: a lid is down in a tenth, a syllable's
    // jaw in as much, and the rest of a face is slow.
    const most: Record<(typeof EXPRESSION_KEYS)[number], number> = {
      smile: 0.07,
      open: 0.16,
      purse: 0.1,
      lids: 0.26,
      brow: 0.1,
      frown: 0.07,
      look: 0.06,
    };
    const jumps: string[] = [];
    for (const d of DOINGS)
      for (const seed of SEEDS) {
        let last: Expression | null = null;
        let act = 0;
        for (let i = 0; i < 60 * 24; i++) {
          const o = told(d, i / 60, seed);
          const e = expression(o);
          // (An act that starts over is a new one.)
          const again = d.act !== undefined && o.damp < act;
          act = o.damp;
          if (last && !again)
            for (const k of EXPRESSION_KEYS)
              if (!(Math.abs(e[k] - last[k]) < most[k]))
                jumps.push(`${d.name} ${k} at ${(i / 60).toFixed(2)}, seed ${seed}: ${last[k]} to ${e[k]}`);
          last = { ...e };
        }
      }
    expect(jumps).toEqual([]);
  });

  it('has a mood for everything, and an act of standing begins and ends in the calm one', () => {
    for (const d of DOINGS) expect(MOODS[moodOf(d.motion, d.kind)], d.name).toBeDefined();
    for (const kind of TASK_KINDS) expect(MOODS[TASK_MOOD[kind]], `task ${kind}`).toBeDefined();
    const still = expression(
      told(
        DOINGS.find((d) => d.name === 'stand still')!,
        5,
        3.1,
      ),
    );
    for (const kind of [STAND.look, STAND.hips, STAND.stretch, STAND.sky, STAND.hat])
      for (const damp of [0, 1]) {
        const e = expression({ motion: MOTION.stand, kind, phase: 0, seconds: 5, seed: 3.1, damp });
        for (const k of EXPRESSION_KEYS)
          expect(e[k], `act ${kind} at ${damp}: ${k}`).toBeCloseTo(still[k], 6);
      }
  });

  it('says what each doing should: a smile for a wave, a frown over work, shut eyes asleep', () => {
    /** A number's mean over half a minute of a doing, over everybody. */
    const mean = (name: string, k: (typeof EXPRESSION_KEYS)[number], posture = 0): number => {
      const d = DOINGS.find((x) => x.name === name)!;
      let sum = 0;
      let n = 0;
      for (const seed of SEEDS)
        for (let i = 0; i < 300; i++, n++) sum += expression(told(d, i * 0.1, seed, posture))[k];
      return sum / n;
    };
    // Calm: a trace of a smile, the lids a quarter down, the mouth shut.
    for (const name of ['idle', 'walk', 'stand still', 'sit 0']) {
      expect(mean(name, 'smile'), name).toBeGreaterThan(0.05);
      expect(mean(name, 'smile'), name).toBeLessThan(0.3);
      expect(mean(name, 'lids'), name).toBeGreaterThan(0.2);
      expect(mean(name, 'lids'), name).toBeLessThan(0.4);
      expect(mean(name, 'open'), name).toBeCloseTo(0, 6);
    }
    for (const name of ['wave', 'waveStill', 'dance 0', 'clap', 'hop', 'skip'])
      expect(mean(name, 'smile'), name).toBeGreaterThan(0.65);
    for (const name of ['dance 0', 'hop', 'skip']) expect(mean(name, 'open'), name).toBeGreaterThan(0.15);
    for (const name of ['work 0', 'work 1', 'task 5', 'task 6']) {
      expect(mean(name, 'frown'), name).toBeGreaterThan(0.15);
      expect(mean(name, 'open'), name).toBeLessThan(-0.2);
      expect(mean(name, 'smile'), name).toBeLessThan(0.12);
    }
    expect(mean('sit 1', 'look')).toBeLessThan(-0.7);
    expect(mean('sit 1', 'lids')).toBeGreaterThan(mean('idle', 'lids') + 0.1);
    expect(mean('play 0', 'lids')).toBeGreaterThan(0.5);
    for (const name of ['sleep', 'sleep flat']) {
      expect(mean(name, 'lids'), name).toBe(1);
      expect(mean(name, 'open'), name).toBeGreaterThan(0.05);
    }
    // The weary droop: less of a smile, heavier lids.
    expect(mean('walk', 'smile', -1)).toBeLessThan(mean('walk', 'smile') - 0.2);
    expect(mean('walk', 'lids', -1)).toBeGreaterThan(mean('walk', 'lids') + 0.1);
  });

  it('gives a talker syllables with pauses between phrases, and a blinker no beat to blink by', () => {
    for (const seed of SEEDS) {
      let shut = 0;
      let wide = 0;
      let turns = 0;
      let was = 0;
      let up = true;
      for (let i = 0; i < 60 * 30; i++) {
        const { open } = expression({ motion: MOTION.talk, kind: 0, phase: 0, seconds: i / 60, seed });
        if (open < 0.03) shut++;
        if (open > 0.25) wide++;
        if (open > was !== up) {
          if (!up) turns++;
          up = !up;
        }
        was = open;
      }
      // Shut for a good part of the time, open for another, and three to six times a second in between.
      expect(shut / 1800, `seed ${seed}`).toBeGreaterThan(0.15);
      expect(wide / 1800, `seed ${seed}`).toBeGreaterThan(0.12);
      expect(turns / 30, `seed ${seed}`).toBeGreaterThan(1.8);
      expect(turns / 30, `seed ${seed}`).toBeLessThan(6);
      const at: number[] = [];
      let down = false;
      for (let i = 0; i < 60 * 60; i++) {
        const b = blink(i / 60, seed);
        if (b > 0.5 && !down) at.push(i / 60);
        down = b > 0.5;
      }
      const gaps = at.slice(1).map((v, i) => v - at[i]!);
      expect(at.length, `seed ${seed}`).toBeGreaterThan(12);
      expect(at.length, `seed ${seed}`).toBeLessThan(36);
      expect(Math.max(...gaps) - Math.min(...gaps), `seed ${seed}`).toBeGreaterThan(1.2);
    }
  });

  it("is in the near figures' shader and in no other", () => {
    const text = (near: boolean): string => {
      const s = {
        uniforms: {},
        vertexShader: ShaderLib.lambert.vertexShader,
        fragmentShader: ShaderLib.lambert.fragmentShader,
      } as unknown as Parameters<
        NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>
      >[0];
      createResidentMaterial(undefined, undefined, near).onBeforeCompile(s, null as never);
      return s.vertexShader;
    };
    expect(text(true)).toContain(expressionGlsl());
    expect(text(true)).toContain('qExpression(iMotion.x,');
    // (The full level's program has it behind the near level's own define, which only that level sets.)
    const v = text(false);
    const at = v.indexOf('void qExpression(');
    expect(v.lastIndexOf('#ifdef Q_RESIDENT_NEAR', at)).toBeGreaterThan(v.lastIndexOf('#endif', at));
    expect(v).not.toMatch(/\$\{|undefined|NaN/);
  });
});
