import {
  artKitId,
  beatWings,
  flierArt,
  flierMaking,
  kitById,
  moduleAnchors,
  NEST_HEIGHT,
  newFlex,
  newFowlMatrices,
  newFowlPose,
  poseFowl,
  setJoint,
  setNape,
  SPADE_TOP,
  spadeArt,
  storkMaking,
  storkNest,
  SURFACE,
  type FlierArt,
  type FlierKind,
  type Making,
  type StorkArt,
} from '@qoti/art';
import { MAP_SIZE, Terrain, TICKS_PER_HOUR, TICKS_PER_SECOND, treeSpecies } from '@qoti/sim';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Euler,
  Matrix4,
  Mesh,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Coming } from '../ahead';
import {
  dayNumber,
  geeseAt,
  kestrelAbout,
  kestrelPath,
  owlAt,
  owlLook,
  planKestrel,
  planSwallows,
  robinAbout,
  robinPath,
  rookAt,
  rookFlight,
  rookOnField,
  shootingStarAt,
  skeinSlot,
  SOAR_HOME,
  SOAR_OUT,
  storkAt,
  storkChimney,
  storkSoar,
  swallowAt,
  swallowsAbout,
  swallowsLow,
  type Chimney,
  type ShootingStar,
  type Skein,
  type Spot,
  type StorkState,
  type SwallowFlock,
} from '../birdsPlan';
import { BirdsTime } from '../birdsTime';
import { hash2 } from '../coords';
import { drawDef } from '../defs';
import {
  buildingKey,
  buildingKitOptions,
  buildingMatrix,
  buildingVariantGeometry,
  standLevel,
  treeGeometry,
} from '../kitGeometry';
import { FramePool } from '../pool';
import { shownTime, type ShownTime } from '../shownTime';
import { registerSoundSpots, type SoundSpot } from '../soundSpots';
import { groundY } from '../surface';

import { standing, trunkAt } from '../woods';
import { horizonSeed } from './horizon';
import type { LayerContext, RenderLayer } from './types';

/**
 * P7E the birds of the season, for looks and sound only. A stork pair nests on one chimney from
 * spring into summer (the same chimney every year while the house stands; the nest stays through
 * the winter), clattering their bills at dawn, one of them off soaring in wide circles by day.
 * Swallows skim meadows and water on summer evenings and after rain. In autumn a skein of geese
 * crosses high over the valley in a V, morning or dusk. Before rain the swallows are down on the
 * river. The rooks of the valley sleep in the tall trees by the town: out at first light, home at dusk,
 * round the wood once with a great deal to say. A kestrel hangs over open ground, a barn owl sits on a
 * gable at night looking about it, and in the cold months a robin has somebody's spade. Everything comes from the shared Mirror
 * through seeded hashes (render/birdsPlan.ts), on a time of the birds' own (render/birdsTime.ts: the wall's
 * clock for their loops, the Mirror's for their hours), so both seats see the same birds in the same places and
 * none of them ever stops in the air; only wingbeats and steps run on the local clock. A bird on the wing is one piece
 * whose wings bend as they beat (packages/art/src/birdMotion.ts); on its feet it goes as the yard's do
 * (kits/fowl.ts `poseFowl`), the head waiting while the body comes up to it. The nest and its pair show
 * on every preset; swallows and geese follow `QualityPreset.critters` (none on Low). A moving layer
 * of a few instanced draws, asking for frames only while a bird is in view.
 */

/** Swallow flocks near the focus, by the critters' preset. */
export const SWALLOW_CAP: Record<'none' | 'some' | 'all', number> = { none: 0, some: 1, all: 2 };
/** Past this many tiles from the focus the stork pair is not drawn. */
const STORK_REACH = 90;

/** Rooks in the wood by the town, by the critters' preset. */
export const ROOKS: Record<'none' | 'some' | 'all', number> = { none: 0, some: 12, all: 20 };
/** A rook's size: twice life, or it is a speck from over the town. */
const ROOK_SIZE = 1;
/** The birds' day ends just short of midnight, whatever errand they were on. */
const LAST_HOUR = 23.99;
/** How far from the town's middle the rooks' wood is looked for, and how far their fields are from it (tiles). */
const ROOKERY = [9, 46] as const;

/** Debug and tests: what the layer drew on its last frame, and where. */
export const birdsShown = { stork: 0, swallow: 0, goose: 0, rook: 0, kestrel: 0, owl: 0, robin: 0 };
export const birdsSpots: {
  stork: [number, number, number] | null;
  swallows: [number, number][];
  geese: [number, number, number] | null;
  clatter: boolean;
  rooks: [number, number, number] | null;
  kestrel: [number, number, number] | null;
  owl: [number, number, number] | null;
  robin: [number, number, number] | null;
} = {
  stork: null,
  swallows: [],
  geese: null,
  clatter: false,
  rooks: null,
  kestrel: null,
  owl: null,
  robin: null,
};
/** Debug: moves the birds' clock on by seconds (the software renderer crawls). */
export const birdsSkip = { seconds: 0, hold: false };
/** Debug: shows the night's star held part way across the sky, toward a bearing (radians), for shots. */
export const starForce: { bearing: number | null } = { bearing: null };
/** The far edge of the land the horizon paints (its haze curtain), in tiles beyond the map. */
const CURTAIN_OUT = 230;

interface FlierPools {
  art: FlierArt;
  air: FramePool;
  /** On its feet: all but the legs, and the legs. */
  body: FramePool | null;
  leg: FramePool | null;
}
const parts = (pl: FlierPools): FramePool[] => [pl.air, pl.body, pl.leg].filter((p) => p !== null);

/** What a rook on its feet was doing a frame ago: where it was, how far through its steps, and how much of a walk it is. */
interface Stroll {
  x: number;
  z: number;
  steps: number;
  move: number;
}

/** The rooks' wood: its middle at the height of its roof, the branches they sleep on, the field they go to. */
interface Rookery {
  wood: Spot;
  branches: Spot[];
  field: Spot;
}

/** What a roof is covered with (the kits' surface ids). */
const ROOFING: ReadonlySet<number> = new Set([SURFACE.tile, SURFACE.slate, SURFACE.thatch, SURFACE.zinc]);
const gables = new Map<string, Spot | null>();
/** The end of a house's ridge: the highest corner of its roof, and of those the one farthest out. In world units. */
export function gableOf(mirror: LayerContext['mirror'], id: number): Spot | null {
  const b = mirror.buildings.get(id);
  const def = b && drawDef(b.def);
  const kit = def ? kitById.get(artKitId(def.art)) : undefined;
  if (!b || !kit) return null;
  // (Read once for each house as it stands: it takes the whole kit.)
  const key = `${b.id}|${b.x}|${b.z}|${b.rot}|${buildingKey(b, 'low')}`;
  const known = gables.get(key);
  if (known !== undefined) return known;
  if (gables.size > 200) gables.clear();
  const opts = buildingKitOptions(b);
  const stacks = moduleAnchors(kit.anchors?.(opts) ?? {}, opts).smoke ?? [];
  const g = buildingVariantGeometry(b, 'low');
  const pos = g.getAttribute('position');
  const made = g.getAttribute('surface');
  // The roof's own faces, by what they are covered with: a chimney stands higher and is no perch.
  const clear = (i: number): boolean =>
    ROOFING.has(made?.getX(i) ?? 0) &&
    stacks.every((s) => Math.hypot(pos.getX(i) - s[0], pos.getZ(i) - s[2]) > 0.34);
  let top = -Infinity;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > top && clear(i)) top = pos.getY(i);
  const v = new Vector3();
  let far = -1;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < top - 0.04 || !clear(i)) continue;
    const d = Math.hypot(pos.getX(i), pos.getZ(i));
    if (d > far) {
      far = d;
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
  }
  g.dispose();
  if (far < 0) {
    gables.set(key, null);
    return null;
  }
  // A step in from the very end, so both feet are on it.
  const k = far > 0.2 ? (far - 0.1) / far : 1;
  v.x *= k;
  v.z *= k;
  v.applyMatrix4(
    buildingMatrix(b.def, b.x, b.z, b.rot, standLevel(mirror, b.def, b.x, b.z, b.rot), new Matrix4()),
  );
  const spot = { x: v.x, y: v.y, z: v.z };
  gables.set(key, spot);
  return spot;
}

interface StorkPools {
  art: StorkArt;
  body: FramePool;
  legs: FramePool;
  air: FramePool;
}
const storkParts = (pl: StorkPools): FramePool[] => [pl.body, pl.legs, pl.air];
/** How high a stork's shoulders are when it stands (its art in the air is about those). */
const STORK_SHOULDER = 0.32;

/** Every home's chimney top, in world units (the first smoke anchor of each built home). */
export function chimneysOf(mirror: LayerContext['mirror']): Chimney[] {
  const homes = new Set<number>();
  for (const h of mirror.households.values()) homes.add(h.homeId);
  const out: Chimney[] = [];
  const v = new Vector3();
  const m = new Matrix4();
  for (const b of mirror.buildings.values()) {
    if (b.stage !== 'built' || !homes.has(b.id)) continue;
    const def = drawDef(b.def);
    const kit = def ? kitById.get(artKitId(def.art)) : undefined;
    if (!kit?.anchors) continue;
    const opts = buildingKitOptions(b);
    const smoke = moduleAnchors(kit.anchors(opts) || {}, opts).smoke?.[0];
    if (!smoke) continue;
    buildingMatrix(b.def, b.x, b.z, b.rot, standLevel(mirror, b.def, b.x, b.z, b.rot), m);
    v.set(smoke[0], smoke[1], smoke[2]).applyMatrix4(m);
    out.push({ id: b.id, x: v.x, y: v.y, z: v.z });
  }
  return out;
}

/** Nothing doing: what a bird's pose starts from. */
const STILL = newFowlPose();
/** 0 to 1 as `x` goes from `a` to `b`, eased. */
const ease = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function birdsLayer(): RenderLayer & { setNear(distance: number): void } {
  let ctx: LayerContext | null = null;
  let seed = 0;
  let chimney: Chimney | null = null;
  let chimneyDirty = true;
  let nest: Mesh | null = null;
  let nestChicks = -1;
  const nestGeo = new Map<number, BufferGeometry>();
  const storks = new Map<string, StorkPools>();
  const fliers = new Map<string, FlierPools>();
  let figureNear = 0;
  /** The time they keep, and whether anybody was up on an errand by the hour last frame. */
  const time = new BirdsTime();
  let aloft = false;
  let local = 0;
  let lastDrawn = false;
  let flocks: SwallowFlock[] = [];
  let flockKey = '';
  let state: StorkState | null = null;
  let skein: Skein | null = null;
  /** Not looked for yet, or none to be had, or the one. */
  let rookery: Rookery | null | undefined;
  let landDirty = true;
  let kestrel: { x: number; z: number; seed: number } | null = null;
  let gable: Spot | null = null;
  let gableKey = '';
  let spade: FramePool | null = null;
  let robinSpot: (Spot & { seed: number }) | null = null;
  let robinKey = '';
  let clatterOn = false;
  let unregister: (() => void) | null = null;
  let star: Mesh<BufferGeometry, ShaderMaterial> | null = null;
  let starPos: BufferAttribute | null = null;
  let starOn = false;
  const head = new Vector3();
  const tail = new Vector3();
  const side = new Vector3();
  const m = new Matrix4();
  const base = new Matrix4();
  const part = new Matrix4();
  const q = new Quaternion();
  const e = new Euler(0, 0, 0, 'YXZ');
  const p = new Vector3();
  const sc = new Vector3(1, 1, 1);
  const flex = newFlex();
  const pose = newFowlPose();
  const feet = newFowlMatrices();
  const strolls: Stroll[] = [];
  let step = 0;
  let soar = 0;

  /** Whether a make can be drawn (where nobody makes them ahead, it is made where it is wanted). */
  const has = (m: Making): boolean => ctx?.ahead?.has(m) ?? true;

  /** The storks' pools, or the far ones while the near are being made; null while there are neither. */
  function storkPools(near: boolean): StorkPools | null {
    const key = near ? 'near' : 'far';
    let pl = storks.get(key);
    if (!pl) {
      const making = storkMaking(key);
      if (!has(making)) return near ? storkPools(false) : null;
      const art = making.get();
      pl = {
        art,
        body: flying(art.body, 4),
        legs: flying(art.legs, 4),
        air: flying(art.air.body, 2),
      };
      storks.set(key, pl);
    }
    return pl;
  }

  // (The art is kept by its kit and shared; a pool disposes of what it was given.)
  const flying = (g: BufferGeometry, n: number): FramePool =>
    new FramePool(ctx!.scene, g.clone(), ctx!.figures ?? ctx!.material, n);

  function flierPools(kind: FlierKind, near: boolean): FlierPools | null {
    const key = `${kind}:${near}`;
    let pl = fliers.get(key);
    if (!pl) {
      const making = flierMaking(kind, near ? 'near' : 'far');
      if (!has(making)) return near ? flierPools(kind, false) : null;
      const art = making.get();
      pl = {
        art,
        air: flying(art.body, 16),
        body: art.perch ? flying(art.perch.body, 8) : null,
        leg: art.perch ? flying(art.perch.leg, 16) : null,
      };
      fliers.set(key, pl);
      for (const pool of parts(pl)) pool.begin();
    }
    return pl;
  }

  /** Whether a bird here is near enough for its finer make. */
  const isNear = (x: number, y: number, z: number): boolean =>
    figureNear > 0 && ctx!.env!.camera.position.distanceTo(p.set(x, y, z)) < figureNear;

  function place(
    x: number,
    y: number,
    z: number,
    heading: number,
    pitch: number,
    roll: number,
    s: number,
  ): void {
    e.set(pitch, heading, roll);
    q.setFromEuler(e);
    p.set(x, y, z);
    sc.set(s, s, s);
    base.compose(p, q, sc);
  }

  /**
   * A bird on the wing where `base` is: `phase` of its beat (cycles), with how much `power` (0 it glides), its wings
   * drawn back along it by `fold`.
   */
  function onWing(kind: FlierKind, near: boolean, phase: number, power = 1, fold = 0): void {
    const pl = flierPools(kind, near);
    if (!pl) return;
    const up = beatWings(kind, pl.art.wing, phase, power, flex, fold);
    pl.air.push(m.multiplyMatrices(base, part.makeTranslation(0, up, 0)), flex);
  }

  /** A bird on its feet where `base` is, as `pose` has it (cleared for the next). */
  function onFeet(kind: FlierKind, near: boolean, tilt = 0): void {
    const pl = flierPools(kind, near);
    const art = pl?.art.perch;
    if (!art || !pl?.body || !pl.leg) return;
    poseFowl(art, pose, base, feet);
    // (An owl's head turns farther than a neck would let it, and leans over.)
    if (kind === 'owl')
      setJoint(feet.bend.body, art.neck.y, art.neck.z, art.neck.length, art.neck.way, 0, pose.yaw, tilt);
    pl.body.push(feet.body, feet.bend.body);
    for (const i of [0, 1] as const) pl.leg.push(feet.legs[i], feet.bend.legs[i]);
    Object.assign(pose, STILL);
  }

  function setNest(chicks: number): void {
    if (!ctx) return;
    if (!chimney) {
      if (nest) nest.visible = false;
      return;
    }
    if (!nest) {
      nest = new Mesh(storkNest(0), ctx.material);
      nest.matrixAutoUpdate = false;
      nest.castShadow = true;
      ctx.scene.add(nest);
    }
    if (chicks !== nestChicks) {
      let g = nestGeo.get(chicks);
      if (!g) {
        g = storkNest(chicks);
        nestGeo.set(chicks, g);
      }
      nest.geometry = g;
      nestChicks = chicks;
    }
    nest.visible = true;
    nest.matrix.makeTranslation(chimney.x, chimney.y - 0.015, chimney.z);
    nest.matrixWorldNeedsUpdate = true;
  }

  /** One stork standing (or sitting) on the nest. */
  function drawOnNest(pl: StorkPools, c: Chimney, which: number, st: StorkState, sitting: boolean): void {
    const t = local + which * 3.7;
    const heading = hash(which, 11) * 6.283 + Math.sin(t * 0.13 + which) * 0.5;
    const ox = which === 0 ? 0.055 : -0.07;
    const oz = which === 0 ? -0.03 : 0.05;
    const top = c.y - 0.015 + NEST_HEIGHT * 0.86;
    const y = sitting ? top - 0.2 : top;
    // The head: looking about; a preen now and then; at dawn the clatter, thrown back over the back.
    let neck = Math.sin(t * 0.31) * 0.07;
    let yaw = Math.sin(t * 0.21 + which * 2) * 0.7;
    let bill = -neck;
    const cyc = 13 + which * 4;
    const ph = (t % cyc) / cyc;
    if (st.clatter) {
      const bout = boutAt(local);
      if (bout > 0) {
        neck = -2.5 * bout;
        bill = (-0.55 + Math.sin(local * 38 + which) * 0.07) * bout;
        yaw *= 1 - bout;
      }
    } else if (ph > 0.8 && ph < 0.95) {
      const k = Math.sin(((ph - 0.8) / 0.15) * Math.PI);
      neck = 1.15 * k;
      bill = (0.95 + 0.12 * Math.sin(local * 19)) * k;
      yaw = 1.1 * k;
    }
    place(c.x + ox, y, c.z + oz, heading, 0, 0, 0.92);
    const { y: ny, z: nz, length, way } = pl.art.neck;
    pl.body.push(base, setNape(flex, ny, nz, length, way, neck, yaw, bill));
    if (!sitting) pl.legs.push(base);
    birdsShown.stork++;
  }

  /** The dawn clatter comes in bouts: 0 between them, up to 1 while the heads are back. */
  function boutAt(t: number): number {
    const cyc = 11;
    const ph = t % cyc;
    if (ph > 3.4) return 0;
    return Math.min(1, ph / 0.45) * Math.min(1, (3.4 - ph) / 0.5);
  }

  /** The mate in the air: out on a wide circle and home again. */
  function drawSoaring(pl: StorkPools, c: Chimney, st: StorkState): void {
    const turn = time.air * 0.16;
    const a = storkSoar(st, seed, turn);
    const b = storkSoar(st, seed, turn + 0.03);
    const top = c.y + NEST_HEIGHT + 0.25;
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    // Climbing or coming in, the wings work; on the circle they are held out, with a slow beat now and then.
    const working = 1 - a.out;
    const idle = 0.12 + 0.4 * ease(0.86, 1, Math.sin(local * 0.45)) * a.out;
    place(
      c.x + a.x,
      top + a.y + STORK_SHOULDER * 0.92,
      c.z + a.z,
      heading,
      0.12 - 0.5 * working * (st.u < 0.5 ? 1 : -0.4),
      -0.3 * a.out,
      0.92,
    );
    const { art, air } = pl;
    // (Its beat's own count, or it would jump as the pace of it changes.)
    soar = (soar + (step * (3.2 + 3 * working)) / 6.283) % 1;
    const up = beatWings('stork', art.air.wing, soar, Math.max(working, idle), flex);
    air.push(m.multiplyMatrices(base, part.makeTranslation(0, up, 0)), flex);
    birdsShown.stork++;
  }

  function hash(i: number, salt: number): number {
    const x = Math.sin((i + 1) * 12.9898 + seed * 0.37 + salt * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function drawSwallows(f: SwallowFlock): void {
    if (!ctx) return;
    for (let i = 0; i < f.n; i++) {
      const a = swallowAt(i, f.seed, time.air, f.low);
      const b = swallowAt(i, f.seed, time.air + 0.06, f.low);
      const x = f.x + a.x;
      const z = f.z + a.z;
      const y = groundY(ctx.mirror, x, z) + a.y;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const heading = Math.atan2(dx, dz);
      const c = swallowAt(i, f.seed, time.air + 0.12, f.low);
      const turn = Math.atan2(c.x - b.x, c.z - b.z) - heading;
      const bank = Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(turn), Math.cos(turn)) * 9));
      const climb = Math.atan2(b.y - a.y, Math.hypot(dx, dz) || 1e-3);
      const near = isNear(x, y, z);
      place(x, y, z, heading, -climb, -bank, 0.75);
      // A flurry of quick beats, then a glide with the wings swept.
      const ph = (local * 0.8 + i * 0.37) % 1;
      const power = ease(0, 0.08, ph) * (1 - ease(0.55, 0.66, ph));
      onWing('swallow', near, local * 5.4 + i * 0.16, power, 0.16 * (1 - power));
    }
    birdsShown.swallow += f.n;
    birdsSpots.swallows.push([f.x, f.z]);
  }

  function drawGeese(s: Skein): void {
    if (!ctx) return;
    const heading = Math.atan2(s.dx, s.dz);
    for (let i = 0; i < s.n; i++) {
      const slot = skeinSlot(i, s.seed);
      // The V breathes a little, each bird holding its place loosely.
      const drift = Math.sin(local * 0.5 + i * 1.9) * 0.08;
      const x = s.x - s.dx * (slot.back + drift) - s.dz * slot.side;
      const z = s.z - s.dz * (slot.back + drift) + s.dx * slot.side;
      const y = s.y + Math.sin(local * 0.7 + i * 1.3) * 0.07 - slot.back * 0.03;
      const near = isNear(x, y, z);
      place(x, y, z, heading, 0, 0, 1.15);
      // They row, no two in time, and now and then one of them rests on its wings a moment.
      const rest = ease(0.93, 0.99, Math.sin(local * 0.37 + i * 2.4));
      onWing('goose', near, local * 1.19 + i * 0.334, 1 - 0.85 * rest);
    }
    birdsShown.goose += s.n;
    birdsSpots.geese = [s.x, s.z, s.y];
  }

  /** The rooks' wood: the best stand of tall trees near the town by the valley's seed, read from the map again when it changes. */
  function findRookery(): Rookery | null {
    if (!ctx) return null;
    const mm = ctx.mirror;
    const tree = mm.layers.tree;
    if (!tree) return null;
    let [cx, cz, n] = [0, 0, 0];
    for (const b of mm.buildings.values()) {
      cx += b.x;
      cz += b.z;
      n++;
    }
    [cx, cz] = n ? [cx / n, cz / n] : [MAP_SIZE / 2, MAP_SIZE / 2];
    let best = -1;
    let [wx, wz] = [0, 0];
    const R = ROOKERY[1];
    for (let z = Math.max(4, Math.floor(cz - R)); z < Math.min(MAP_SIZE - 4, cz + R); z += 3)
      for (let x = Math.max(4, Math.floor(cx - R)); x < Math.min(MAP_SIZE - 4, cx + R); x += 3) {
        if (!tree[z * MAP_SIZE + x]) continue;
        const d = Math.hypot(x - cx, z - cz);
        if (d < ROOKERY[0] || d > R) continue;
        const at = standing(tree, x, z);
        const score = Math.min(0.6, at.trees / 40) + 0.35 * hash2(x, z, 1009 + (seed % 97)) - 0.006 * d;
        if (score > best) {
          best = score;
          [wx, wz] = [x, z];
        }
      }
    if (best < 0) return null;
    const branches: Spot[] = [];
    for (let dz = -4; dz <= 4; dz++)
      for (let dx = -4; dx <= 4; dx++) {
        const [x, z] = [wx + dx, wz + dz];
        const v = mm.tree(x, z);
        if (!v) continue;
        const [px, pz] = trunkAt(standing(tree, x, z), x, z);
        branches.push({ x: px, y: groundY(mm, px, pz) + crown(v) * (0.86 + 0.2 * hash2(x, z, 1013)), z: pz });
      }
    branches.sort((a, b) => b.y - a.y || a.x - b.x || a.z - b.z);
    const roof = branches[0]?.y ?? groundY(mm, wx, wz) + 2;
    // Their field: the most open ground a good way off and out of the town, plowed for choice.
    let field: Spot = { x: wx + 24, y: roof, z: wz };
    let most = 0;
    for (let i = 0; i < 48; i++) {
      const a = (hash2(seed, 5, 1019) + (i % 24) / 24) * 6.283;
      const far = i < 24 ? 24 : 34;
      const [x, z] = [Math.floor(wx + Math.sin(a) * far), Math.floor(wz + Math.cos(a) * far)];
      if (x < 8 || z < 8 || x > MAP_SIZE - 8 || z > MAP_SIZE - 8) continue;
      if (Math.hypot(x - cx, z - cz) < 20) continue;
      let open = 0;
      for (let dz = -4; dz <= 4; dz += 2)
        for (let dx = -4; dx <= 4; dx += 2) {
          const [qx, qz] = [x + dx, z + dz];
          if (mm.tree(qx, qz) || mm.occupant(qx, qz) || mm.water(qx, qz) || mm.road(qx, qz)) continue;
          open += mm.terrain(qx, qz) === Terrain.field ? 1.6 : 1;
        }
      if (open <= most) continue;
      most = open;
      field = { x: x + 0.5, y: groundY(mm, x + 0.5, z + 0.5) + 0.1, z: z + 0.5 };
    }
    return { wood: { x: wx + 0.5, y: roof, z: wz + 0.5 }, branches, field };
  }

  const crowns = new Map<number, number>();
  /** How high a grown tree of a kind stands (tiles). */
  function crown(v: number): number {
    const k = treeSpecies(v);
    let h = crowns.get(k);
    if (h === undefined) {
      const g = treeGeometry(k);
      g.computeBoundingBox();
      h = g.boundingBox!.max.y;
      crowns.set(k, h);
    }
    return h;
  }

  function drawRooks(now: ShownTime, n: number): void {
    if (!ctx?.env || !rookery || !rookery.branches.length) return;
    const { wood, branches, field } = rookery;
    const f = ctx.env.focus;
    if (Math.hypot(wood.x - f.x, wood.z - f.z) > 80 && Math.hypot(field.x - f.x, field.z - f.z) > 60) return;
    for (let i = 0; i < n; i++) {
      const st = rookAt(i, now.season, now.day, now.hour, seed);
      if (st.at === 'away') {
        // Two in three of them are on their field, walking it over; the rest have business elsewhere.
        if (i % 3 === 2 || Math.hypot(field.x - f.x, field.z - f.z) > 45) continue;
        const w = rookOnField(i, seed, time.air);
        const [x, z] = [field.x + w.x, field.z + w.z];
        if (
          ctx.mirror.occupant(Math.floor(x), Math.floor(z)) ||
          ctx.mirror.water(Math.floor(x), Math.floor(z))
        )
          continue;
        const y = groundY(ctx.mirror, x, z);
        const near = isNear(x, y, z);
        place(x, y, z, w.heading, 0, 0, ROOK_SIZE);
        // It walks it over, or when it is in a hurry skips; then digs, or stands and looks about it.
        const gait = strollOf(i, x, z);
        const skips = hash2(Math.floor((time.air + i) / 9), seed + i, 1117) < 0.35;
        pose.phase = gait.steps;
        pose.move = skips ? 0 : gait.move;
        pose.hop = skips ? 0.55 * gait.move * Math.abs(Math.sin(gait.steps * 6.283)) : 0;
        pose.down = w.bow / 0.9;
        pose.yaw = glance(i, 1 - gait.move) * (1 - pose.down);
        onFeet('rook', near);
        birdsShown.rook++;
        birdsSpots.rooks = [x, z, 0];
        continue;
      }
      const branch = branches[(i * 3) % branches.length]!;
      birdsShown.rook++;
      if (st.at === 'branch') {
        // It shifts and looks about, bows into a caw, and as the light goes puts its head down.
        const t = local * 0.4 + i * 2.7;
        const near = isNear(branch.x, branch.y, branch.z);
        const settled = ease(0.985, 1, Math.sin(t * 0.8));
        const caw = settled ? Math.max(0, Math.sin(local * 6 + i)) ** 0.7 * settled : 0;
        place(branch.x, branch.y, branch.z, hash(i, 17) * 6.283 + Math.floor(t / 7) * 1.1, 0, 0, ROOK_SIZE);
        pose.tip = 0.3 * caw - 0.12;
        pose.stretch = -0.55 * caw;
        pose.yaw = glance(i, 1) * (1 - settled);
        onFeet('rook', near);
        continue;
      }
      aloft = true;
      const a = rookFlight(i, seed, st.u, st.home, field, branch, wood);
      const b = rookFlight(i, seed, Math.min(1, st.u + 0.008), st.home, field, branch, wood);
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const run = Math.hypot(dx, dz) || 1e-3;
      // Rowing, with a glide thrown in.
      const ph = (local * 0.35 + hash(i, 19)) % 1;
      const power = ease(0, 0.06, ph) * (1 - ease(0.72, 0.8, ph));
      const near = isNear(a.x, a.y, a.z);
      place(
        a.x,
        a.y,
        a.z,
        Math.atan2(dx, dz),
        Math.max(-0.7, Math.min(0.7, -Math.atan2(b.y - a.y, run))),
        0.18 * Math.sin(local * 0.9 + i),
        ROOK_SIZE,
      );
      onWing('rook', near, local * 1.75 + i * 0.366, power);
      birdsSpots.rooks = [a.x, a.z, a.y];
    }
  }

  /** Looking about in jerks, as birds do: the turn of the head (rad), `k` of it. */
  function glance(i: number, k: number): number {
    const n = Math.floor(local * 1.1 + i * 0.7);
    return (hash(n * 31 + i, 43) - 0.5) * 2 * k;
  }

  /** How rook `i` is going, from where it was a frame ago. */
  function strollOf(i: number, x: number, z: number): Stroll {
    const was = (strolls[i] ??= { x, z, steps: hash(i, 41), move: 0 });
    const went = Math.hypot(x - was.x, z - was.z);
    was.x = x;
    was.z = z;
    // (From one field to another is not a step.)
    const walked = went < 0.3 ? went : 0;
    was.steps = (was.steps + walked / (0.082 * ROOK_SIZE)) % 1;
    const quick = step > 0 ? Math.min(1, walked / step / 0.12) : 0;
    was.move += (quick - was.move) * Math.min(1, step * 9);
    return was;
  }

  function drawKestrel(at: { x: number; z: number; seed: number }): void {
    if (!ctx) return;
    const k = kestrelPath(at.seed, time.air);
    const [x, z] = [at.x + k.x, at.z + k.z];
    const y = groundY(ctx.mirror, x, z) + k.y;
    birdsShown.kestrel++;
    birdsSpots.kestrel = [x, z, y];
    const near = isNear(x, y, z);
    if (k.doing === 'hang') {
      // Its head as still as if it were nailed there, everything else working.
      place(x, y, z, hash(at.seed, 23) * 6.283, -0.42, 0.05 * Math.sin(local * 3.1), 1.2);
      const ph = (local * 0.31) % 1;
      onWing('kestrel', near, local * 4.93, 1 - ease(0.8, 0.84, ph) * (1 - ease(0.95, 1, ph)));
      return;
    }
    place(
      x,
      y + (k.doing === 'ground' ? 0.03 : 0),
      z,
      k.heading,
      k.dive,
      k.doing === 'slide' ? 0.2 * Math.sin(time.air * 0.9) : 0,
      1.2,
    );
    if (k.doing === 'slide') onWing('kestrel', near, local * 2.7, 0.75 * Math.max(0, Math.sin(local * 2.4)));
    else onWing('kestrel', near, 0, 0, k.doing === 'stoop' ? 0.8 : 1);
  }

  /** The owl on its gable, or out along the roofs and the meadow's edge and back. */
  function drawOwl(at: Spot, out: number): void {
    if (!ctx) return;
    birdsShown.owl++;
    if (out < 0) {
      const look = owlLook(seed, time.air);
      const near = isNear(at.x, at.y, at.z);
      place(at.x, at.y - 0.004, at.z, hash(3, 29) * 6.283, 0.03 * Math.sin(local * 0.9), 0, 1.3);
      pose.yaw = look.yaw;
      onFeet('owl', near, look.tilt);
      birdsSpots.owl = [at.x, at.z, at.y];
      return;
    }
    // A low, slow round: quick to leave, slow to come home.
    const way = (u: number): Spot => {
      const a = u * 6.283;
      const r = 6.5 * Math.sin(u * Math.PI);
      const [x, z] = [
        at.x + Math.sin(a + hash(5, 31) * 6.283) * r,
        at.z + Math.cos(a * 1.0 + hash(5, 31) * 6.283) * r * 0.8,
      ];
      const low = groundY(ctx!.mirror, x, z) + 1.05 + 0.25 * Math.sin(u * 40);
      const k = Math.min(1, Math.sin(u * Math.PI) * 2.6);
      return { x, z, y: at.y + 0.1 + (Math.max(low, at.y - 0.4) - at.y) * k };
    };
    const [a, b] = [way(out), way(Math.min(1, out + 0.006))];
    const near = isNear(a.x, a.y, a.z);
    place(a.x, a.y, a.z, Math.atan2(b.x - a.x, b.z - a.z), 0, 0.22 * Math.sin(time.air * 0.8), 1.3);
    onWing('owl', near, local * 1.02, 0.3 + 0.7 * ease(-0.2, 0.5, Math.sin(local * 0.9)));
    birdsSpots.owl = [a.x, a.z, a.y];
  }

  /** The robin's spade: in the grass beside the nearest home the seed gives one to these two days. */
  function findSpade(now: ShownTime, fx: number, fz: number): (Spot & { seed: number }) | null {
    if (!ctx) return null;
    const mm = ctx.mirror;
    const homes = new Set<number>();
    for (const h of mm.households.values()) homes.add(h.homeId);
    let near = 24;
    let best: (Spot & { seed: number }) | null = null;
    for (const b of mm.buildings.values()) {
      const far = Math.hypot(b.x - fx, b.z - fz);
      if (far >= near || !homes.has(b.id) || b.stage !== 'built') continue;
      if (hash2(b.id, now.season * 7 + Math.floor(now.day / 2), 1031) >= 0.4) continue;
      // The free tile against its walls that the hash likes best.
      let [bx, bz, most] = [0, 0, -1];
      for (let z = b.z - 1; z <= b.z + 6; z++)
        for (let x = b.x - 1; x <= b.x + 6; x++) {
          if (mm.occupant(x, z) || mm.road(x, z) || mm.water(x, z) || mm.tree(x, z)) continue;
          const by = [
            mm.occupant(x + 1, z),
            mm.occupant(x - 1, z),
            mm.occupant(x, z + 1),
            mm.occupant(x, z - 1),
          ];
          if (!by.includes(b.id)) continue;
          const h = hash2(x, z, 1033 + b.id);
          if (h > most) [bx, bz, most] = [x, z, h];
        }
      if (most < 0) continue;
      near = far;
      const [x, z] = [bx + 0.3 + 0.4 * hash2(b.id, 3, 1033), bz + 0.3 + 0.4 * hash2(b.id, 5, 1033)];
      best = { x, y: groundY(mm, x, z), z, seed: b.id };
    }
    return best;
  }

  function drawRobin(at: Spot & { seed: number }): void {
    if (!ctx) return;
    if (!spade) spade = new FramePool(ctx.scene, spadeArt(), ctx.figures ?? ctx.material, 1);
    spade.begin();
    place(at.x, at.y, at.z, hash(at.seed, 37) * 6.283, 0.1, 0.06, 1);
    spade.push(base);
    const r = robinPath(at.seed, time.air, SPADE_TOP);
    const [x, z] = [at.x + r.x, at.z + r.z];
    const y = r.doing === 'ground' ? groundY(ctx.mirror, x, z) + r.y : at.y + r.y;
    const near = isNear(x, y, z);
    if (r.doing === 'wing') {
      place(x, y + 0.03, z, r.heading, 0, 0, 1.25);
      onWing('robin', near, local * 8.3);
    } else {
      // (A hop is its legs' doing: the bird goes up from where it stands.)
      const hop = r.doing === 'ground' ? r.y : 0;
      place(x, y - hop, z, r.heading, 0, 0, 1.25);
      pose.hop = hop / (1.25 * flierArt('robin').perch!.length);
      if (r.doing === 'ground') pose.down = Math.min(1, r.bow / 0.95);
      else pose.tip = r.bow;
      pose.yaw = glance(at.seed, 1 - pose.down) * 0.8;
      onFeet('robin', near);
    }
    birdsShown.robin++;
    birdsSpots.robin = [x, z, y];
  }

  /** A point on the sky at a bearing and height (radians), in front of the horizon's haze curtain. */
  function skyPoint(bearing: number, elevation: number, out: Vector3): Vector3 {
    const cam = ctx!.env!.camera.position;
    const dx = Math.sin(bearing);
    const dz = Math.cos(bearing);
    // How far the curtain stands along the bearing (a square, CURTAIN_OUT beyond the map).
    const tx =
      dx > 0 ? (MAP_SIZE + CURTAIN_OUT - cam.x) / dx : dx < 0 ? (-CURTAIN_OUT - cam.x) / dx : Infinity;
    const tz =
      dz > 0 ? (MAP_SIZE + CURTAIN_OUT - cam.z) / dz : dz < 0 ? (-CURTAIN_OUT - cam.z) / dz : Infinity;
    // Well in front of it: the kept still frame's depth is too coarse out there to tell them apart.
    const d = Math.min(tx, tz) * 0.6;
    return out.set(cam.x + dx * d, cam.y + Math.tan(elevation) * d, cam.z + dz * d);
  }

  /** The shooting star: a short bright streak across the low sky, for about a second. */
  function drawStar(now: ShownTime): boolean {
    if (!ctx?.env || !star || !starPos) return false;
    const env = ctx.env;
    let s: ShootingStar | null = null;
    let u = -1;
    if (starForce.bearing !== null) {
      s = { tick: 0, bearing: starForce.bearing, elevation: 0.112, across: 0.16, down: 0.02, life: 1 };
      u = 0.62;
    } else if (!now.pinned && env.overcast.value < 0.6) {
      s = shootingStarAt(dayNumber(now.year, now.season, now.day), now.hour, seed);
      if (s) {
        const speed = Math.max(1, ctx.mirror.clock.value.speed || 1);
        const hourStart = Math.floor(now.hour);
        u =
          ((now.hour - hourStart) * (TICKS_PER_HOUR / TICKS_PER_SECOND) - s.tick / TICKS_PER_SECOND) /
          (s.life * speed);
      }
    }
    if (!s || u < 0 || u > 1) {
      star.visible = false;
      return false;
    }
    // The head runs the whole way; the tail follows a third behind and catches up as it dies.
    const hu = u;
    const tu = Math.max(0, u - 0.5 * (1 - u * u));
    skyPoint(s.bearing + s.across * hu, s.elevation - s.down * hu, head);
    skyPoint(s.bearing + s.across * tu, s.elevation - s.down * tu, tail);
    const cam = env.camera.position;
    side
      .subVectors(head, tail)
      .cross(p.subVectors(head, cam))
      .normalize()
      .multiplyScalar(head.distanceTo(cam) * 0.0016);
    const a = starPos.array as Float32Array;
    tail.toArray(a, 0);
    tail.toArray(a, 3);
    p.addVectors(head, side).toArray(a, 6);
    p.subVectors(head, side).toArray(a, 9);
    starPos.needsUpdate = true;
    star.material.uniforms.uFade!.value = Math.min(1, u * 8) * (1 - u * u) * env.night.value;
    star.visible = true;
    return true;
  }

  /** The hour the birds keep, or a pinned hour. (What they are up in the air for does not outlast the day.) */
  function hours(): ShownTime {
    const tick = ctx!.mirror.tick.value;
    const t = shownTime(tick, ctx!.env!.shown);
    if (!t.pinned) t.hour = Math.min(t.hour + (time.tick - tick) / TICKS_PER_HOUR, LAST_HOUR);
    return t;
  }

  function draw(dt: number): boolean {
    if (!ctx?.env) return false;
    const env = ctx.env;
    step = birdsSkip.hold ? 0 : dt;
    local += step + birdsSkip.seconds;
    time.step({
      dt,
      wall: (performance.timeOrigin + performance.now()) / 1000,
      tick: ctx.mirror.tick.value,
      aloft,
      hold: birdsSkip.hold,
      skip: birdsSkip.seconds,
    });
    birdsSkip.seconds = 0;
    aloft = false;
    if (chimneyDirty) {
      chimney = storkChimney(chimneysOf(ctx.mirror), seed);
      chimneyDirty = false;
      nestChicks = -2;
    }
    const now = hours();
    state = storkAt(now.season, now.day, now.hour, seed);
    setNest(state.chicks);
    for (const k of Object.keys(birdsShown) as (keyof typeof birdsShown)[]) birdsShown[k] = 0;
    birdsSpots.rooks = birdsSpots.kestrel = birdsSpots.owl = birdsSpots.robin = null;
    birdsSpots.stork = chimney ? [chimney.x, chimney.z, chimney.y] : null;
    birdsSpots.swallows.length = 0;
    birdsSpots.geese = null;
    for (const pl of storks.values()) for (const pool of storkParts(pl)) pool.begin();
    for (const pl of fliers.values()) for (const pool of parts(pl)) pool.begin();
    spade?.begin();
    clatterOn = false;
    const fx = env.focus.x;
    const fz = env.focus.z;
    if (chimney && state.here && Math.hypot(chimney.x - fx, chimney.z - fz) < STORK_REACH) {
      const cam = env.camera.position;
      const near = figureNear > 0 && cam.distanceTo(p.set(chimney.x, chimney.y, chimney.z)) < figureNear;
      const pl = storkPools(near);
      if (pl) {
        drawOnNest(pl, chimney, 0, state, state.brooding);
        if (state.away && env.critters !== 'none') drawSoaring(pl, chimney, state);
        else if (!state.away) drawOnNest(pl, chimney, 1, state, false);
      }
      // (Out on its circle it can stay as long as it likes; leaving and coming home are by the hour.)
      if (state.away && (state.u < SOAR_OUT || state.u > SOAR_HOME)) aloft = true;
      clatterOn = state.clatter && boutAt(local) > 0;
      birdsSpots.clatter = state.clatter && boutAt(local) >= 1;
    }
    // Swallows near the focus, replanned as the view moves a plot on or the hour turns.
    const cap = SWALLOW_CAP[env.critters];
    const mm = ctx.mirror;
    const next = mm.weather.value?.forecast?.[0]?.[1];
    const low = swallowsLow(
      now.season,
      now.day,
      now.hour,
      next === 'rain' || next === 'storm',
      env.wet.value,
    );
    const out = cap > 0 && (low || swallowsAbout(now.season, now.day, now.hour, env.wet.value));
    // Those that only fly about for the look of it stay away on Low and with reduced motion.
    const lively = env.motion ? env.critters : 'none';
    const hawk = lively !== 'none' && kestrelAbout(now.hour, env.wet.value) && now.season !== 3;
    const today = dayNumber(now.year, now.season, now.day);
    const key =
      out || hawk
        ? `${Math.floor(fx / 5)}|${Math.floor(fz / 5)}|${today}|${now.hour < 13}|${out}|${low}|${hawk}`
        : '';
    if (key !== flockKey) {
      flockKey = key;
      const open = {
        open: (x: number, z: number): boolean =>
          x >= 0 &&
          z >= 0 &&
          x < MAP_SIZE &&
          z < MAP_SIZE &&
          !mm.occupant(x, z) &&
          !mm.tree(x, z) &&
          !mm.road(x, z),
        water: (x: number, z: number): boolean =>
          x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE && mm.water(x, z) > 0,
      };
      flocks = out ? planSwallows(open, fx, fz, today, seed, cap, low) : [];
      kestrel = hawk ? planKestrel(open, fx, fz, today * 2 + (now.hour < 13 ? 0 : 1), seed) : null;
    }
    if (kestrel) drawKestrel(kestrel);
    if (landDirty) {
      landDirty = false;
      rookery = undefined;
      gableKey = '';
    }
    if (ROOKS[lively]) {
      if (rookery === undefined) rookery = findRookery();
      drawRooks(now, ROOKS[lively]);
    }
    // The owl keeps one gable a night (the night belongs to the evening it began on).
    const owl = owlAt(now.hour, today, seed);
    if (lively !== 'none' && owl.here) {
      const night = today - (now.hour < 12 ? 1 : 0);
      if (gableKey !== `${night}`) {
        gableKey = `${night}`;
        const homes = chimneysOf(mm).sort((a, b) => a.id - b.id);
        const pick = homes[Math.floor(hash2(night, seed, 1021) * homes.length)];
        gable = pick ? gableOf(mm, pick.id) : null;
      }
      if (gable && Math.hypot(gable.x - fx, gable.z - fz) < STORK_REACH) {
        drawOwl(gable, owl.out);
        if (owl.out >= 0) aloft = true;
      }
    }
    if (lively !== 'none' && robinAbout(now.season, now.day, now.hour)) {
      const rk = `${Math.floor(fx / 6)}|${Math.floor(fz / 6)}|${today}`;
      if (rk !== robinKey) {
        robinKey = rk;
        robinSpot = findSpade(now, fx, fz);
      }
      if (robinSpot) drawRobin(robinSpot);
    }
    if (flocks.length) {
      for (const f of flocks) drawSwallows(f);
    }
    skein = env.critters === 'none' ? null : geeseAt(now.season, now.day, now.hour, now.year, seed);
    if (skein) {
      drawGeese(skein);
      aloft = true;
    }
    for (const pl of storks.values()) for (const pool of storkParts(pl)) pool.finish();
    for (const pl of fliers.values()) for (const pool of parts(pl)) pool.finish();
    spade?.finish();
    starOn = drawStar(now);
    if (starOn) aloft = true;
    const drawn = starOn || Object.values(birdsShown).some((n) => n > 0);
    const changed = drawn || lastDrawn;
    lastDrawn = drawn;
    return changed;
  }

  /** The birds' calls, for the mix (render/soundSpots.ts). */
  function spots(): SoundSpot[] {
    const out: SoundSpot[] = [];
    if (chimney && clatterOn)
      out.push({
        key: 'birds:stork',
        sound: 'stork-clatter',
        x: chimney.x,
        z: chimney.z,
        play: 'once',
        every: [7, 7],
        gain: 0.8,
        range: 22,
        priority: 1,
      });
    for (const f of flocks)
      out.push({
        key: `birds:swallows:${f.seed}`,
        sound: 'swallows',
        x: f.x,
        z: f.z,
        play: 'loop',
        gain: 0.55,
        range: 16,
      });
    if (skein)
      out.push({
        key: 'birds:geese',
        sound: 'geese',
        x: skein.x,
        z: skein.z,
        play: 'loop',
        gain: 0.7,
        range: 60,
        priority: 1,
      });
    return out;
  }

  return {
    id: 'birds',
    motion: 'moving',
    setNear(distance) {
      figureNear = distance;
      ctx?.invalidate();
    },
    glowing() {
      return starOn;
    },
    init(c) {
      ctx = c;
      seed = horizonSeed(c.mirror.meta);
      const g = new BufferGeometry();
      starPos = new BufferAttribute(new Float32Array(12), 3);
      g.setAttribute('position', starPos);
      g.setAttribute('along', new BufferAttribute(new Float32Array([0, 0, 1, 1]), 1));
      g.setIndex([0, 2, 3, 0, 3, 1]);
      star = new Mesh(
        g,
        new ShaderMaterial({
          uniforms: { uFade: { value: 0 } },
          vertexShader: /* glsl */ `
            attribute float along;
            varying float vAlong;
            void main() {
              vAlong = along;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: /* glsl */ `
            uniform float uFade;
            varying float vAlong;
            void main() {
              gl_FragColor = vec4(vec3(0.92, 0.96, 1.0) * vAlong * vAlong * uFade * 1.6, 1.0);
            }
          `,
          blending: AdditiveBlending,
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
          fog: false,
        }),
      );
      star.frustumCulled = false;
      star.visible = false;
      star.renderOrder = 4;
      c.scene.add(star);
      chimneyDirty = true;
      unregister = registerSoundSpots('birds', spots);
    },
    update(change) {
      if (change.full || change.buildings || change.households) chimneyDirty = true;
      if (change.full || change.buildings) landDirty = true;
    },
    frame(dt) {
      return draw(dt);
    },
    coming() {
      if (figureNear <= 0) return [];
      // Those that are about, or were on the last frame.
      const kinds = (['goose', 'kestrel', 'owl', 'robin', 'rook', 'swallow'] as const).filter(
        (k) => birdsShown[k] > 0,
      );
      const out: Coming[] = kinds.map((k) => ({
        making: flierMaking(k, 'near'),
        ready: () => void flierPools(k, true),
      }));
      if (birdsShown.stork) out.push({ making: storkMaking('near'), ready: () => void storkPools(true) });
      return out;
    },
    dispose() {
      unregister?.();
      for (const pl of storks.values()) for (const pool of storkParts(pl)) pool.dispose();
      for (const pl of fliers.values()) for (const pool of parts(pl)) pool.dispose();
      spade?.dispose();
      if (star) {
        ctx?.scene.remove(star);
        star.geometry.dispose();
        star.material.dispose();
      }
      if (nest) ctx?.scene.remove(nest);
      for (const g of nestGeo.values()) g.dispose();
      storks.clear();
      fliers.clear();
    },
  };
}
