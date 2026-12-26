// The faces sheet (?scene=people&sheet=faces): heads close up, a row a person and a column a doing, so what a face
// does can be read across the valley's people (men, women, children and elders, all six skins, bearded and bare)
// and across a day. With `&clip=1` it is a moving picture (clip.ts).
//   &who=0,1,14       people by number (`SITTERS` below: the people sheet's twelve and a few more); all by default
//   &moods=talk,wave  the columns by name (`MOODS` below)
//   &views=front,quarter,side,below,above   each mood seen from each
//   &t=0.6            the moment of a still sheet, seconds
//   &zoom=0.5         nearer (under 1) or further off; &px=60 every head that many pixels high (40 to 120 is
//                     what a face has on the evening walk)
//   &up=-10           looks that much higher or lower (thousandths of a figure unit: a head is 41 high)
//   &level=full       the full level's face, for the change from one to the other
//   &hats=1           hats on; &bare=1 no clothes over the body either
//   &weary=1          everybody tired (a posture well below 0)
//   &labels=0         without the words
import {
  GAIT_NONE,
  GREET,
  HOLD_PAPER,
  MOTION,
  RIG,
  RIG_PIVOTS,
  residentLook,
  SIT_GROUND,
  SIT_MOUTH,
  SLEEP,
  STAND,
  TASK,
  type Gait,
  type PropKind,
  type ResidentDetail,
  type ResidentLook,
} from '@qoti/art';
import { Group, PerspectiveCamera, type Material } from 'three';
import { clip } from './clip';
import type { Figure, MotionPage } from './figures';
import { makePerson, oneOfTwelve, sitter } from './people';

/** What a figure is told at a moment (seconds) of a doing: its motion, phase, kind and gait. */
interface Doing {
  motion: number;
  kind?: number;
  phase?: (t: number) => number;
  gait?: (t: number) => Partial<Gait>;
  prop?: PropKind;
  /** Where the head goes in it, figure units up and forward (a bow carries it down and out). */
  at?: readonly [up: number, out: number];
}

/** A small act of standing: `long` seconds of it, then a rest, over and over. */
const act = (kind: number, long: number, rest: number): Doing => ({
  motion: MOTION.stand,
  kind,
  gait: (t) => ({ damp: Math.min(1, (t % (long + rest)) / long) }),
});

export const MOODS: Record<string, Doing> = {
  stand: { motion: MOTION.stand, phase: (t) => Math.sin(t * 0.4) },
  look: act(STAND.look, 3.4, 1),
  walk: { motion: 1, phase: (t) => t * 5.6 },
  idle: { motion: 0 },
  talk: { motion: MOTION.talk },
  wave: act(STAND.wave, 1.3, 0.9),
  hail: { motion: MOTION.wave, phase: (t) => t * 5.6 },
  nod: { motion: MOTION.wave, kind: 4 * GREET.nod, phase: (t) => t * 5.6 },
  dance: { motion: MOTION.dance, phase: (t) => t * 4.2 },
  ring: { motion: MOTION.dance, kind: 1, phase: (t) => t * 4.2 },
  clap: { motion: MOTION.clap, phase: (t) => t * 4.2 },
  hop: { motion: 3 },
  throw: { motion: MOTION.throw, phase: (t) => t * 4.2 },
  skip: { motion: MOTION.skip, phase: (t) => t * 9 },
  fiddle: { motion: MOTION.play, kind: 0, phase: (t) => t * 4.2, at: [-0.002, 0.004] },
  recorder: { motion: MOTION.play, kind: 4, phase: (t) => t * 4.2, prop: 'recorder', at: [-0.002, 0.004] },
  whistle: { motion: MOTION.play, kind: 5, phase: (t) => t * 4.2 },
  hammer: { motion: 4, kind: 0, at: [-0.002, 0.008] },
  dig: { motion: 4, kind: 1, at: [-0.008, 0.028] },
  stir: { motion: 4, kind: 2, at: [-0.003, 0.01] },
  sweep: { motion: 4, kind: 3, at: [-0.002, 0.006], prop: 'broom' },
  chop: { motion: MOTION.task, kind: TASK.chop, at: [-0.004, 0.012] },
  snip: { motion: MOTION.task, kind: TASK.snip, at: [-0.002, 0.006] },
  warm: { motion: MOTION.task, kind: TASK.warm },
  reach: { motion: MOTION.reach, at: [0, -0.008] },
  read: { motion: MOTION.sit, kind: 1, prop: 'paper', at: [0, 0.003] },
  crier: { motion: MOTION.hold, kind: HOLD_PAPER, prop: 'paper' },
  pipe: { motion: MOTION.sit, kind: 2, prop: 'pipe', at: [0, 0.006] },
  cup: { motion: MOTION.sit, kind: SIT_MOUTH, prop: 'cup', at: [0, 0.006] },
  crust: { motion: MOTION.sit, kind: SIT_MOUTH + SIT_GROUND, prop: 'crust', at: [-0.001, 0.008] },
  sit: { motion: MOTION.sit, at: [0, 0.006] },
  sleep: { motion: MOTION.sleep, kind: SLEEP.trunk, at: [-0.003, 0.012] },
  sleepflat: { motion: MOTION.sleep, kind: SLEEP.flat },
};

const VIEWS: Record<string, { yaw: number; pitch: number }> = {
  front: { yaw: 0, pitch: 0.03 },
  quarter: { yaw: 0.7, pitch: 0.05 },
  side: { yaw: Math.PI / 2, pitch: 0.03 },
  other: { yaw: -0.75, pitch: 0.05 },
  above: { yaw: 0.35, pitch: 0.55 },
  below: { yaw: 0.3, pitch: -0.35 },
  back: { yaw: Math.PI - 0.5, pitch: 0.1 },
};

/** Who sits: the people sheet's twelve, then more whose faces those leave out. */
const SITTERS: readonly (() => ReturnType<typeof oneOfTwelve>)[] = [
  ...Array.from({ length: 12 }, (_, i) => () => oneOfTwelve(i)),
  // 12 on: a clean-shaven dark man, a fair old woman, a fair boy, a dark young woman, a bald man with a mustache.
  () =>
    sitter({ species: 'badger', stage: 'adult', woman: false, skin: 5, style: 'crop', beard: 'none' }, 13),
  () => sitter({ species: 'mouse', stage: 'elder', woman: true, skin: 0, style: 'bob' }, 14),
  () => sitter({ species: 'otter', stage: 'child', woman: false, skin: 0, style: 'part' }, 15),
  () => sitter({ species: 'fox', stage: 'young', woman: true, skin: 4, style: 'curls' }, 16),
  () => sitter({ species: 'fox', stage: 'elder', woman: false, skin: 1, beard: 'mustache', bald: true }, 17),
];

const DEFAULT_MOODS = 'stand,walk,talk,wave,dance,hop,fiddle,hammer,chop,read,pipe,sleep';

export function buildFacesPage(q: URLSearchParams, material: Material, nearMaterial: Material): MotionPage {
  const group = new Group();
  const level: ResidentDetail = q.get('level') === 'full' ? 'full' : 'near';
  const who = (q.get('who') ?? SITTERS.map((_, i) => i).join(',')).split(',').map(Number);
  const moods = (q.get('moods') ?? DEFAULT_MOODS).split(',').filter((m) => MOODS[m]);
  const views = (q.get('views') ?? 'front').split(',').filter((v) => VIEWS[v]);
  const zoom = Number(q.get('zoom') ?? 1);
  const px = Number(q.get('px') ?? 0);
  const up = Number(q.get('up') ?? 0) / 1000;
  const t0 = Number(q.get('t') ?? 0.6);
  const weary = q.get('weary') === '1' ? -0.8 : 0;
  interface Sitter {
    look: ResidentLook;
    figures: Map<string, Figure>;
    seed: number;
    name: string;
  }
  const people: Sitter[] = who.map((n) => {
    const input = SITTERS[n % SITTERS.length]!();
    const look = residentLook(input);
    if (q.get('hats') !== '1') look.extras = look.extras.filter((e) => !e.kind.startsWith('hat:'));
    if (q.get('bare') === '1') look.extras.length = 0;
    return {
      look,
      figures: new Map(),
      // The game's seeds run from 0 to 40, one a person.
      seed: Number(q.get('seed') ?? (n * 6.37 + 1.3) % 40),
      name: `${n} ${input.stage} ${look.woman ? 'w' : 'm'}`,
    };
  });
  const figure = (p: Sitter, prop?: PropKind): Figure => {
    const key = prop ?? '';
    let f = p.figures.get(key);
    if (!f) {
      f = makePerson(
        p.look,
        level === 'near' ? nearMaterial : material,
        level,
        p.seed,
        prop ? { kind: prop, color: 0x7a9cc6 } : null,
      );
      f.group.visible = false;
      group.add(f.group);
      p.figures.set(key, f);
    }
    return f;
  };
  const cells = people.flatMap((p) =>
    moods.flatMap((m) =>
      views.map((v) => ({ p, doing: MOODS[m]!, view: VIEWS[v]!, label: `${p.name} ${m}` })),
    ),
  );
  const cols = Number(q.get('cols') ?? moods.length * views.length);
  const rows = Math.ceil(cells.length / cols);
  const camera = new PerspectiveCamera(14, 1, 0.01, 60);
  const labels = document.createElement('div');
  labels.style.cssText =
    'position:fixed;inset:0;pointer-events:none;font:10px/1.2 system-ui,sans-serif;color:#1c2a16';
  if (q.get('labels') !== '0') document.body.appendChild(labels);
  let labeled = '';
  return {
    group,
    cols,
    rows,
    text: `faces (${level}): ${moods.join(', ')}`,
    draw(renderer, scene, setTime, width, height) {
      const cw = width / cols;
      const ch = height / rows;
      const key = `${width}x${height}`;
      if (key !== labeled) {
        labeled = key;
        labels.replaceChildren(
          ...cells.map((c, i) => {
            const d = document.createElement('div');
            d.textContent = c.label;
            d.style.cssText = `position:absolute;left:${(i % cols) * cw + 4}px;top:${Math.floor(i / cols) * ch + 3}px`;
            return d;
          }),
        );
      }
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setScissorTest(true);
      cells.forEach((c, i) => {
        for (const p of people) for (const f of p.figures.values()) f.group.visible = false;
        const fig = figure(c.p, c.doing.prop);
        fig.group.visible = true;
        const t = t0 + clip.t * (q.get('clip') === '1' ? 1 : 0);
        const gait: Gait = { ...GAIT_NONE, ...c.doing.gait?.(t) };
        if (weary) gait.posture = weary;
        fig.pose(c.doing.motion, c.doing.phase?.(t) ?? 0, 4 * (c.doing.kind ?? 0), gait);
        setTime(t);
        // The middle of the head, on its neck.
        const { scale, headScale } = c.p.look;
        const [, ny, nz] = RIG_PIVOTS[RIG.head];
        const cy = (ny + 0.0225 * headScale[1] + (c.doing.at?.[0] ?? 0) + up) * scale[1];
        const cz = (nz + (c.doing.at?.[1] ?? 0)) * scale[2];
        const tall = 0.0415 * headScale[1] * scale[1];
        const dist = px > 0 ? (tall * ch) / (px * 2 * Math.tan((camera.fov * Math.PI) / 360)) : 0.27 * zoom;
        const flat = Math.cos(c.view.pitch) * dist;
        camera.position.set(
          Math.sin(c.view.yaw) * flat,
          cy + Math.sin(c.view.pitch) * dist,
          cz + Math.cos(c.view.yaw) * flat,
        );
        camera.lookAt(0, cy, cz);
        const x = (i % cols) * cw;
        const y = height - (Math.floor(i / cols) + 1) * ch;
        renderer.setViewport(x, y, cw, ch);
        renderer.setScissor(x, y, cw, ch);
        renderer.render(scene, camera);
      });
      renderer.setScissorTest(false);
    },
  };
}
