// The wild ones on the beasts page (?scene=beasts&beast=rabbit, deer, fox, heron), drawn as the
// game draws them: each part an instanced mesh posed by kits/wildMotion.ts, a cell at a time.
//
//   ?scene=beasts&beast=rabbit          the motion sheet: each moving clip, eight frames a cycle, side
//                                       and three-quarter; then the still doings, side and three-quarter
//   &sheet=stand                        the standing sheet: side, three-quarter, front, above, near and
//                                       far; then at game size from the play camera
//   &level=far  &clips=hop,bolt         the make, and which clips  &cell=3  one cell over the page
//   &zoom=3 &ty=0.8 &tz=0.06 &yaw=0.4   closer, at a height (a share of its own) and a place along it (tiles)
//   &clip=1 &views=side,quarter &cols=2 the same as moving pictures, a cell a clip (clip.ts)
import {
  carry,
  DEER_TROT,
  DEER_WALK,
  deerBound,
  flexAttributes,
  writeFlex,
  deerGraze,
  FOX_TROT,
  FOX_WALK,
  foxCarries,
  foxGo,
  foxPaw,
  foxPounce,
  foxPounceLook,
  heronFly,
  heronStalk,
  heronStand,
  heronStrike,
  newDeerLook,
  newFoxLook,
  newHeronPose,
  newQuadPose,
  newRabbitPose,
  newWildFrame,
  poseDeer,
  poseFox,
  poseHeron,
  poseRabbit,
  BADGER_WALK,
  poseBadger,
  poseHedgehog,
  poseOtterFloat,
  poseOtterSwim,
  poseSquirrelGoing,
  poseSquirrelSat,
  quadGait,
  quadRest,
  quadStride,
  RABBIT_COATS,
  rabbitHop,
  rabbitRest,
  wildArt,
  type AnimalLevel,
  type RabbitDo,
  type WildArt,
  type WildFrame,
  type WildKind,
} from '@qoti/art';
import {
  CanvasTexture,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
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
import { clip as page } from './clip';

/** One clip of a wild animal: its frames (`at` 0 to 1 through it) posed onto `base` into `out`. */
interface WildClip {
  name: string;
  /** Moves along (tiles a cycle, for the camera and the ground) or stands still (0). */
  travel: number;
  /** Seconds a cycle (a label). */
  seconds: number;
  pose(level: AnimalLevel, at: number, base: Matrix4, out: WildFrame): void;
}

/** A wild animal on the beasts page (BEASTS' entries for the wild ones). */
export interface WildBeast {
  wild: WildKind | `${WildKind}-p6e`;
  /** Its length and height (tiles), for the framing. */
  size: [number, number];
  moves: WildClip[];
  stills: WildClip[];
}

const pose0 = newQuadPose();
const look = newDeerLook();
const foxLook = newFoxLook();
const heron = newHeronPose();
const rab = newRabbitPose();
const m = new Matrix4();

const rabbitStill = (what: RabbitDo, seconds = 4, kind: 'rabbit' | 'hare' = 'rabbit'): WildClip => ({
  name: what,
  travel: 0,
  seconds,
  pose: (level, at, base, out) =>
    poseRabbit(wildArt(kind, level), rabbitRest(what, at * seconds, 1, rab), base, RABBIT_COATS[0]!, out),
});

const rabbitMove = (
  name: string,
  len: number,
  bolt: boolean,
  seconds: number,
  kind: 'rabbit' | 'hare' = 'rabbit',
): WildClip => ({
  name,
  travel: len,
  seconds,
  pose: (level, at, base, out) =>
    poseRabbit(wildArt(kind, level), rabbitHop(at, len, bolt, rab), base, RABBIT_COATS[0]!, out),
});

/** One drawn whole (a hedgehog, a squirrel, an otter), by its pose call. */
const whole = (
  kind: WildKind,
  name: string,
  seconds: number,
  travel: number,
  pose: (art: WildArt, at: number, base: Matrix4, out: WildFrame) => void,
): WildClip => ({
  name,
  travel,
  seconds,
  pose: (level, at, base, out) => pose(wildArt(kind, level), at, base, out),
});

function deerGait(gait: 'walk' | 'trot', speed: number): WildClip {
  const legs = wildArt('deer', 'near').legs!;
  const def = gait === 'walk' ? DEER_WALK : DEER_TROT;
  const stride = quadStride(legs, def, speed, 0.05);
  return {
    name: gait,
    travel: stride,
    seconds: stride / speed,
    pose(level, at, base, out) {
      const a = wildArt('deer', level);
      Object.assign(look, newDeerLook(), { prick: 0.6 });
      poseDeer(a, quadGait(a.legs!, def, at, stride, pose0), base, carry(look, gait), out);
    },
  };
}

function deerStill(name: string, set: (l: typeof look, at: number) => void): WildClip {
  return {
    name,
    travel: 0,
    seconds: 3,
    pose(level, at, base, out) {
      const a = wildArt('deer', level);
      Object.assign(look, newDeerLook());
      carry(look, 'alert', 'walk', 0.3);
      set(look, at);
      poseDeer(a, quadRest(a.legs!, 'stand', at, pose0), base, look, out);
    },
  };
}

function foxGait(gait: 'walk' | 'trot', speed: number): WildClip {
  const legs = wildArt('fox', 'near').legs!;
  const def = gait === 'walk' ? FOX_WALK : FOX_TROT;
  const stride = quadStride(legs, def, speed, 0.05);
  return {
    name: gait,
    travel: stride,
    seconds: stride / speed,
    pose(level, at, base, out) {
      const a = wildArt('fox', level);
      poseFox(a, foxGo(a.legs!, def, at, stride, pose0), base, foxCarries(foxLook, gait, at), out);
    },
  };
}

/** The wild ones, by name (BEASTS lists them). */
export const WILD_BEASTS: Record<Exclude<WildKind, 'starling'>, WildBeast> = {
  badger: {
    wild: 'badger',
    size: [0.4, 0.17],
    moves: [
      {
        name: 'walk',
        travel: 0.16,
        seconds: 0.8,
        pose(level, at, base, out) {
          const a = wildArt('badger', level);
          const yaw = 0.2 * Math.sin(at * Math.PI * 2 + 0.8);
          poseBadger(
            a,
            quadGait(a.legs!, BADGER_WALK, at, 0.16, pose0),
            base,
            { neck: 0.42, poll: -0.12, yaw },
            out,
          );
        },
      },
    ],
    stills: [
      {
        name: 'stand',
        travel: 0,
        seconds: 3,
        pose(level, at, base, out) {
          const a = wildArt('badger', level);
          poseBadger(a, quadRest(a.legs!, 'stand', at, pose0), base, { neck: 0.12, poll: 0, yaw: 0 }, out);
        },
      },
    ],
  },
  hare: {
    wild: 'hare',
    size: [0.2, 0.15],
    moves: [rabbitMove('hop', 0.28, false, 0.42, 'hare'), rabbitMove('bolt', 0.6, true, 0.2, 'hare')],
    stills: (['sit', 'nibble', 'up', 'freeze'] as RabbitDo[]).map((d) => rabbitStill(d, 4, 'hare')),
  },
  hedgehog: {
    wild: 'hedgehog',
    size: [0.13, 0.08],
    moves: [
      whole('hedgehog', 'potter', 0.53, 0.05, (a, at, base, out) =>
        poseHedgehog(a, false, at, 1, at, base, out),
      ),
    ],
    stills: [
      whole('hedgehog', 'sniff', 9, 0, (a, at, base, out) => poseHedgehog(a, false, 0, 0, at * 9, base, out)),
      whole('hedgehog', 'ball', 3, 0, (a, at, base, out) => poseHedgehog(a, true, 0, 0, at * 3, base, out)),
    ],
  },
  otter: {
    wild: 'otter',
    size: [0.36, 0.1],
    moves: [
      whole('otter', 'swim', 1.2, 0.2, (a, at, base, out) => poseOtterSwim(a, at * 1.2, 0, base, out)),
      whole('otter', 'dive', 0.9, 0, (a, at, base, out) =>
        poseOtterSwim(
          a,
          at * 0.9,
          at,
          m
            .copy(base)
            .multiply(
              new Matrix4().makeTranslation(0, 0.02 * Math.sin(at * Math.PI) - at * at * 0.2, at * 0.2),
            ),
          out,
        ),
      ),
    ],
    stills: [whole('otter', 'float', 4.8, 0, (a, at, base, out) => poseOtterFloat(a, at * 4.8, base, out))],
  },
  squirrel: {
    wild: 'squirrel',
    size: [0.17, 0.12],
    moves: [whole('squirrel', 'run', 0.25, 0.24, (a, at, base, out) => poseSquirrelGoing(a, at, base, out))],
    stills: [
      whole('squirrel', 'sit', 3.6, 0, (a, at, base, out) => poseSquirrelSat(a, at * 3.6, 1, base, out)),
    ],
  },
  rabbit: {
    wild: 'rabbit',
    size: [0.2, 0.13],
    moves: [
      rabbitMove('hop', 0.28, false, 0.42),
      rabbitMove('bolt', 0.5, true, 0.2),
      rabbitStill('wash', 0.625),
    ],
    stills: (['sit', 'nibble', 'up', 'freeze'] as RabbitDo[]).map((d) => rabbitStill(d)),
  },
  deer: {
    wild: 'deer',
    size: [0.62, 0.62],
    moves: [
      deerGait('walk', 0.43),
      deerGait('trot', 1.28),
      {
        name: 'bound',
        travel: 1.6,
        seconds: 0.44,
        pose(level, at, base, out) {
          const a = wildArt('deer', level);
          Object.assign(look, newDeerLook(), { prick: 0.1 });
          poseDeer(a, deerBound(a.legs!, at, 1.6, pose0), base, carry(look, 'bound'), out);
        },
      },
    ],
    stills: [
      {
        name: 'graze',
        travel: 0,
        seconds: 3,
        pose(level, at, base, out) {
          const a = wildArt('deer', level);
          Object.assign(look, newDeerLook(), { prick: 0.2 });
          carry(look, 'graze').poll += 0.02 * Math.sin(at * 27);
          poseDeer(a, deerGraze(a.legs!, 1, at, pose0), base, look, out);
        },
      },
      deerStill('alert', (l) => {
        carry(l, 'alert').prick = 1;
      }),
      deerStill('ear flick', (l) => {
        l.flick = [1, 0];
      }),
      deerStill('buck', (l) => {
        l.antlers = 1;
      }),
      deerStill('fawn', (l) => {
        l.spots = true;
      }),
      {
        name: 'winter',
        travel: 0,
        seconds: 3,
        pose(level, at, base, out) {
          const a = wildArt('deer', level, 'winter');
          Object.assign(look, newDeerLook());
          poseDeer(a, quadRest(a.legs!, 'stand', at, pose0), base, carry(look, 'alert', 'walk', 0.5), out);
        },
      },
    ],
  },
  fox: {
    wild: 'fox',
    size: [0.5, 0.3],
    moves: [
      foxGait('walk', 0.27),
      foxGait('trot', 1),
      {
        name: 'pounce',
        travel: 0,
        seconds: 2.4,
        pose(level, at, base, out) {
          const a = wildArt('fox', level);
          poseFox(
            a,
            foxPounce(a.legs!, at, pose0),
            m
              .copy(base)
              .multiply(
                new Matrix4().makeTranslation(
                  0,
                  0,
                  0.24 * Math.min(1, Math.max(0, (at - 0.34) / 0.42)) - 0.12,
                ),
              ),
            foxPounceLook(foxLook, at),
            out,
          );
        },
      },
    ],
    stills: [
      {
        name: 'paw up, looking',
        travel: 0,
        seconds: 2,
        pose(level, at, base, out) {
          const a = wildArt('fox', level);
          Object.assign(foxLook, newFoxLook(), { neck: -0.1, headYaw: 0.6 });
          poseFox(a, foxPaw(a.legs!, 1, at, pose0), base, foxLook, out);
        },
      },
      {
        name: 'stand',
        travel: 0,
        seconds: 2,
        pose(level, at, base, out) {
          const a = wildArt('fox', level);
          Object.assign(foxLook, newFoxLook());
          poseFox(a, quadRest(a.legs!, 'stand', at, pose0), base, foxLook, out);
        },
      },
    ],
  },
  heron: {
    wild: 'heron',
    size: [0.45, 0.58],
    moves: [
      {
        name: 'stalk',
        travel: 0.16,
        seconds: 3.2,
        pose: (level, at, base, out) =>
          poseHeron(wildArt('heron', level), heronStalk(at, 0.16, heron), base, out),
      },
      {
        name: 'strike',
        travel: 0,
        seconds: 1.4,
        pose: (level, at, base, out) => poseHeron(wildArt('heron', level), heronStrike(at, heron), base, out),
      },
      {
        name: 'fly',
        travel: 0,
        seconds: 0.6,
        pose: (level, at, base, out) =>
          poseHeron(
            wildArt('heron', level),
            heronFly(2 + at / 1.7, heron),
            m.copy(base).multiply(new Matrix4().makeTranslation(0, 0.15, 0)),
            out,
            true,
          ),
      },
      {
        name: 'lift off',
        travel: 0,
        seconds: 0.8,
        pose: (level, at, base, out) =>
          poseHeron(
            wildArt('heron', level),
            heronFly(at * 0.8, heron),
            m.copy(base).multiply(new Matrix4().makeTranslation(0, 0.12 * at * at, 0)),
            out,
            at > 0.2,
          ),
      },
    ],
    stills: [
      {
        name: 'hunched',
        travel: 0,
        seconds: 4,
        pose: (level, at, base, out) =>
          poseHeron(wildArt('heron', level), heronStand(0, at * 4, 1, heron), base, out),
      },
      {
        name: 'alert',
        travel: 0,
        seconds: 4,
        pose: (level, at, base, out) =>
          poseHeron(wildArt('heron', level), heronStand(1, at * 4, 1, heron), base, out),
      },
    ],
  },
};

/** One cell of a sheet. */
interface Cell {
  label: string;
  level: AnimalLevel;
  yaw: number;
  pitch: number;
  dist: number;
  /** Tiles along +z the animal has moved, and where the camera looks along it. */
  travel: number;
  look: number;
  pose(base: Matrix4, out: WildFrame): void;
  /** Set again from the page's clock before it is drawn (`&clip=1`). */
  live?: (seconds: number) => void;
}

export interface WildPage {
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

export function buildWildPage(q: URLSearchParams, material: Material, beast: WildBeast): WildPage {
  const group = new Group();
  group.add(checker());
  const sheet = q.get('sheet') === 'stand' ? 'stand' : 'motion';
  const level: AnimalLevel = q.get('level') === 'far' ? 'far' : 'near';
  const [length, tall] = beast.size;
  const SIDE = Math.PI / 2;
  const QUARTER = Math.PI / 4;
  const cells: Cell[] = [];
  let cols = 8;
  const pick = (q.get('clips') ?? '').split(',').filter(Boolean);
  const want = (c: WildClip): boolean => !pick.length || pick.includes(c.name);
  if (q.get('clip') === '1') {
    const views = (q.get('views') ?? 'side,quarter').split(',');
    for (const c of [...beast.moves, ...beast.stills].filter(want))
      for (const view of views) {
        const cell: Cell = {
          label: `${c.name} ${view}`,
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
          dist: view === 'above' ? 1.6 : 1.1,
          travel: 0,
          look: 0,
          pose: (base, out) => c.pose(level, 0, base, out),
        };
        cell.live = (seconds) => {
          const at = seconds / c.seconds;
          cell.travel = cell.look = (at % 6) * c.travel;
          cell.pose = (base, out) => c.pose(level, at % 1, base, out);
        };
        cells.push(cell);
      }
    cols = Number(q.get('cols') ?? Math.max(views.length, Math.ceil(Math.sqrt(cells.length))));
  } else if (sheet === 'motion') {
    for (const clip of beast.moves.filter(want))
      for (const [view, yaw] of [
        ['side', SIDE],
        ['three-quarter', QUARTER],
      ] as const)
        for (let k = 0; k < 8; k++) {
          const at = k / 8;
          cells.push({
            label: k === 0 ? `${clip.name} ${view}, ${(1 / clip.seconds).toFixed(2)} a second` : `${k}/8`,
            level,
            yaw,
            pitch: 0.12,
            dist: 1.15,
            travel: clip.travel * at,
            // Following the animal: a planted foot stays put on the checker as it slides back.
            look: clip.travel * at,
            pose: (base, out) => clip.pose(level, at, base, out),
          });
        }
    for (const clip of beast.stills.filter(want))
      for (const [view, yaw] of [
        ['side', SIDE],
        ['three-quarter', QUARTER],
      ] as const)
        cells.push({
          label: `${clip.name} ${view}`,
          level,
          yaw,
          pitch: 0.12,
          dist: 1.15,
          travel: 0,
          look: 0,
          pose: (base, out) => clip.pose(level, 0.3, base, out),
        });
  } else {
    cols = 4;
    const still = beast.stills[0]!;
    const views: [string, number, number][] = [
      ['side', SIDE, 0.1],
      ['three-quarter', QUARTER, 0.25],
      ['front', 0, 0.12],
      ['above', 0.6, 1.0],
    ];
    for (const lv of ['near', 'far'] as const)
      for (const [view, yaw, pitch] of views)
        cells.push({
          label: `${lv}, ${view}`,
          level: lv,
          yaw,
          pitch,
          dist: 1.05,
          travel: 0,
          look: 0,
          pose: (base, out) => still.pose(lv, 0.3, base, out),
        });
    // Game size: the play camera's 45 to 60 degrees from above, the animal some 40 px long.
    const move = beast.moves[0]!;
    for (const lv of ['near', 'far'] as const)
      for (const [view, yaw, clip] of [
        ['game, moving', QUARTER, move],
        ['game, still', 2.4, still],
      ] as const)
        cells.push({
          label: `${lv}, ${view}`,
          level: lv,
          yaw,
          pitch: 0.9,
          dist: 4.5,
          travel: 0,
          look: 0,
          pose: (base, out) => clip.pose(lv, 0.3, base, out),
        });
  }
  const only = q.get('cell');
  if (only !== null) {
    const c = cells[Number(only)];
    cells.length = 0;
    if (c) cells.push(c);
    cols = 1;
  }
  const rows = Math.ceil(cells.length / cols);

  // One instanced mesh per geometry met, grown as needed.
  const meshes = new Map<BufferGeometry, InstancedMesh>();
  const bends = new Map<BufferGeometry, ReturnType<typeof flexAttributes>>();
  const meshFor = (g: BufferGeometry, n: number): InstancedMesh => {
    let mesh = meshes.get(g);
    if (!mesh || mesh.instanceMatrix.count < n) {
      if (mesh) {
        group.remove(mesh);
        mesh.dispose();
      }
      const cap = Math.max(16, n * 2);
      const own = g.clone();
      bends.set(g, flexAttributes(own, cap));
      mesh = new InstancedMesh(own, material, cap);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      mesh.frustumCulled = false;
      group.add(mesh);
      meshes.set(g, mesh);
    }
    return mesh;
  };
  const frame = newWildFrame();
  const counts = new Map<BufferGeometry, number>();
  const fill = (): void => {
    counts.clear();
    for (let i = 0; i < frame.n; i++) counts.set(frame.geo[i]!, (counts.get(frame.geo[i]!) ?? 0) + 1);
    for (const [g, n] of counts) meshFor(g, n);
    const at = new Map<BufferGeometry, number>();
    for (let i = 0; i < frame.n; i++) {
      const g = frame.geo[i]!;
      const mesh = meshes.get(g)!;
      const k = at.get(g) ?? 0;
      at.set(g, k + 1);
      mesh.setMatrixAt(k, frame.m[i]!);
      mesh.setColorAt(k, frame.tint[i]!);
      const [f, fAt] = bends.get(g)!;
      writeFlex(f.array as Float32Array, fAt.array as Float32Array, k, frame.bend[i]);
      f.needsUpdate = fAt.needsUpdate = true;
    }
    for (const [g, mesh] of meshes) {
      mesh.count = counts.get(g) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };

  const camera = new PerspectiveCamera(16, 1, 0.01, 60);
  const labels = document.createElement('div');
  labels.id = 'beast-labels';
  labels.style.cssText =
    'position:fixed;inset:0;pointer-events:none;font:11px/1.2 system-ui,sans-serif;color:#1c2a16';
  document.body.appendChild(labels);
  let labeled = '';
  const base = new Matrix4();
  const lookY = Number(q.get('ty') ?? 0.55);
  const [zoom, lookZ] = [Number(q.get('zoom') ?? 1), Number(q.get('tz') ?? 0)];
  if (q.has('yaw')) for (const c of cells) c.yaw = Number(q.get('yaw'));
  const text = `beasts: ${beast.wild}, ${sheet}${sheet === 'motion' ? `, ${level}` : ''}`;
  // Report the triangles drawn per make (a still pose), for the record.
  const tri = (g: BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  const tris: string[] = [];
  for (const lv of ['near', 'far'] as const) {
    frame.n = 0;
    beast.stills[0]!.pose(lv, 0.3, base.identity(), frame);
    let t = 0;
    for (let i = 0; i < frame.n; i++) t += tri(frame.geo[i]!);
    tris.push(`${lv} ${t} triangles in ${frame.n} parts`);
  }
  document.body.dataset.tris = tris.join(', ');
  console.log(`[wild] ${beast.wild}: ${tris.join(', ')}`);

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
        c.live?.(page.t);
        frame.n = 0;
        base.makeTranslation(0, 0, c.travel);
        c.pose(base, frame);
        fill();
        // Far enough for the animal to fit the cell's width and height (`dist` 1), or further.
        const tan = 2 * Math.tan((camera.fov * Math.PI) / 360);
        const d = (c.dist / zoom) * Math.max((length * 1.3) / (tan * camera.aspect), (tall * 1.3) / tan);
        const flat = Math.cos(c.pitch) * d;
        const lz = c.look + lookZ;
        const ty = tall * lookY;
        camera.position.set(Math.sin(c.yaw) * flat, ty + Math.sin(c.pitch) * d, lz + Math.cos(c.yaw) * flat);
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
