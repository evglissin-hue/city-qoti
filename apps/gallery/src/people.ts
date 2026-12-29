// The people sheet (?scene=people): villagers drawn as the game draws them, a body with a head
// of hair on its neck and the clothes on top, each a one-instance InstancedMesh with the game's
// per-instance attributes. Twelve people in a row show the range: the three stages of life, the
// builds, the skin tones and hair, and the seven folk's neckerchiefs; `&cast=families` shows four
// families side by side, so kin can be seen to look alike.
//   &level=full|near|simple   the level of detail
//   &turn=0.6                 turns every figure (radians), so the camera can stay square to the row
//   &pitch=20&dist=2.2        the camera's height (degrees above level) and distance
//   &anim=walk&ph=1.2         a motion (as ?scene=residents)
//   &lamp=1&night=1           by lamplight
//   &only=3                   one of the twelve, close
//   &sheet=faces              heads close up and what they do with their faces (faces.ts, its own parameters)
//   &sheet=rig&who=0          P11A: one of the twelve seven times over, the joints and the spine set by
//                             hand: elbows and knees at 0, 45, 90 and 130 degrees, a bow of 30 and of
//                             60, a twist of 30 (the material's `useRigTest`); with `&grips=-0.4,0,0.5,1`
//                             instead one of them for each, a hand opened, at rest, half shut and a fist, and
//                             `&hand=0,0.3,0,0` bends every wrist (in, up toward the thumb) and turns the forearms
import {
  bodyGeometry,
  bundleGeometry,
  CARRY_AT,
  CARRY_SCALE,
  extraGeometry,
  farHair,
  FUR_ATTRIBUTE,
  FUR_SIZE,
  GAIT_ATTRIBUTE,
  GAIT_NONE,
  GAIT_SIZE,
  hatMatrix,
  headGeometry,
  headMatrix,
  headTint,
  longHair,
  packFur,
  packFurPair,
  packScale,
  packShape,
  personLook,
  propGeometry,
  residentLook,
  ridesHead,
  SKIN_TONES,
  wearCoat,
  writeGait,
  type Beard,
  type Build,
  type ExtraKind,
  type HairStyle,
  type PropKind,
  type ResidentDetail,
  type ResidentLook,
  type ResidentLookInput,
} from '@qoti/art';
import {
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PointLight,
  type BufferGeometry,
  type Material,
} from 'three';
import type { Figure } from './figures';

/** `&shape=0`: nobody has a build of their own. */
const plainShapes =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('shape') === '0';

const geoCache = new Map<string, BufferGeometry>();
function geometry(key: string, make: () => BufferGeometry): BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

/** One instance of a part, with the tints and the motion attributes the resident material reads. */
function one(
  g: BufferGeometry,
  material: Material,
  color: Color,
  tintA: number,
  tintB: number,
  matrix: Matrix4,
  flagA = false,
  flagB = false,
  /** The second tint already packed (a far figure's hair and legs), instead of `tintB`. */
  packedB?: number,
  /** For what rides the head: its scale about the neck and a hat's about its seat, packed (`packScale`). */
  headPack = 0,
  hatPack = 0,
): InstancedMesh {
  const geo = g.clone();
  geo.setAttribute(
    FUR_ATTRIBUTE,
    new InstancedBufferAttribute(
      new Float32Array([
        packFur(new Color(tintA), flagA),
        packedB ?? packFur(new Color(tintB), flagB),
        headPack,
        hatPack,
      ]),
      FUR_SIZE,
    ),
  );
  geo.setAttribute('iMotion', new InstancedBufferAttribute(new Float32Array([0, 0, 0, 0]), 4));
  geo.setAttribute(GAIT_ATTRIBUTE, new InstancedBufferAttribute(new Float32Array(GAIT_SIZE), GAIT_SIZE));
  const mesh = new InstancedMesh(geo, material, 1);
  mesh.setMatrixAt(0, matrix);
  mesh.setColorAt(0, color);
  mesh.frustumCulled = false;
  return mesh;
}

/** A person as the game draws one: the body, the head on its neck, and what they wear. */
export function makePerson(
  look: ResidentLook,
  material: Material,
  detail: ResidentDetail = 'full',
  seed = 0,
  prop: { kind: PropKind; color: number } | null = null,
  bundle: string | null = null,
): Figure {
  const group = new Group();
  const meshes: InstancedMesh[] = [];
  const unit = new Matrix4();
  const cloth = new Color(look.cloth);
  const hat = hatMatrix(look);
  // The spine carries a head by the scale its matrix gives it (`iFur.z`, `.w`).
  const headPack = packScale(look.headScale);
  const hatPack = packScale(look.hatScale);
  // Everything else is told their build (`&shape=0`: everybody the same body).
  // (`&wear=skirt` puts one on anybody: they are in stockings under it, as whoever has one of her own is.)
  const worn = look.extras.some((e) => e.kind === 'skirt') ? { skirt: 2, ...look.shape } : look.shape;
  const shape = plainShapes ? 0 : packShape(worn);
  if (detail === 'simple' || detail === 'dot') {
    const long = longHair(look.hairStyle);
    const g = geometry(`far:${detail}:${long}:${look.child}`, () => bodyGeometry(detail, long, look.child));
    // A thinning crown shows from afar too: the far figure's hair is its skin's color (as the game's).
    const pair = packFurPair(new Color(farHair(look)), new Color(look.legs));
    meshes.push(one(g, material, cloth, look.skin, look.hair, unit, false, false, pair, shape));
    // Far folk wear their hats and the big pieces (the game's SIMPLE_EXTRAS); a hat sits on the
    // head's frame, without the room a close head of hair asks for.
    if (detail === 'simple')
      for (const e of look.extras) {
        if (!e.kind.startsWith('hat:') && !FAR_EXTRAS.has(e.kind)) continue;
        const eg = geometry(`${e.kind}:simple`, () => extraGeometry(e.kind, 'simple'));
        const rides = ridesHead(e.kind);
        meshes.push(
          one(
            eg,
            material,
            new Color(e.color),
            look.skin,
            look.hair,
            rides ? headMatrix(look) : unit,
            false,
            false,
            undefined,
            rides ? headPack : shape,
          ),
        );
      }
  } else {
    const body = geometry(`body:${detail}`, () => bodyGeometry(detail));
    meshes.push(
      one(body, material, cloth, look.skin, look.legs, unit, look.sleeves, look.vest, undefined, shape),
    );
    const head = geometry(`head:${look.hairStyle}:${detail}`, () => headGeometry(look.hairStyle, detail));
    const [r, g, b] = headTint(look);
    meshes.push(
      one(
        head,
        material,
        new Color(r, g, b),
        look.skin,
        look.hair,
        headMatrix(look),
        false,
        false,
        undefined,
        headPack,
      ),
    );
    for (const e of look.extras) {
      const eg = geometry(`${e.kind}:${detail}`, () => extraGeometry(e.kind, detail));
      const rides = ridesHead(e.kind);
      meshes.push(
        one(
          eg,
          material,
          new Color(e.color),
          look.skin,
          look.hair,
          rides ? hat : unit,
          false,
          false,
          undefined,
          rides ? headPack : shape,
          rides ? hatPack : 0,
        ),
      );
    }
    if (prop) {
      const pg = geometry(`prop:${prop.kind}:${detail}`, () => propGeometry(prop.kind, detail === 'near'));
      meshes.push(one(pg, material, new Color(prop.color), look.skin, look.hair, unit));
    }
  }
  for (const m of meshes) group.add(m);
  // A carried bundle rides where the game puts it, with no motion of its own.
  if (bundle) {
    const at = new Matrix4()
      .makeScale(CARRY_SCALE, CARRY_SCALE, CARRY_SCALE)
      .setPosition(CARRY_AT[0], CARRY_AT[1], CARRY_AT[2]);
    const bg = geometry(`bundle:${bundle}`, () => bundleGeometry(bundle));
    group.add(one(bg, material, new Color(0), 0xffffff, 0xffffff, at));
  }
  group.scale.set(look.scale[0], look.scale[1], look.scale[2]);
  return {
    group,
    meshes,
    pose(anim, phase, hold = 0, gait = GAIT_NONE) {
      for (const m of meshes) {
        const a = m.geometry.getAttribute('iMotion') as InstancedBufferAttribute;
        a.setXYZW(0, anim, phase, seed, hold);
        a.needsUpdate = true;
        const g = m.geometry.getAttribute(GAIT_ATTRIBUTE) as InstancedBufferAttribute;
        writeGait(g.array as Float32Array, 0, gait);
        g.needsUpdate = true;
      }
    },
  };
}

/** What far folk wear besides their hats (as the agents layer's SIMPLE_EXTRAS). */
const FAR_EXTRAS: ReadonlySet<string> = new Set([
  'apron',
  'cloak',
  'hood',
  'overalls',
  'scarf',
  'shawl',
  'skirt',
]);

const EACH_COLORS = [0x8a5a3a, 0x4f6a3e, 0x3b3229, 0xd9b96a, 0xc0523e, 0x46505c, 0xf3ead8, 0x6b4a44];
const WINTER_WOOL = [0xc0523e, 0xd9a441, 0x3f6e8c, 0x7a9a5a, 0xd88a8a, 0xf2ead8];
const WINTER_COATS = [0x9c5a44, 0x44689a, 0x8c4a5a, 0x4c7c5e, 0xb0803f, 0x745a94];

const FAMILIES = [
  'Thistlewood',
  'Bramble',
  'Quill',
  'Fenwick',
  'Reed',
  'Applewhite',
  'Pendle',
  'Marsh',
  'Hollow',
  'Tanner',
  'Oakes',
  'Lark',
  'Rowan',
  'Vale',
  'Underhill',
  'Sedge',
];

/** What to look for in somebody (`sitter`). */
export interface Want {
  species: string;
  stage: string;
  woman: boolean;
  build?: Build;
  /** Index into SKIN_TONES. */
  skin?: number;
  style?: HairStyle;
  beard?: Beard;
  bald?: boolean;
  job?: string;
  tier?: string;
  /** More to wear, to show a piece off. */
  more?: { kind: ExtraKind; color: number }[];
}

/** Someone the look function really gives (an id and a family name), found by looking through them. */
function cast(want: Want, salt: number): ResidentLookInput {
  for (let n = 0; n < 20000; n++) {
    const id = 1 + ((n * 7 + salt * 131) % 9973);
    const family = FAMILIES[(n + salt * 3) % FAMILIES.length]!;
    const p = personLook(id, family, want.stage);
    if (p.woman !== want.woman) continue;
    if (want.build && p.build !== want.build) continue;
    if (want.skin !== undefined && p.skin !== SKIN_TONES[want.skin]) continue;
    if (want.style && p.style !== want.style) continue;
    if (want.beard && p.beard !== want.beard) continue;
    if (want.bald !== undefined && p.bald !== want.bald) continue;
    return {
      species: want.species,
      look: id,
      stage: want.stage,
      id,
      family,
      ...(want.job ? { job: want.job } : {}),
      tier: want.tier ?? 'settler',
    };
  }
  return { species: want.species, look: salt, stage: want.stage, id: salt, family: FAMILIES[0]! };
}

/** The twelve: every stage, build, skin tone and head of hair, and each folk's color at a neck. */
const TWELVE: Want[] = [
  {
    species: 'badger',
    stage: 'adult',
    woman: false,
    build: 'middling',
    skin: 1,
    style: 'part',
    beard: 'none',
    bald: false,
    job: 'woodcutter',
  },
  {
    species: 'fox',
    stage: 'adult',
    woman: true,
    build: 'slight',
    skin: 0,
    style: 'bun',
    job: 'market-stall',
  },
  { species: 'hedgehog', stage: 'elder', woman: false, build: 'stout', skin: 2, beard: 'beard', bald: true },
  { species: 'mouse', stage: 'elder', woman: true, build: 'middling', skin: 4, style: 'bun' },
  { species: 'otter', stage: 'child', woman: true, skin: 3, style: 'braid' },
  { species: 'rabbit', stage: 'child', woman: false, skin: 5, style: 'crop' },
  {
    species: 'squirrel',
    stage: 'young',
    woman: false,
    build: 'slight',
    skin: 3,
    style: 'crop',
    beard: 'mustache',
    job: 'builders-yard',
  },
  { species: 'badger', stage: 'adult', woman: true, build: 'stout', skin: 5, style: 'curls', job: 'bakery' },
  {
    species: 'fox',
    stage: 'adult',
    woman: false,
    build: 'stout',
    skin: 0,
    style: 'crop',
    beard: 'none',
    bald: false,
    tier: 'merchant',
  },
  {
    species: 'otter',
    stage: 'adult',
    woman: true,
    build: 'middling',
    skin: 2,
    style: 'bob',
    job: 'farmhouse',
  },
  { species: 'rabbit', stage: 'young', woman: true, build: 'slight', skin: 1, style: 'braid' },
  {
    species: 'mouse',
    stage: 'adult',
    woman: false,
    build: 'middling',
    skin: 4,
    style: 'part',
    beard: 'beard',
    bald: false,
    job: 'fishers-hut',
  },
];

/** Someone of the twelve, for a page that wants people dressed as the valley dresses them (`n` wraps round). */
export function oneOfTwelve(n: number): ResidentLookInput {
  const k = ((n % TWELVE.length) + TWELVE.length) % TWELVE.length;
  return cast(TWELVE[k]!, k + 1);
}

/** Someone the valley really has who is as asked, dressed as it dresses them (the faces sheet's sitters). */
export function sitter(want: Want, salt: number): ResidentLookInput {
  return cast(want, salt);
}

/** Four families: a grandparent, two grown and two children each, under one name. */
function families(): ResidentLookInput[] {
  const out: ResidentLookInput[] = [];
  const folk = ['rabbit', 'otter', 'badger', 'fox'];
  ['Thistlewood', 'Marsh', 'Applewhite', 'Sedge'].forEach((family, f) => {
    ['elder', 'adult', 'adult', 'child', 'child'].forEach((stage, k) => {
      const id = 100 + f * 17 + k * 3;
      out.push({ species: folk[f]!, look: id, stage, id, family, tier: 'settler' });
    });
  });
  return out;
}

export interface PeopleSheet {
  group: Group;
  figures: Figure[];
  /** The width of the row, for the camera. */
  width: number;
  text: string;
}

/** The rig sheet's poses, degrees: the elbows' and the knees' flex, the spine's bow and twist. */
const RIG_SHEET: readonly (readonly [elbow: number, knee: number, bow: number, twist: number])[] = [
  [0, 0, 0, 0],
  [45, 45, 0, 0],
  [90, 90, 0, 0],
  [130, 130, 0, 0],
  [0, 0, 30, 0],
  [0, 0, 60, 0],
  [0, 0, 0, 30],
];

export function buildPeople(
  q: URLSearchParams,
  material: Material,
  nearMaterial: Material,
  /** A material of its own with the joints and the spine set by hand (radians), for `&sheet=rig`. */
  posed?: (
    near: boolean,
    pose: readonly [number, number, number, number],
    hand: readonly [number, number, number, number],
  ) => Material,
): PeopleSheet {
  const level = (q.get('level') ?? 'full') as ResidentDetail;
  const turn = Number(q.get('turn') ?? 0);
  const only = q.get('only');
  const familiesCast = q.get('cast') === 'families';
  let inputs = familiesCast ? families() : TWELVE.map((w, i) => cast(w, i + 1));
  if (only !== null) inputs = [inputs[Number(only) % inputs.length]!];
  const rig = q.get('sheet') === 'rig' && posed !== undefined;
  const numbers = (key: string): number[] => (q.get(key) ?? '').split(',').filter(Boolean).map(Number);
  const grips = numbers('grips');
  const hand = numbers('hand');
  if (rig) {
    const who = inputs[Number(q.get('who') ?? 0) % inputs.length]!;
    inputs = (grips.length > 0 ? grips : RIG_SHEET).map(() => who);
  }
  const group = new Group();
  const figures: Figure[] = [];
  const gap = Number(q.get('gap') ?? (familiesCast ? 0.115 : 0.152));
  const names: string[] = [];
  const bundles = (q.get('bundle') ?? '').split(',').filter(Boolean);
  inputs.forEach((input, i) => {
    const look = residentLook(input);
    if (!familiesCast && only === null && !rig) look.extras.push(...(TWELVE[i]!.more ?? []));
    // `&bare=1`: the body and head alone; `&wear=apron,coat` adds pieces to everyone.
    if (q.get('bare') === '1') look.extras.length = 0;
    for (const kind of (q.get('wear') ?? '').split(',').filter(Boolean))
      look.extras.push({ kind: kind as ExtraKind, color: Number(q.get('color') ?? 0x8a5a3a) });
    // `&each=hat:knit,hat:cap,cloak.hood`: one entry a figure in turn (a `.` joins pieces), to see a rack of them.
    const each = (q.get('each') ?? '').split(',').filter(Boolean);
    if (each.length > 0)
      each[i % each.length]!.split('.').forEach((kind, k) =>
        look.extras.push({
          kind: kind as ExtraKind,
          color: Number(q.get('color') ?? EACH_COLORS[(i + k * 3) % EACH_COLORS.length]),
        }),
      );
    // `&winter=1`: wrapped up as the game wraps them: a coat, a knitted hat, a scarf in the folk's color.
    if (q.get('winter') === '1') {
      wearCoat(look, WINTER_COATS[(i * 5 + 1) % WINTER_COATS.length]!);
      if (!look.extras.some((e) => e.kind.startsWith('hat:')))
        look.extras.push({ kind: 'hat:knit', color: WINTER_WOOL[(i * 7 + 2) % WINTER_WOOL.length]! });
      const k = look.extras.findIndex((e) => e.kind === 'kerchief');
      if (k >= 0) look.extras[k] = { kind: 'scarf', color: look.folk };
    }
    // `&prop=broom`: something held, drawn with the figure's motion.
    const propKind = q.get('prop') as PropKind | null;
    const rad = Math.PI / 180;
    const pose = RIG_SHEET[grips.length > 0 ? 0 : i % RIG_SHEET.length]!;
    const fig = makePerson(
      look,
      rig
        ? posed!(
            level === 'near',
            [pose[0] * rad, pose[1] * rad, pose[2] * rad, pose[3] * rad],
            [grips[i] ?? hand[0] ?? 0, hand[1] ?? 0, hand[2] ?? 0, hand[3] ?? 0],
          )
        : level === 'near'
          ? nearMaterial
          : material,
      level,
      i * 1.7,
      propKind ? { kind: propKind, color: 0x7a2e2a } : null,
      // `&bundle=bread,logs`: a carried bundle each in turn (with `&anim=carry`).
      bundles.length > 0 ? bundles[i % bundles.length]! : null,
    );
    // Families stand a little apart from each other.
    const x = (i - (inputs.length - 1) / 2) * gap + (familiesCast ? (Math.floor(i / 5) - 1.5) * 0.07 : 0);
    fig.group.position.set(x, 0, 0);
    fig.group.rotation.y = turn;
    group.add(fig.group);
    figures.push(fig);
    names.push(
      rig
        ? grips.length > 0
          ? `grip ${grips[i]}`
          : `elbow ${pose[0]} knee ${pose[1]} bow ${pose[2]} twist ${pose[3]}`
        : `${input.stage} ${look.build} ${look.hairStyle}${look.beard !== 'none' ? ` ${look.beard}` : ''}`,
    );
  });
  if (q.get('lamp') === '1') {
    // A street lamp's light from a little above and in front, warm.
    const lamp = new PointLight(0xffc27a, 1.6, 3, 1.6);
    lamp.position.set(0.3, 0.75, 0.7);
    group.add(lamp);
  }
  const width = (inputs.length - 1) * gap + (familiesCast ? 0.3 : 0) + 0.2;
  return { group, figures, width, text: `people (${level}): ${names.join(', ')}` };
}
