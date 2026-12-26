// The beasts page (?scene=beasts): any registered four-legged animal, standing and moving, as
// contact sheets drawn a cell at a time (as the people's motion page in figures.ts).
//
//   ?scene=beasts&beast=sheep                   the motion sheet: each gait, eight frames a cycle, side
//                                               and three-quarter; then the resting poses
//   &sheet=stand                                the standing sheet: side, three-quarter, front, above;
//                                               near and far makes, close and at game size
//   &level=near|far  &gaits=walk,trot  &marks=0 the make, which gaits, and no dots where feet planted
//   &clip=1 &views=side,quarter &cols=2         the same as moving pictures, a cell a motion (clip.ts)
//   &off=1                                      from the beast's other side; &map=5 which map a pied hide wears
//
// To add an animal, one line in `BEASTS`: its parts at a make (`body`, `head` and `neck` if it has
// one, `legs` from quadGait.ts and `limbs` from kits/limbs.ts) and the gaits and rests it has.
// An animal may also bring its own gaits (`ownGaits`), poses and short acts of its own as rows
// of frames (`acts`), and parts beyond the body, head and legs (`extra`: a dog's ears and tail),
// posed with the rest by its `dress`.
import {
  animalArt,
  cartGait,
  cartStrides,
  dogArt,
  DOG_GAITS,
  dogGait,
  dogLookFor,
  dogRest,
  dogScratch,
  dogShake,
  dogStretch,
  dogStride,
  newDogLook,
  newDogMatrices,
  newDogPose,
  poseDog,
  wolfArt,
  type DogArt,
  type DogGait,
  type DogLegs,
  type DogMatrices,
  type DogPose,
  type DogRest,
  type QuadGaitDef,
  flexAttributes,
  poseQuad,
  poseTail,
  QUAD_GAITS,
  quadGait,
  quadHeight,
  quadRest,
  quadStride,
  newStockLook,
  newStockMatrices,
  newStockMood,
  poseFarmBeast,
  stockDown,
  stockGait,
  stockLook,
  stockStep,
  writeFlex,
  type StockKind,
  type StockMood,
  type AnimalArt,
  type AnimalGuise,
  type AnimalKind,
  type AnimalLevel,
  type Flex,
  type Poll,
  type QuadGaitName,
  type QuadLegs,
  type QuadLimbs,
  type QuadPose,
  type QuadRestName,
  type V3,
} from '@qoti/art';
import {
  CanvasTexture,
  CircleGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { BIRD_BEASTS } from './birdBeasts';
import { clip } from './clip';
import { buildWildPage, WILD_BEASTS, type WildBeast } from './wildBeasts';

/** An animal's parts at one make, as the beasts page draws them. */
export interface BeastArt {
  body: BufferGeometry;
  head?: BufferGeometry;
  neck?: V3;
  legs: QuadLegs;
  /** (With a lower part of its own for the hind legs, where it has one.) */
  limbs: QuadLimbs & { lowerHind?: BufferGeometry | null };
  /** A tail of its own hanging from `tailRoot` (near), and the head's pitch that reaches the grass. */
  tail?: BufferGeometry;
  tailRoot?: V3;
  tailWhip?: { length: number; way: number };
  graze?: number;
  grazePoll?: number;
  poll?: Poll;
  /** Parts riding the body beyond the head (a dog's ears and tail), posed by the beast's `dress`. */
  extra?: BufferGeometry[];
}

/** One of an animal's own gaits: its timings, and the speed (tiles a second) and stride to show it at. */
export interface OwnGait {
  name: string;
  def: QuadGaitDef;
  speed: number;
  stride: number;
  /** Posed its own way (a dog's legs have a joint more), not by the shared `quadGait`. */
  pose?(out: QuadPose, phase: number): QuadPose;
}

/** A pose or short act of an animal's own: `frames` cells through it (1 for a still pose), `t` 0 to 1 through it. */
export interface BeastAct {
  frames: number;
  pose(out: QuadPose, t: number): QuadPose;
}

/** One animal on the page: its parts at a make, its gaits and rests, and its speed in each gait (tiles a second). */
export interface Beast {
  make(level: AnimalLevel): BeastArt;
  gaits: QuadGaitName[];
  rests: QuadRestName[];
  speed?: Partial<Record<QuadGaitName, number>>;
  /** The head's pitch at rest (+ down), for an animal that carries its head low. */
  headPitch?: number;
  /** The ground a cycle covers in a gait (tiles), where the animal has its own (within the legs' reach). */
  stride?: Partial<Record<QuadGaitName, number>>;
  /** Its own way to stand at rest. */
  rest?(legs: QuadLegs, rest: QuadRestName, t: number, out: QuadPose): QuadPose;
  /** Its own gaits, shown instead of `gaits`. */
  ownGaits?(legs: QuadLegs): OwnGait[];
  /** Its own poses and acts, shown after the rests. */
  acts?(legs: QuadLegs): Record<string, BeastAct>;
  /** One of the farm's (stockMotion.ts): posed on the page's clock as the game's layers pose it. */
  stock?: StockKind;
  /**
   * Poses everything for a cell (the motion's name, `t` through it, the pose already made),
   * writing the body's, head's and legs' matrices and bends into `out` and the extra parts' matrices into `extra`;
   * gives how each of those bends.
   */
  dress?(
    art: BeastArt,
    pose: QuadPose,
    motion: string,
    t: number,
    base: Matrix4,
    out: DogMatrices,
    extra: Matrix4[],
  ): readonly Flex[];
}

/** A farm animal's art with its jointed legs. */
const farm = (a: AnimalArt): BeastArt & { art: AnimalArt } => ({
  art: a,
  body: a.body,
  head: a.head,
  neck: a.neck,
  tail: a.tail,
  tailRoot: a.tailRoot,
  tailWhip: a.tailWhip,
  graze: a.graze,
  grazePoll: a.grazePoll,
  poll: a.poll,
  ...a.quad!,
});
/** What a farm beast may be about on the page, and how far into it (0 to 1) at a second. */
const ABOUT: Record<string, (seconds: number) => Partial<StockMood>> = {
  graze: () => ({ graze: 1 }),
  look: () => ({ look: 1 }),
  chew: () => ({ rest: 1 }),
  sleep: () => ({ rest: 1, sleep: 1 }),
  // Down and up again, as slowly as they do it.
  down: (s) => ({ rest: Math.min(1, Math.max(0, 1.6 - Math.abs(((s / 9) % 1) * 4 - 2) * 1.4)) }),
  feed: () => ({ feed: 1 }),
  brace: () => ({ brace: 1 }),
};
/** One of the farm's own on the page: a kind, one of its breeds or coats, and what it wears or how old it is. */
const stock = (kind: AnimalKind, variant = 0, guise?: AnimalGuise): Beast => {
  const a = animalArt(kind, variant, 'far', guise);
  const young =
    guise === 'calf' || guise === 'kid' || guise === 'lamb' || guise === 'piglet' ? guise : undefined;
  const as: StockKind = young ?? (kind as StockKind);
  const legs = a.quad!.legs;
  const quick = as === 'lamb' || as === 'kid' || as === 'calf' ? 'bound' : 'canter';
  const names: QuadGaitName[] =
    kind === 'cow' && !young ? ['walk', 'trot'] : kind === 'pig' ? ['walk', 'trot'] : ['walk', 'trot', quick];
  return {
    make: (l) => farm(animalArt(kind, variant, l, guise)),
    gaits: [],
    rests: [],
    stock: as,
    ownGaits: () =>
      names.map((g) => {
        const speed =
          g === 'walk' ? a.pace : QUAD_GAITS[g].pace * quadHeight(legs) * (g === 'trot' ? 0.7 : 0.8);
        const stride =
          g === 'walk' ? Math.min(a.stride, quadStride(legs, 'walk', 1e3)) : quadStride(legs, g, speed);
        return { name: g, def: stockGait(as, g), speed, stride };
      }),
    acts: () =>
      Object.fromEntries(
        ['stand', 'cock', ...Object.keys(ABOUT)].map((name) => [
          name,
          { frames: 1, pose: (o: QuadPose) => o },
        ]),
      ),
  };
};

/** A dog's or the wolf's parts as the page draws them, its ears and tail as the extras. */
const canine = (a: DogArt): BeastArt =>
  ({
    body: a.body,
    head: a.head,
    neck: a.neck,
    ...a.quad,
    extra: a.ears ? [a.ears, a.tail] : [a.tail],
    dog: a,
  }) as BeastArt;

const DOG_SPEEDS: Record<DogGait, number> = { walk: 2.8, trot: 9, gallop: 20 };

/** A dog (or the wolf) on the page: its walk, trot and gallop, its rests and acts, posed as the pets layer poses it. */
const dogBeast = (make: (l: AnimalLevel) => DogArt): Beast => ({
  make: (l) => canine(make(l)),
  gaits: [],
  rests: ['stand'],
  rest: (legs, _rest, t, o) => dogRest(legs as DogLegs, 'stand', t, o as DogPose),
  ownGaits: (legs) =>
    (['walk', 'trot', 'gallop'] as const).map((name) => {
      const speed = DOG_SPEEDS[name] * quadHeight(legs);
      const { stride } = dogStride(legs, speed);
      return {
        name,
        def: DOG_GAITS[name],
        speed,
        stride,
        pose: (o, phase) => dogGait(legs as DogLegs, name, phase, stride, o as DogPose),
      };
    }),
  acts(quad) {
    const legs = quad as DogLegs;
    const still = (rest: DogRest): BeastAct => ({
      frames: 1,
      pose: (o, t) => dogRest(legs, rest, t, o as DogPose),
    });
    return {
      sit: still('sit'),
      down: still('down'),
      flop: still('flop'),
      curl: still('curl'),
      stretch: { frames: 8, pose: (o, t) => dogStretch(legs, t, o as DogPose) },
      shake: { frames: 8, pose: (o, t) => dogShake(legs, t, o as DogPose) },
      scratch: { frames: 8, pose: (o, t) => dogScratch(legs, t, o as DogPose) },
      sniff: still('stand'),
    };
  },
  dress(art, pose, motion, t, base, out, extra) {
    const a = (art as BeastArt & { dog: DogArt }).dog;
    const look = dogLookFor(motion, t, newDogLook());
    // (As the pets layer has it: a breed's own way of going, on the move.)
    const go = motion === 'walk' ? 0.6 : motion === 'trot' || motion === 'gallop' ? 1 : 0;
    look.neck += a.carriage.neck * go;
    look.tailLift += a.carriage.tail * go;
    poseDog(a, pose as DogPose, look, base, out);
    if (a.ears) extra[0]!.copy(out.ears);
    extra[a.ears ? 1 : 0]!.copy(out.tail);
    return a.ears ? [out.bend.ears, out.bend.tail] : [out.bend.tail];
  },
});

/** The registered animals, one line each (alphabetical). `-c4e` entries are the old animals, for befores. */
export const BEASTS: Record<string, Beast | WildBeast> = {
  // The birds and the cats (birdBeasts.ts).
  ...BIRD_BEASTS,
  badger: WILD_BEASTS.badger,
  calf: stock('cow', 0, 'calf'),
  collie: dogBeast((l) => dogArt(2, l)),
  'collie-red': dogBeast((l) => dogArt(3, l)),
  cow: stock('cow'),
  'cow-black': stock('cow', 1),
  'cow-fawn': stock('cow', 2),
  deer: WILD_BEASTS.deer,
  fox: WILD_BEASTS.fox,
  goat: stock('goat'),
  'goat-brown': stock('goat', 1),
  hare: WILD_BEASTS.hare,
  hedgehog: WILD_BEASTS.hedgehog,
  heron: WILD_BEASTS.heron,
  hound: dogBeast((l) => dogArt(6, l)),
  'hound-tricolor': dogBeast((l) => dogArt(7, l)),
  kid: stock('goat', 0, 'kid'),
  lamb: stock('sheep', 0, 'lamb'),
  otter: WILD_BEASTS.otter,
  pig: stock('pig'),
  'pig-ginger': stock('pig', 2),
  'pig-saddle': stock('pig', 1),
  piglet: stock('pig', 0, 'piglet'),
  pony: {
    ...stock('pony'),
    // The cart's gaits (cartGait.ts) at a walk, a trot and the road's 2.5 and 3.3 tiles a second.
    ownGaits: (legs) => {
      const w = Math.min(animalArt('pony').stride, quadStride(legs, 'walk', 1e3));
      return ([0.4, 1.1, 2.5, 3.3] as const).map((speed) => {
        const g = cartGait(legs, w, speed);
        const s = cartStrides(legs, w, speed);
        return {
          name: `${g} ${speed}`,
          def: stockGait('pony', g),
          speed,
          stride: s[g],
        };
      });
    },
  },
  'pony-black': stock('pony', 2),
  'pony-gray': stock('pony', 1),
  rabbit: WILD_BEASTS.rabbit,
  ram: stock('sheep', 1, 'ram'),
  sheep: stock('sheep'),
  'sheep-brown': stock('sheep', 2),
  'sheep-gray': stock('sheep', 1),
  shorn: stock('sheep', 0, 'shorn'),
  spaniel: dogBeast((l) => dogArt(4, l)),
  'spaniel-golden': dogBeast((l) => dogArt(5, l)),
  squirrel: WILD_BEASTS.squirrel,
  terrier: dogBeast((l) => dogArt(0, l)),
  'terrier-gray': dogBeast((l) => dogArt(1, l)),
  wolf: dogBeast((l) => wolfArt(0, l)),
};

/** The old farm animals: rigid legs swung from the hip in diagonal pairs, the body bobbing. */
const OLD: Record<string, (l: AnimalLevel) => AnimalArt> = {};

interface Parts {
  body: Mesh;
  head: Mesh | null;
  upper: Mesh[];
  lower: Mesh[];
  whole: Mesh[];
  /** The old one-piece legs (befores). */
  old: Mesh[];
  tail: Mesh | null;
  extra: Mesh[];
}

interface Cell {
  label: string;
  level: AnimalLevel;
  /** The view: yaw from the animal's left side (rad), pitch above level (rad), and distance in body lengths. */
  yaw: number;
  pitch: number;
  dist: number;
  pose: (out: QuadPose) => QuadPose;
  /** Ground covered so far (tiles, along +z), and the place the camera looks at along it. */
  travel: number;
  look: number;
  /** Draw the one-piece legs (far away). */
  whole?: boolean;
  /** Planted feet so far in the row (travel frame plus travel), to mark. */
  marks?: V3[];
  /** The head down to the grass. */
  graze?: boolean;
  /** The motion's name and the time through it, for a beast's `dress`. */
  motion: string;
  t: number;
  /** Set again from the page's clock before it is drawn (`&clip=1`). */
  live?: (seconds: number) => void;
}

export interface BeastPage {
  group: Group;
  text: string;
  draw(renderer: WebGLRenderer, scene: Scene, width: number, height: number): void;
}

/** A checker of 0.025 tile squares, to see a planted foot stay put. */
function checker(): Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 2;
  const g = c.getContext('2d')!;
  g.fillStyle = '#93b27c';
  g.fillRect(0, 0, 2, 2);
  g.fillStyle = '#84a56e';
  g.fillRect(0, 0, 1, 1);
  g.fillRect(1, 1, 1, 1);
  const map = new CanvasTexture(c);
  map.magFilter = NearestFilter;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(160, 160);
  map.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(new PlaneGeometry(8, 8), new MeshBasicMaterial({ map }));
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export function buildBeastPage(q: URLSearchParams, material: Material): BeastPage {
  const name = q.get('beast') ?? 'sheep';
  const entry = BEASTS[name] ?? BEASTS.sheep!;
  // The wild ones draw themselves (wildBeasts.ts).
  if ('wild' in entry) return buildWildPage(q, material, entry);
  const beast = entry;
  const group = new Group();
  group.add(checker());
  const old = OLD[name];
  const sheet = q.get('sheet') === 'stand' ? 'stand' : 'motion';
  const marks = q.get('marks') !== '0';
  const levels: AnimalLevel[] = ['near', 'far'];
  // Each mesh with a bend of its own (flex.ts), as the game's pools give every instance.
  const bends = new Map<Mesh, ReturnType<typeof flexAttributes>>();
  const bend = (m: Mesh | null, x?: Flex): void => {
    const a = m && bends.get(m);
    if (!a) return;
    writeFlex(a[0].array as Float32Array, a[1].array as Float32Array, 0, x);
    a[0].needsUpdate = a[1].needsUpdate = true;
  };
  const mesh = (source: BufferGeometry): Mesh => {
    const g = source.clone();
    const m = new Mesh(g, material);
    bends.set(m, flexAttributes(g));
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    group.add(m);
    return m;
  };
  const arts = new Map<AnimalLevel, BeastArt>();
  const parts = new Map<AnimalLevel, Parts>();
  for (const level of levels) {
    // The before's body and head are the old animal's; its legs are drawn rigid, as the game drew them.
    const a = old ? farm(old(level)) : beast.make(level);
    arts.set(level, a);
    const four = (g: BufferGeometry): Mesh[] => [0, 1, 2, 3].map(() => mesh(g));
    parts.set(level, {
      body: mesh(a.body),
      head: a.head ? mesh(a.head) : null,
      upper: [
        mesh(a.limbs.upperFore),
        mesh(a.limbs.upperFore),
        mesh(a.limbs.upperHind),
        mesh(a.limbs.upperHind),
      ],
      lower: [0, 1, 2, 3].map((k) => mesh((k > 1 && a.limbs.lowerHind) || a.limbs.lower)),
      whole: four(a.limbs.whole),
      old: old ? four(old(level).leg) : [],
      tail: a.tail ? mesh(a.tail) : null,
      extra: (a.extra ?? []).map(mesh),
    });
  }
  const dot = new CircleGeometry(0.006, 10).rotateX(-Math.PI / 2);
  const dotMaterial = new MeshBasicMaterial({ color: 0xc0392b });
  const dots: Mesh[] = [];

  const a0 = arts.get('near')!;
  a0.body.computeBoundingBox();
  const box = a0.body.boundingBox!.clone();
  if (a0.head) {
    a0.head.computeBoundingBox();
    box.union(a0.head.boundingBox!);
  }
  const zoom = Number(q.get('zoom') ?? 1);
  const length = Math.max(box.max.z - box.min.z, box.max.y) / zoom;
  const midZ = (box.max.z + box.min.z) / 2;
  const h = quadHeight(a0.legs);
  const oldArt = old?.('near');
  const speedOf = (g: QuadGaitName): number => beast.speed?.[g] ?? QUAD_GAITS[g].pace * h;
  const strideOf = (g: QuadGaitName): number =>
    oldArt
      ? oldArt.stride
      : Math.min(beast.stride?.[g] ?? Infinity, quadStride(a0.legs, g, beast.stride?.[g] ? 1e3 : speedOf(g)));
  // The gaits to show: the beast's own, or the shared ones at its speeds.
  const moves: OwnGait[] = beast.ownGaits
    ? beast.ownGaits(a0.legs)
    : (beast.gaits.length ? beast.gaits : ['walk' as const]).map((g) => ({
        name: g,
        def: QUAD_GAITS[g],
        speed: speedOf(g),
        stride: strideOf(g),
      }));

  const SIDE = Math.PI / 2;
  const QUARTER = Math.PI / 4;
  const cells: Cell[] = [];
  const pick = (q.get('gaits') ?? '').split(',').filter(Boolean) as QuadGaitName[];
  const level: AnimalLevel = q.get('level') === 'far' ? 'far' : 'near';
  const rest =
    (r: QuadRestName, t = 0) =>
    (o: QuadPose) =>
      beast.rest ? beast.rest(a0.legs, r, t, o) : quadRest(a0.legs, r, t, o);
  const going = (m: OwnGait, phase: number, o: QuadPose): QuadPose =>
    m.pose ? m.pose(o, phase) : quadGait(a0.legs, m.def, phase, m.stride, o);
  let cols = 8;
  if (q.get('clip') === '1') {
    const views = (q.get('views') ?? 'side,quarter').split(',');
    const at = (view: string): Pick<Cell, 'yaw' | 'pitch' | 'dist' | 'level' | 'look' | 'travel'> => ({
      level,
      yaw:
        view === 'side'
          ? SIDE
          : view === 'front'
            ? 0.12
            : view === 'back'
              ? 2.8
              : view === 'above'
                ? 0.7
                : QUARTER,
      pitch: view === 'above' ? 0.85 : 0.14,
      dist: view === 'above' ? 1.6 : 1.05,
      look: 0,
      travel: 0,
    });
    const rows: { name: string; make: (cell: Cell, seconds: number) => void }[] = [];
    for (const m of moves)
      if (!pick.length || (pick as string[]).includes(m.name))
        rows.push({
          name: m.name,
          make: (cell, s) => {
            const ph = (s * m.speed) / m.stride;
            // (The ground goes on for a few tiles only: back a whole number of strides now and then.)
            cell.travel = (ph % 6) * m.stride;
            cell.look = cell.travel;
            cell.t = ph % 1;
            cell.pose = (o) => going(m, cell.t, o);
          },
        });
    for (const r of beast.rests)
      if (!pick.length || (pick as string[]).includes(r))
        rows.push({
          name: r,
          make: (cell, s) => {
            cell.pose = rest(r, (s * 0.28) % 1);
          },
        });
    // (The farm's own graze is one of its acts.)
    if (
      !beast.stock &&
      arts.get(level)!.graze !== undefined &&
      (!pick.length || (pick as string[]).includes('graze'))
    )
      rows.push({
        name: 'graze',
        make: (cell, s) => {
          cell.graze = true;
          cell.pose = rest('stand', (s * 0.28) % 1);
        },
      });
    for (const [act, { frames, pose }] of Object.entries(beast.acts?.(a0.legs) ?? {}))
      if (!pick.length || (pick as string[]).includes(act))
        rows.push({
          name: act,
          make: (cell, s) => {
            cell.t =
              frames === 1 ? (beast.stock ? s : (s * 0.28) % 1) : (s / (act === 'scratch' ? 1.8 : 1.1)) % 1;
            cell.pose = (o) => pose(o, cell.t);
          },
        });
    for (const { name: motion, make } of rows)
      for (const view of views) {
        const cell: Cell = { label: `${motion} ${view}`, motion, t: 0, pose: rest('stand'), ...at(view) };
        cell.live = (seconds) => make(cell, seconds);
        cells.push(cell);
      }
    cols = Number(q.get('cols') ?? Math.max(views.length, Math.ceil(Math.sqrt(cells.length))));
  } else if (sheet === 'motion') {
    const shown = pick.length
      ? moves.filter((m) => (pick as string[]).includes(m.name))
      : old
        ? moves.slice(0, 1)
        : moves;
    for (const m of shown) {
      const { name: g, speed, stride } = m;
      for (const [view, yaw] of [
        ['side', SIDE],
        ['three-quarter', QUARTER],
      ] as const) {
        const row: V3[] = [];
        for (let k = 0; k < 8; k++) {
          const ph = k / 8;
          cells.push({
            label: k === 0 ? `${g} ${view}, ${(speed / stride).toFixed(2)} a second` : `${k}/8`,
            level,
            yaw,
            pitch: 0.12,
            dist: 1.1,
            pose: (o) => going(m, ph, o),
            travel: stride * ph,
            // A stride longer than the animal, followed (else it runs out of its cell).
            look: stride > length ? stride * ph : stride * 0.5,
            marks: row,
            motion: g,
            t: ph,
          });
        }
      }
    }
    const rests = old ? [] : beast.rests;
    for (const r of rests)
      for (const [view, yaw] of [
        ['side', SIDE],
        ['three-quarter', QUARTER],
      ] as const)
        cells.push({
          label: `${r} ${view}`,
          level,
          yaw,
          pitch: 0.12,
          dist: 1.1,
          pose: rest(r),
          travel: 0,
          look: 0,
          motion: r,
          t: 0,
        });
    // Grazing: standing with the head down at the grass.
    if (!old && !beast.stock && arts.get(level)!.graze !== undefined)
      for (const [view, yaw] of [
        ['grazing side', SIDE],
        ['grazing three-quarter', QUARTER],
      ] as const)
        cells.push({
          label: view,
          level,
          yaw,
          pitch: 0.12,
          dist: 1.1,
          pose: rest('stand'),
          travel: 0,
          look: 0,
          graze: true,
          motion: 'stand',
          t: 0,
        });
    // The beast's own poses (side and three-quarter) and acts (a row of frames from the side).
    for (const [act, { frames, pose }] of Object.entries(beast.acts?.(a0.legs) ?? {})) {
      const views: [string, number][] =
        frames === 1
          ? [
              ['side', SIDE],
              ['three-quarter', QUARTER],
            ]
          : [['side', SIDE]];
      for (const [view, yaw] of views)
        for (let k = 0; k < frames; k++) {
          const t = frames === 1 ? 0 : k / frames;
          cells.push({
            label: k === 0 ? `${act} ${view}` : `${k}/${frames}`,
            level,
            yaw,
            pitch: 0.12,
            dist: 1.1,
            pose: (o) => pose(o, t),
            travel: 0,
            look: 0,
            motion: act,
            t,
          });
        }
    }
  } else {
    cols = 4;
    const views: [string, number, number][] = [
      ['side', SIDE, 0.1],
      ['three-quarter', QUARTER, 0.25],
      ['front', 0, 0.12],
      ['above', 0.6, 1.0],
    ];
    for (const lv of levels)
      for (const [view, yaw, pitch] of views)
        cells.push({
          label: `${lv}, ${view}`,
          level: lv,
          yaw,
          pitch,
          dist: 1.05,
          pose: rest('stand'),
          travel: 0,
          look: 0,
          motion: 'stand',
          t: 0,
        });
    // Game size: the play camera's 45 to 60 degrees from above, the animal some 40 px long.
    for (const lv of levels)
      for (const [view, yaw] of [
        ['game, walking', QUARTER],
        ['game, far legs', 2.4],
      ] as const)
        cells.push({
          label: `${lv}, ${view}`,
          level: lv,
          yaw,
          pitch: 0.9,
          dist: 4,
          pose: view === 'game, walking' ? (o) => going(moves[0]!, 0.3, o) : rest('stand'),
          travel: 0,
          look: 0,
          whole: view === 'game, far legs',
          motion: view === 'game, walking' ? moves[0]!.name : 'stand',
          t: 0.3,
        });
  }
  // `&cell=3` draws one cell over the whole page (a close look), `&ty=0.5` looks lower (share of the leg).
  const only = q.get('cell');
  if (only !== null) {
    const c = cells[Number(only)];
    cells.length = 0;
    if (c) cells.push(c);
    cols = 1;
  }
  const lookY = Number(q.get('ty') ?? 0.9);
  const rows = Math.ceil(cells.length / cols);

  const camera = new PerspectiveCamera(16, 1, 0.02, 60);
  const labels = document.createElement('div');
  labels.id = 'beast-labels';
  labels.style.cssText =
    'position:fixed;inset:0;pointer-events:none;font:11px/1.2 system-ui,sans-serif;color:#1c2a16';
  document.body.appendChild(labels);
  let labeled = '';
  const pose = newDogPose();
  const out = newDogMatrices();
  const base = new Matrix4();
  const extraM = [new Matrix4(), new Matrix4(), new Matrix4()];
  const farmOut = newStockMatrices();
  const look = newStockLook();
  const m = new Matrix4();
  const e = new Matrix4();
  // `&map=5`: which map a pied hide wears (coatPaint.ts, `hideMap`).
  const map = Number(q.get('map') ?? 0);
  const off = q.get('off') === '1' ? -1 : 1;
  // `&seed=4`: another of its kind, which does the same things at other times and in its own way.
  const seed = Number(q.get('seed') ?? 3);
  const text = `beasts: ${name}, ${sheet}${sheet === 'motion' ? `, ${level}` : ''}`;

  // Each row's planted feet, gathered once (the frames before a cell and the cell itself).
  if (marks)
    for (const c of cells)
      if (c.marks) {
        c.pose(pose);
        for (let i = 0; i < 4; i++)
          if (pose.planted[i]) {
            const f = pose.feet[i]!;
            const at: V3 = [f[0], 0.0008, f[2] + c.travel];
            if (!c.marks.some((p) => Math.hypot(p[0] - at[0], p[2] - at[2]) < 0.004)) c.marks.push(at);
          }
      }

  /** One of the farm's: its step and its mood through stockMotion.ts, as render/layers/animals.ts has them. */
  function drawStock(c: Cell, a: BeastArt, p: Parts, kind: StockKind): void {
    const art = (a as BeastArt & { art: AnimalArt }).art;
    const going = moves.find((m) => m.name === c.motion);
    const mood = newStockMood();
    const seconds = going ? clip.t : c.t;
    Object.assign(mood, c.graze ? { graze: 1 } : ABOUT[c.motion]?.(seconds));
    if (going) {
      mood.move = 1;
      mood.run = going.name.startsWith('walk') ? 0 : 1;
      mood.phase = c.t;
    }
    const gait = (going?.name.split(' ')[0] ?? 'walk') as QuadGaitName;
    stockStep(
      a.legs,
      {
        kind,
        gait,
        stride: going?.stride ?? art.stride,
        phase: going ? c.t : 0.12,
        move: mood.move,
        clock: seconds,
        seed,
        graze: mood.graze,
        cock: c.motion === 'cock' ? 1 : 0,
      },
      pose,
    );
    stockDown(art, pose, mood.rest, seconds * 0.28, pose);
    stockLook(art, kind, mood, seconds, seed, look);
    look.map = map;
    poseFarmBeast(art, pose, look, base, farmOut);
    bend(p.body, farmOut.bend.body);
    bend(p.head, farmOut.bend.head);
    bend(p.tail, farmOut.whip);
    p.body.matrix.copy(farmOut.body);
    p.head?.matrix.copy(farmOut.head);
    p.tail?.matrix.copy(farmOut.tail);
    for (let k = 0; k < 4; k++) {
      bend(p.upper[k]!, farmOut.bend.upper[k]);
      bend(p.lower[k]!, farmOut.bend.lower[k]);
      p.upper[k]!.matrix.copy(farmOut.upper[k]!);
      p.lower[k]!.matrix.copy(farmOut.lower[k]!);
      p.whole[k]!.matrix.copy(farmOut.whole[k]!);
    }
  }

  return {
    group,
    text,
    draw(renderer, scene, width, height) {
      const cw = width / cols;
      const ch = height / rows;
      const key = `${width}x${height}`;
      if (key !== labeled) {
        labeled = key;
        labels.replaceChildren(
          ...cells.map((c, i) => {
            const d = document.createElement('div');
            d.textContent = c.label;
            d.style.cssText = `position:absolute;left:${(i % cols) * cw + 5}px;top:${Math.floor(i / cols) * ch + 4}px`;
            return d;
          }),
        );
      }
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setScissorTest(true);
      cells.forEach((c, i) => {
        c.live?.(clip.t);
        for (const [lv, p] of parts) {
          const on = lv === c.level;
          const jointed = on && !c.whole && !old;
          p.body.visible = on;
          if (p.head) p.head.visible = on;
          if (p.tail) p.tail.visible = on;
          for (const x of [...p.upper, ...p.lower]) x.visible = jointed;
          for (const x of p.whole) x.visible = on && !!c.whole && !old;
          for (const x of p.old) x.visible = on;
          for (const x of p.extra) x.visible = on;
        }
        const a = arts.get(c.level)!;
        const p = parts.get(c.level)!;
        c.pose(pose);
        base.makeTranslation(0, 0, c.travel);
        if (old) {
          // As the game's animals layer drew them: legs in diagonal pairs swinging half a radian.
          const gait = (c.travel / strideOf('walk')) * Math.PI * 2;
          const moving = !!c.marks;
          const bob = moving ? Math.abs(Math.sin(gait)) * 0.01 : 0;
          out.body.copy(base).multiply(m.makeTranslation(0, bob, 0));
          p.body.matrix.copy(out.body);
          const [nx, ny, nz] = a.neck!;
          p.head?.matrix
            .copy(out.body)
            .multiply(m.makeTranslation(nx, ny, nz))
            .multiply(e.makeRotationX(0.1))
            .multiply(m.makeTranslation(-nx, -ny, -nz));
          const hips = old('near').hips;
          p.old.forEach((leg, k) => {
            const swing = moving ? Math.sin(gait + (k === 0 || k === 3 ? 0 : Math.PI)) * 0.5 : 0;
            const [hx, hy, hz] = hips[k]!;
            leg.matrix
              .copy(out.body)
              .multiply(m.makeTranslation(hx, hy, hz))
              .multiply(e.makeRotationX(swing));
          });
        } else if (beast.stock) {
          drawStock(c, a, p, beast.stock);
        } else {
          poseQuad(
            a.legs,
            a.limbs,
            pose,
            base,
            out,
            a.neck,
            // The head held level against the body's own tip (kneeling pitches it forward).
            (c.graze ? (a.graze ?? 0.8) : (beast.headPitch ?? 0.1)) -
              pose.pitch * 0.85 -
              Math.max(0, pose.pitch - 0.1) * 1.2,
            0,
            a.poll,
            c.graze ? (a.grazePoll ?? 0) : 0,
          );
          const extras = beast.dress?.(a, pose, c.motion, c.t, base, out, extraM);
          bend(p.body, out.bend.body);
          bend(p.head, out.bend.head);
          p.lower.forEach((x, k) => bend(x, out.bend.lower[k]));
          if (extras) p.upper.forEach((x, k) => bend(x, out.bend.upper[k]));
          p.extra.forEach((x, k) => {
            x.matrix.copy(extraM[k]!);
            bend(x, extras?.[k]);
          });
          p.body.matrix.copy(out.body);
          // The tail hangs, swinging a little with the stride.
          if (p.tail) {
            const root = a.tailRoot ?? [0, 0, 0];
            poseTail(out.body, root, pose.roll * 2 + pose.sway * 3, 0.05, p.tail.matrix, pose.flex);
          }
          p.head?.matrix.copy(out.head);
          for (let k = 0; k < 4; k++) {
            p.upper[k]!.matrix.copy(out.upper[k]!);
            p.lower[k]!.matrix.copy(out.lower[k]!);
            p.whole[k]!.matrix.copy(out.whole[k]!);
          }
        }
        // The dots where this row's feet were planted.
        const want = c.marks?.length ?? 0;
        while (dots.length < want) {
          const d = new Mesh(dot, dotMaterial);
          group.add(d);
          dots.push(d);
        }
        dots.forEach((d, k) => {
          d.visible = k < want;
          if (k < want) d.position.set(...c.marks![k]!);
        });
        // Far enough for the body and a stride to fit the cell's width (`dist` 1), or further.
        const d =
          (c.dist * length * 1.35) /
          (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.min(camera.aspect, 1.5));
        const flat = Math.cos(c.pitch) * d;
        const lz = midZ + c.look;
        const ty = h * lookY;
        camera.position.set(
          Math.sin(c.yaw) * flat * off,
          ty + Math.sin(c.pitch) * d,
          lz + Math.cos(c.yaw) * flat,
        );
        camera.lookAt(0, ty * (c.pitch > 0.5 ? 0.5 : 1), lz);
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
