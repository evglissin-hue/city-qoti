// The wild ones: the kinds there are, the parts each is drawn from at its two makes (`far`, and `near` up close), and the
// shapes they share. How each is made, and how it goes, is in a file of its own (wildMotion.ts lists them).
//
// Facing +z, standing on y 0, in tile units. A kind's parts are posed and bent every frame (flex.ts) and each is
// one instanced draw however many are about. One shape is shared between kinds: `stick`, a limb's bone (unit length
// down -y, radius 1, a knot at its foot), scaled to its bone and tinted by each that uses it: a rabbit's arms, a fox's
// arms and thighs, a heron's legs and toes, a roe buck's antlers and a fawn's spots.
import type { BufferGeometry } from 'three';
import { ShapeBuilder, type V3 } from '../geometry';
import { Makings, type Making, type Steps } from '../making';
import type { QuadLegs } from '../quadGait';
import type { AnimalLevel } from './animals';
import { Hide } from './coat';
import type { QuadLimbs } from './limbs';
import { badgerArt, hedgehogPiece, otterPiece, squirrelPiece } from './smallWild';
import { RABBIT, RABBIT_COATS, rabbitArt } from './rabbit';
import { DEER, deerArt, type DeerCoat } from './deer';
import { FOX, foxArt } from './fox';
import { HERON, heronArt } from './heron';

export { DEER, FOX, HERON, RABBIT, RABBIT_COATS };

export const WILD_KINDS = [
  'deer',
  'rabbit',
  'fox',
  'heron',
  'starling',
  'hare',
  'badger',
  'hedgehog',
  'otter',
  'squirrel',
] as const;
export type WildKind = (typeof WILD_KINDS)[number];

/** The named parts of a wild animal (`stick` is every kind's, and a hare has a rabbit's `haunch`, `hind` and `fore`). */
export type WildPart =
  | 'body'
  | 'head'
  | 'ear'
  | 'haunch'
  | 'hind'
  | 'fore'
  | 'brush'
  | 'wing'
  | 'stick'
  | 'upper'
  | 'upperHind'
  | 'lower'
  /** The other thing one drawn whole does: a hedgehog's ball, a squirrel's run, an otter's float. */
  | 'other';

export interface WildArt {
  /** The body (for the starling, everything). */
  body: BufferGeometry;
  /** The head with its neck, turning about `neck`. */
  head?: BufferGeometry;
  /** The heron's wing, spread (`parts.wing`). */
  wing?: BufferGeometry;
  /** Where the legs meet the body (front left, front right, hind left, hind right). */
  hips: V3[];
  neck: V3;
  /** The heron's right shoulder (mirrored in x for the left). */
  shoulder: V3;
  /** Ground covered by one natural stride, tiles. */
  stride: number;
  /** Radius for a soft ground shadow (0 for none). */
  shadow: number;
  /** Every part by name, for kits/wildMotion.ts. */
  parts: Partial<Record<WildPart, BufferGeometry>>;
  /** The legs of one that goes on quadGait.ts's gaits, and their parts (kits/limbs.ts). */
  legs?: QuadLegs;
  limbs?: QuadLimbs;
  /** The tints its shared parts take: the coat's on its arms and haunches, and its feet's. */
  fur?: number;
  foot?: number;
  /** The near make (small things, a heron's toes, a fawn's spots, are drawn only up close). */
  near?: boolean;
}

// ---------------------------------------------------------------- the shared parts

let bone: BufferGeometry | undefined;

/**
 * The shared stick: a limb's bone from its top at the origin down to y -1, radius 1 at the top, full through its top
 * third (the muscle), slim below, with a small ball at the end (a paw, a joint). White: each instance is scaled to its
 * bone and tinted. One geometry for every kind at both makes, so one draw; 42 triangles, open at the top, which what
 * it hangs from hides.
 */
export function wildStick(): BufferGeometry {
  if (bone) return bone;
  const rows: [number, number][] = [
    [0.03, 0.9],
    [-0.22, 0.98],
    [-0.62, 0.58],
    [-0.98, 0.47],
    [-1.05, 0],
  ];
  const h = new Hide(0.3, 0.32).wear('hide');
  h.skin({
    rings: rows.map(([y, r]) => ({ p: [0, y, 0] as V3, rx: r, ry: r })),
    seg: 6,
    up: [0, 0, 1],
    paint: 0xffffff,
  });
  bone = h.build();
  return bone;
}

// eslint-disable-next-line require-yield -- (A few triangles: there is nothing to stop for.)
function* starling(): Steps<WildArt> {
  const s = new ShapeBuilder();
  const hex = 0x26262c;
  // A dart: swept wings and a short body, seen from below or afar.
  s.tri([0, 0, 0.08], [0.12, 0, -0.03], [0, 0, -0.02], hex, [0, 1, 0]);
  s.tri([0, 0, 0.08], [0, 0, -0.02], [-0.12, 0, -0.03], hex, [0, 1, 0]);
  s.tri([0, 0, 0.08], [0, 0, -0.02], [0.12, 0, -0.03], hex, [0, -1, 0]);
  s.tri([0, 0, 0.08], [-0.12, 0, -0.03], [0, 0, -0.02], hex, [0, -1, 0]);
  s.tri([0.025, 0, -0.02], [-0.025, 0, -0.02], [0, 0, -0.08], hex, [0, 1, 0]);
  const body = s.build(false);
  return { body, hips: [], neck: [0, 0, 0], shoulder: [0, 0, 0], stride: 1, shadow: 0, parts: { body } };
}

/** One drawn whole, in two shapes. */
function* whole(
  piece: (level: AnimalLevel, other: boolean) => Steps<BufferGeometry>,
  shadow: number,
  level: AnimalLevel,
): Steps<WildArt> {
  const body = yield* piece(level, false);
  yield;
  const other = yield* piece(level, true);
  return {
    body,
    hips: [],
    neck: [0, 0, 0],
    shoulder: [0, 0, 0],
    stride: 0.1,
    shadow,
    parts: { body, other },
    near: level === 'near',
  };
}

const BUILD: Record<WildKind, (level: AnimalLevel, coat: DeerCoat) => Steps<WildArt>> = {
  deer: (level, coat) => deerArt(level, wildStick(), coat),
  rabbit: (level) => rabbitArt(level, wildStick()),
  hare: (level) => rabbitArt(level, wildStick(), true),
  fox: (level) => foxArt(level, wildStick()),
  heron: (level) => heronArt(level, wildStick()),
  starling,
  badger: (level) => badgerArt(level),
  hedgehog: (level) => whole(hedgehogPiece, 0.035, level),
  otter: (level) => whole(otterPiece, 0, level),
  squirrel: (level) => whole(squirrelPiece, 0.03, level),
};
const WILD = new Makings(
  (kind: WildKind, level: AnimalLevel, coat: DeerCoat) =>
    `${kind}:${kind === 'starling' ? 'far' : level}:${kind === 'deer' ? coat : ''}`,
  (kind, level, coat) => BUILD[kind](level, coat),
);

/** The making of what `wildArt` gives, for whoever has a moment to spare for it. */
export const wildMaking = (
  kind: WildKind,
  level: AnimalLevel = 'far',
  coat: DeerCoat = 'summer',
): Making<WildArt> => WILD.of(kind, level, coat);

/**
 * The parts of one wild animal at a make (`far`, or `near` up close; the starling has one), a roe in
 * the coat of the season, built once; the layer clones what it instances.
 */
export function wildArt(kind: WildKind, level: AnimalLevel = 'far', coat: DeerCoat = 'summer'): WildArt {
  return wildMaking(kind, level, coat).get();
}
