// The birds and the cats on the beasts page (?scene=beasts&beast=hen, cock, goose, chick, crow, robin, duck, ...),
// posed as their layers pose them, a cell at a time on the wild ones' sheets (wildBeasts.ts has the options).
import {
  beatWings,
  catArt,
  clearFlex,
  flierArt,
  fowlArt,
  newFlex,
  newFowlMatrices,
  newFowlPose,
  poseFowl,
  setJoint,
  setNeck,
  storkArt,
  waterfowlArt,
  type AnimalLevel,
  type Flex,
  type FlierKind,
  type FowlArt,
  type FowlKind,
  type FowlPose,
  type Waterfowl,
  type WildFrame,
} from '@qoti/art';
import { Color, Matrix4, type BufferGeometry } from 'three';
import type { WildBeast } from './wildBeasts';

type Clip = WildBeast['moves'][number];

/** One part of a bird for this frame, bent if it is. */
function put(f: WildFrame, geo: BufferGeometry, m: Matrix4, bend?: Readonly<Flex>): void {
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
  const x = f.bend[i]!;
  if (!bend) clearFlex(x);
  else
    for (let k = 0; k < 4; k++) {
      x.f[k] = bend.f[k]!;
      x.at[k] = bend.at[k]!;
    }
}

const m0 = new Matrix4();
const m1 = new Matrix4();
const m2 = new Matrix4();
const fowlPose = newFowlPose();
const fowlM = newFowlMatrices();
const flex = newFlex();
const TAU = Math.PI * 2;

/** A bird on its feet: its body with the neck curving out of it, and its two legs. */
function onFeet(a: FowlArt, pose: FowlPose, base: Matrix4, out: WildFrame): void {
  poseFowl(a, pose, base, fowlM);
  put(out, a.body, fowlM.body, fowlM.bend.body);
  put(out, a.leg, fowlM.legs[0], fowlM.bend.legs[0]);
  put(out, a.leg, fowlM.legs[1], fowlM.bend.legs[1]);
}

function feetClip(
  art: (level: AnimalLevel) => FowlArt,
  name: string,
  o: { travel?: boolean; seconds: number; set: (p: FowlPose, at: number) => void },
): Clip {
  return {
    name,
    travel: o.travel ? art('far').stride : 0,
    seconds: o.seconds,
    pose(level, at, base, out) {
      Object.assign(fowlPose, newFowlPose());
      o.set(fowlPose, at);
      onFeet(art(level), fowlPose, base, out);
    },
  };
}
const fowlClip = (kind: FowlKind, coat: number, name: string, o: Parameters<typeof feetClip>[2]): Clip =>
  feetClip((level) => fowlArt(kind, coat, level), name, o);
const perchClip = (kind: FlierKind, name: string, o: Parameters<typeof feetClip>[2]): Clip =>
  feetClip((level) => flierArt(kind, level).perch!, name, o);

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

/** A bird on the wing: a beat of `seconds`, or held to glide (`power` 0). */
function flyClip(kind: FlierKind, seconds: number, power = 1): Clip {
  return {
    name: power ? 'fly' : 'glide',
    travel: 0,
    seconds,
    pose(level, at, base, out) {
      const a = flierArt(kind, level);
      const up = beatWings(kind, a.wing, at, power, flex);
      put(out, a.body, m0.copy(base).multiply(m1.makeTranslation(0, 0.1 + up, 0)), flex);
    },
  };
}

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
  const clip = (k: number, look = 0): Clip => ({
    name: `${POSES[k]!} ${COATS[coat]!}`,
    travel: 0,
    seconds: 6,
    pose(_level, at, base, out) {
      const a = catArt(k * 4 + coat);
      const { y, z, length, way } = a.neck;
      put(out, a.body, base, setNeck(flex, y, z, length, way, 0, look * Math.sin(at * TAU), 0));
      const f = a.flick;
      put(
        out,
        a.tail,
        base,
        setJoint(flex, f.y, f.z, 0.008, f.way, -0.5 * look * Math.max(0, Math.sin(at * TAU * 3))),
      );
    },
  });
  return {
    wild: 'cat' as unknown as WildBeast['wild'],
    size: [0.14, 0.16],
    moves: [clip(0, 0.9)],
    stills: [clip(0), clip(1), clip(2)],
  };
};

const storkStill = (name: string, set: (at: number) => [neck: number, yaw: number, head: number]): Clip => ({
  name,
  travel: 0,
  seconds: 4,
  pose(level, at, base, out) {
    const a = storkArt(level);
    const [neck, yaw, head] = set(at);
    put(out, a.body, base, setNeck(flex, a.neck.y, a.neck.z, a.neck.length, a.neck.way, neck, yaw, head));
    put(out, a.legs, base);
  },
});
const stork: WildBeast = {
  wild: 'stork' as unknown as WildBeast['wild'],
  size: [0.5, 0.54],
  moves: [
    {
      name: 'fly',
      travel: 0,
      seconds: 1.2,
      pose(level, at, base, out) {
        const a = storkArt(level).air;
        const up = beatWings('stork', a.wing, at, 1, flex);
        put(out, a.body, m0.copy(base).multiply(m1.makeTranslation(0, 0.2 + up, 0)), flex);
      },
    },
    storkStill('clatter', (at) => [
      -2.5 * Math.sin(Math.PI * at) ** 0.5,
      0,
      -0.5 * Math.sin(Math.PI * at) ** 0.5,
    ]),
  ],
  stills: [storkStill('stand', () => [0, 0, 0]), storkStill('look', () => [0, 0.8, 0])],
};

/** A caw: the crow bows into it twice, its bill thrown forward. */
function caw(p: FowlPose, at: number): void {
  const k = Math.max(0, Math.sin(at * TAU * 2)) ** 0.7;
  p.tip = 0.3 * k;
  p.stretch = -0.55 * k;
}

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
      perchClip('rook', 'walk', {
        travel: true,
        seconds: 0.7,
        set: (p, at) => ((p.phase = at), (p.move = 1)),
      }),
      perchClip('rook', 'peck', {
        seconds: 1.4,
        set: (p, at) => (p.down = Math.max(0, Math.sin(at * TAU)) ** 0.6),
      }),
      perchClip('rook', 'caw', { seconds: 1.2, set: (p, at) => caw(p, at) }),
      flyClip('rook', 0.57),
    ],
    stills: [perchClip('rook', 'stand', { seconds: 4, set: () => {} }), flyClip('rook', 4, 0)],
  },
  drake: swimmer('drake', [0.18, 0.1]),
  duck: swimmer('duck', [0.18, 0.1]),
  duckling: swimmer('duckling', [0.18, 0.1]),
  goose: fowl('goose', 0, [0.32, 0.28]),
  'goose-flying': {
    wild: 'goose-flying' as unknown as WildBeast['wild'],
    size: [0.62, 0.3],
    moves: [flyClip('goose', 0.84)],
    stills: [flyClip('goose', 4, 0)],
  },
  'goose-gray': fowl('goose', 1, [0.32, 0.28]),
  hen: fowl('hen', 0, [0.15, 0.135]),
  'hen-barred': fowl('hen', 2, [0.15, 0.135]),
  'hen-gold': fowl('hen', 3, [0.15, 0.135]),
  'hen-white': fowl('hen', 1, [0.15, 0.135]),
  kestrel: {
    wild: 'kestrel' as unknown as WildBeast['wild'],
    size: [0.4, 0.2],
    moves: [flyClip('kestrel', 0.2)],
    stills: [flyClip('kestrel', 4, 0)],
  },
  owl: {
    wild: 'owl' as unknown as WildBeast['wild'],
    size: [0.2, 0.18],
    moves: [
      flyClip('owl', 0.98),
      perchClip('owl', 'look', { seconds: 4, set: (p, at) => (p.yaw = 1.4 * Math.sin(at * TAU)) }),
    ],
    stills: [perchClip('owl', 'perch', { seconds: 4, set: () => {} })],
  },
  robin: {
    wild: 'robin' as unknown as WildBeast['wild'],
    size: [0.1, 0.075],
    moves: [
      perchClip('robin', 'hop', { seconds: 0.3, set: (p, at) => (p.hop = 0.9 * Math.sin(at * Math.PI)) }),
      perchClip('robin', 'peck', {
        seconds: 0.9,
        set: (p, at) => (p.down = Math.max(0, Math.sin(at * TAU)) ** 0.6),
      }),
      flyClip('robin', 0.12),
    ],
    stills: [perchClip('robin', 'perch', { seconds: 4, set: () => {} })],
  },
  stork,
  swallow: {
    wild: 'swallow' as unknown as WildBeast['wild'],
    size: [0.3, 0.12],
    moves: [flyClip('swallow', 0.18)],
    stills: [flyClip('swallow', 4, 0)],
  },
  swan: swimmer('swan', [0.28, 0.22]),
};
