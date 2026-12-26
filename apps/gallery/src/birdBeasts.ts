// The birds and the cats on the beasts page (?scene=beasts&beast=hen, cock, goose, chick, crow, robin, duck, ...),
// posed as their layers pose them, a cell at a time on the wild ones' sheets (wildBeasts.ts has the options).
import {
  catNear,
  flierArt,
  fowlArt,
  newFlex,
  newFowlMatrices,
  newFowlPose,
  poseFowl,
  storkArt,
  waterfowlArt,
  type AnimalLevel,
  type FlierKind,
  type FowlKind,
  type FowlPose,
  type Waterfowl,
  type WildFrame,
} from '@qoti/art';
import { Color, Matrix4, type BufferGeometry } from 'three';
import type { WildBeast } from './wildBeasts';

type Clip = WildBeast['moves'][number];

/** One part of a bird for this frame. */
function put(f: WildFrame, geo: BufferGeometry, m: Matrix4): void {
  const i = f.n++;
  if (i >= f.m.length) {
    f.m.push(new Matrix4());
    f.tint.push(new Color());
    f.geo.push(geo);
    f.bend.push(newFlex());
  }
  f.geo[i] = geo;
  f.tint[i]!.set(1, 1, 1);
  f.m[i]!.copy(m);
}

const m0 = new Matrix4();
const m1 = new Matrix4();
const m2 = new Matrix4();
const fowlPose = newFowlPose();
const fowlM = newFowlMatrices();
const TAU = Math.PI * 2;

function fowlClip(
  kind: FowlKind,
  coat: number,
  name: string,
  o: { travel?: boolean; seconds: number; set: (p: FowlPose, at: number) => void },
): Clip {
  const stride = fowlArt(kind, coat).stride;
  return {
    name,
    travel: o.travel ? stride : 0,
    seconds: o.seconds,
    pose(level: AnimalLevel, at, base, out) {
      const a = fowlArt(kind, coat, level);
      Object.assign(fowlPose, newFowlPose());
      o.set(fowlPose, at);
      poseFowl(a, fowlPose, base, fowlM);
      put(out, a.body, fowlM.body);
      put(out, a.head, fowlM.head);
      put(out, a.leg, fowlM.legs[0]);
      put(out, a.leg, fowlM.legs[1]);
    },
  };
}

const fowl = (kind: FowlKind, coat: number, size: [number, number]): WildBeast => {
  const a = fowlArt(kind, coat);
  const goose = kind === 'goose' || kind === 'gosling';
  return {
    wild: kind as unknown as WildBeast['wild'],
    size,
    moves: [
      fowlClip(kind, coat, 'walk', {
        travel: true,
        seconds: a.stride / a.pace,
        set: (p, at) => {
          p.phase = at;
          p.move = 1;
        },
      }),
      fowlClip(kind, coat, 'peck', {
        seconds: 1.6,
        set: (p, at) => {
          p.down = goose
            ? 0.86 + 0.14 * Math.sin(at * TAU * 2)
            : at < 0.62
              ? 0.55 + 0.45 * Math.cos((at / 0.62) * TAU * 3 + Math.PI)
              : 0;
        },
      }),
    ],
    stills: [
      fowlClip(kind, coat, 'stand', { seconds: 4, set: () => {} }),
      fowlClip(kind, coat, 'look', { seconds: 4, set: (p) => (p.yaw = 0.7) }),
      fowlClip(kind, coat, 'sit', { seconds: 4, set: (p) => (p.sit = 1) }),
      fowlClip(kind, coat, 'call', { seconds: 2.6, set: (p, at) => (p.stretch = Math.sin(Math.PI * at)) }),
    ],
  };
};

/** A flying bird: its body and both wings, the big ones' hands on the arms. */
function flyClip(kind: FlierKind, seconds: number, beat: (at: number) => [arm: number, hand: number]): Clip {
  return {
    name: 'fly',
    travel: 0,
    seconds,
    pose(_level, at, base, out) {
      const a = flierArt(kind);
      m0.copy(base).multiply(m1.makeTranslation(0, 0.1, 0));
      put(out, a.body, m0);
      const [arm, hand] = beat(at);
      const [sx, sy, sz] = a.shoulder;
      for (const side of [1, -1]) {
        m1.copy(m0)
          .multiply(m2.makeTranslation(side * sx, sy, sz))
          .multiply(m2.makeRotationZ(side * arm))
          .multiply(m2.makeScale(side, 1, 1));
        put(out, a.wing, m1);
        if (a.tip && a.wrist)
          put(
            out,
            a.tip,
            m1.multiply(m2.makeTranslation(...a.wrist)).multiply(new Matrix4().makeRotationZ(hand)),
          );
      }
    },
  };
}

function perchClip(
  kind: FlierKind,
  name: string,
  seconds: number,
  o: { travel?: number; at: (at: number) => { bow?: number; roll?: number; up?: number; yaw?: number } },
): Clip {
  return {
    name,
    travel: o.travel ?? 0,
    seconds,
    pose(_level, at, base, out) {
      const a = flierArt(kind);
      const p = o.at(at);
      m0.copy(base)
        .multiply(m1.makeTranslation(0, p.up ?? 0, 0))
        .multiply(m1.makeRotationX(p.bow ?? 0))
        .multiply(m2.makeRotationZ(p.roll ?? 0));
      put(out, a.perch ?? a.body, m0);
      if (a.head && a.neck)
        put(
          out,
          a.head,
          m0
            .multiply(m1.makeTranslation(...a.neck))
            .multiply(m2.makeRotationY(p.yaw ?? 0))
            .multiply(m1.makeTranslation(-a.neck[0], -a.neck[1], -a.neck[2])),
        );
    },
  };
}

const still = (kind: FlierKind): Clip => perchClip(kind, 'perch', 4, { at: () => ({}) });

function swimClip(kind: Waterfowl, name: string, seconds: number, down: (at: number) => number): Clip {
  return {
    name,
    travel: 0,
    seconds,
    pose(_level, at, base, out) {
      const a = waterfowlArt(kind);
      put(out, a.body, base);
      const [x, y, z] = a.neck;
      put(
        out,
        a.head,
        m0
          .copy(base)
          .multiply(m1.makeTranslation(x, y, z))
          .multiply(m2.makeRotationX(down(at)))
          .multiply(m1.makeTranslation(-x, -y, -z)),
      );
    },
  };
}

const swimmer = (kind: Waterfowl, size: [number, number]): WildBeast => ({
  wild: kind as unknown as WildBeast['wild'],
  size,
  moves: [
    swimClip(kind, 'swim', 2, (at) => 0.1 * Math.sin(at * TAU)),
    swimClip(kind, 'dabble', 3, (at) => 1.5 * Math.min(1, Math.max(0, Math.sin(at * Math.PI) * 1.6 - 0.2))),
  ],
  stills: [swimClip(kind, 'rest', 4, () => 0)],
});

const COATS = ['ginger', 'gray', 'bib', 'cream'] as const;
const POSES = ['sit', 'loaf', 'curl'] as const;
const cat = (coat: number): WildBeast => {
  const clip = (k: number): Clip => ({
    name: `${POSES[k]!} ${COATS[coat]!}`,
    travel: 0,
    seconds: 6,
    pose(_level, _at, base, out) {
      put(out, catNear(k * 4 + coat), base);
    },
  });
  return {
    wild: 'cat' as unknown as WildBeast['wild'],
    size: [0.14, 0.16],
    moves: [clip(0)],
    stills: [clip(0), clip(1), clip(2)],
  };
};

const stork: WildBeast = {
  wild: 'stork' as unknown as WildBeast['wild'],
  size: [0.5, 0.54],
  moves: [
    {
      name: 'fly',
      travel: 0,
      seconds: 1.2,
      pose(level, at, base, out) {
        const a = storkArt(level);
        put(out, a.body, base);
        const part = (g: BufferGeometry, p: readonly [number, number, number], pitch: number): void =>
          put(
            out,
            g,
            m0
              .copy(base)
              .multiply(m1.makeTranslation(p[0], p[1], p[2]))
              .multiply(m2.makeRotationX(pitch))
              .multiply(m1.makeTranslation(-p[0], -p[1], -p[2])),
          );
        part(a.legs, a.hip, 1.42);
        part(a.ahead, a.neck, 0);
        const [sx, sy, sz] = a.shoulder;
        for (const side of [1, -1])
          put(
            out,
            a.wing,
            m0
              .copy(base)
              .multiply(m1.makeTranslation(side * sx, sy, sz))
              .multiply(m2.makeRotationZ(side * (0.1 + 0.5 * Math.sin(at * TAU))))
              .multiply(m1.makeScale(side, 1, 1)),
          );
      },
    },
  ],
  stills: [
    {
      name: 'stand',
      travel: 0,
      seconds: 4,
      pose(level, _at, base, out) {
        const a = storkArt(level);
        put(out, a.body, base);
        put(out, a.legs, base);
        put(out, a.head, base);
      },
    },
  ],
};

/** The birds and the cats, by name (BEASTS lists them). */
export const BIRD_BEASTS: Record<string, WildBeast> = {
  'cat-bib': cat(2),
  'cat-cream': cat(3),
  'cat-ginger': cat(0),
  'cat-gray': cat(1),
  chick: fowl('chick', 0, [0.05, 0.05]),
  cock: fowl('cock', 0, [0.19, 0.18]),
  crow: {
    wild: 'crow' as unknown as WildBeast['wild'],
    size: [0.17, 0.14],
    moves: [
      perchClip('rook', 'walk', 0.8, { travel: 0.09, at: (at) => ({ roll: 0.13 * Math.sin(at * TAU) }) }),
      flyClip('rook', 0.57, (at) => [0.12 + 0.62 * Math.sin(at * TAU), 0]),
    ],
    stills: [still('rook')],
  },
  drake: swimmer('drake', [0.18, 0.1]),
  duck: swimmer('duck', [0.18, 0.1]),
  duckling: swimmer('duckling', [0.18, 0.1]),
  goose: fowl('goose', 0, [0.32, 0.28]),
  'goose-flying': {
    wild: 'goose-flying' as unknown as WildBeast['wild'],
    size: [0.62, 0.3],
    moves: [
      flyClip('goose', 0.84, (at) => [Math.sin(at * TAU) * 0.42 + 0.12, Math.sin(at * TAU - 1) * 0.5 - 0.08]),
    ],
    stills: [flyClip('goose', 4, () => [0.12, 0])],
  },
  'goose-gray': fowl('goose', 1, [0.32, 0.28]),
  hen: fowl('hen', 0, [0.15, 0.135]),
  'hen-barred': fowl('hen', 2, [0.15, 0.135]),
  'hen-gold': fowl('hen', 3, [0.15, 0.135]),
  'hen-white': fowl('hen', 1, [0.15, 0.135]),
  kestrel: {
    wild: 'kestrel' as unknown as WildBeast['wild'],
    size: [0.4, 0.2],
    moves: [flyClip('kestrel', 0.2, (at) => [0.32 + 0.4 * Math.sin(at * TAU), 0])],
    stills: [flyClip('kestrel', 4, () => [0.2, 0])],
  },
  owl: {
    wild: 'owl' as unknown as WildBeast['wild'],
    size: [0.2, 0.18],
    moves: [
      flyClip('owl', 0.98, (at) => [0.16 + 0.5 * Math.sin(at * TAU), 0]),
      perchClip('owl', 'look', 4, { at: (at) => ({ yaw: 1.4 * Math.sin(at * TAU) }) }),
    ],
    stills: [still('owl')],
  },
  robin: {
    wild: 'robin' as unknown as WildBeast['wild'],
    size: [0.1, 0.075],
    moves: [
      perchClip('robin', 'hop', 0.22, { travel: 0.05, at: (at) => ({ up: 0.022 * Math.sin(at * Math.PI) }) }),
      perchClip('robin', 'peck', 0.9, { at: (at) => ({ bow: 0.95 * Math.max(0, Math.sin(at * TAU)) }) }),
      flyClip('robin', 0.12, (at) => [0.1 + 0.95 * Math.sin(at * TAU), 0]),
    ],
    stills: [still('robin')],
  },
  stork,
  swallow: {
    wild: 'swallow' as unknown as WildBeast['wild'],
    size: [0.3, 0.12],
    moves: [flyClip('swallow', 0.18, (at) => [Math.sin(at * TAU) * 0.75, 0])],
    stills: [flyClip('swallow', 4, () => [0.12, 0])],
  },
  swan: swimmer('swan', [0.28, 0.22]),
};
