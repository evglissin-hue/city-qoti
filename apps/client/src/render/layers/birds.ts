import {
  artKitId,
  flierArt,
  kitById,
  moduleAnchors,
  NEST_HEIGHT,
  storkArt,
  storkNest,
  type FlierArt,
  type FlierKind,
  type StorkArt,
} from '@qoti/art';
import { MAP_SIZE, TICKS_PER_HOUR, TICKS_PER_SECOND } from '@qoti/sim';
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
import {
  dayNumber,
  geeseAt,
  planSwallows,
  shootingStarAt,
  skeinSlot,
  storkAt,
  storkChimney,
  storkSoar,
  swallowAt,
  swallowsAbout,
  type Chimney,
  type ShootingStar,
  type Skein,
  type StorkState,
  type SwallowFlock,
} from '../birdsPlan';
import { drawDef } from '../defs';
import { horizonSeed } from './horizon';
import { buildingKitOptions, buildingMatrix, standLevel } from '../kitGeometry';
import { FramePool } from '../pool';
import { shownTime, type ShownTime } from '../shownTime';
import { registerSoundSpots, type SoundSpot } from '../soundSpots';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/**
 * P7E the birds of the season, for looks and sound only. A stork pair nests on one chimney from
 * spring into summer (the same chimney every year while the house stands; the nest stays through
 * the winter), clattering their bills at dawn, one of them off soaring in wide circles by day.
 * Swallows skim meadows and water on summer evenings and after rain. In autumn a skein of geese
 * crosses high over the valley in a V, morning or dusk. Everything comes from the shared Mirror
 * through seeded hashes (render/birdsPlan.ts), on the Mirror's own clock, so both seats see the
 * same birds in the same places; only wingbeats run on the local clock. The nest and its pair show
 * on every preset; swallows and geese follow `QualityPreset.critters` (none on Low). A moving layer
 * of a few instanced draws, asking for frames only while a bird is in view.
 */

/** Swallow flocks near the focus, by the critters' preset. */
export const SWALLOW_CAP: Record<'none' | 'some' | 'all', number> = { none: 0, some: 1, all: 2 };
/** Past this many tiles from the focus the stork pair is not drawn. */
const STORK_REACH = 90;

/** Debug and tests: what the layer drew on its last frame, and where. */
export const birdsShown = { stork: 0, swallow: 0, goose: 0 };
export const birdsSpots: {
  stork: [number, number, number] | null;
  swallows: [number, number][];
  geese: [number, number, number] | null;
  clatter: boolean;
} = {
  stork: null,
  swallows: [],
  geese: null,
  clatter: false,
};
/** Debug: moves the birds' clock on by seconds (the software renderer crawls). */
export const birdsSkip = { seconds: 0, hold: false };
/** Debug: shows the night's star held part way across the sky, toward a bearing (radians), for shots. */
export const starForce: { bearing: number | null } = { bearing: null };
/** The far edge of the land the horizon paints (its haze curtain), in tiles beyond the map. */
const CURTAIN_OUT = 230;

interface FlierPools {
  art: FlierArt;
  body: FramePool;
  wing: FramePool;
}

interface StorkPools {
  art: StorkArt;
  body: FramePool;
  legs: FramePool;
  head: FramePool;
  wing: FramePool;
}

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

export function birdsLayer(): RenderLayer & { setNear(distance: number): void } {
  let ctx: LayerContext | null = null;
  let seed = 0;
  let chimney: Chimney | null = null;
  let chimneyDirty = true;
  let nest: Mesh | null = null;
  let nestChicks = -1;
  const nestGeo = new Map<number, BufferGeometry>();
  const storks = new Map<string, StorkPools>();
  const fliers = new Map<FlierKind, FlierPools>();
  let figureNear = 0;
  /** Seconds on the Mirror's clock, eased so motion is smooth between turns. */
  let clock = -1;
  let local = 0;
  let lastDrawn = false;
  let flocks: SwallowFlock[] = [];
  let flockKey = '';
  let state: StorkState | null = null;
  let skein: Skein | null = null;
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
  const one = new Vector3(1, 1, 1);

  function storkPools(near: boolean): StorkPools {
    const key = near ? 'near' : 'far';
    let pl = storks.get(key);
    if (!pl) {
      const art = storkArt(near ? 'near' : 'far');
      const make = (g: BufferGeometry) => new FramePool(ctx!.scene, g, ctx!.figures ?? ctx!.material, 4);
      pl = { art, body: make(art.body), legs: make(art.legs), head: make(art.head), wing: make(art.wing) };
      storks.set(key, pl);
    }
    return pl;
  }

  function flierPools(kind: FlierKind): FlierPools {
    let pl = fliers.get(kind);
    if (!pl) {
      const art = flierArt(kind);
      pl = {
        art,
        body: new FramePool(ctx!.scene, art.body, ctx!.figures ?? ctx!.material, 16),
        wing: new FramePool(ctx!.scene, art.wing, ctx!.figures ?? ctx!.material, 32),
      };
      fliers.set(kind, pl);
    }
    return pl;
  }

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

  /** A part turned about its pivot in the body's frame. */
  function pushPart(pool: FramePool, pivot: readonly number[], pitch: number, yaw = 0, roll = 0): void {
    const [nx, ny, nz] = pivot as [number, number, number];
    e.set(pitch, yaw, roll);
    q.setFromEuler(e);
    p.set(nx, ny, nz);
    part.compose(p, q, one);
    m.multiplyMatrices(base, part).multiply(part.makeTranslation(-nx, -ny, -nz));
    pool.push(m);
  }

  /** Both wings, hinged at the shoulders: the right as built, the left mirrored. `beat` lifts them. */
  function pushWings(pool: FramePool, sh: readonly number[], beat: number): void {
    const [sx, sy, sz] = sh as [number, number, number];
    for (const side of [1, -1]) {
      e.set(0, 0, side * beat);
      q.setFromEuler(e);
      p.set(side * sx, sy, sz);
      sc.set(side, 1, 1);
      part.compose(p, q, sc);
      pool.push(m.multiplyMatrices(base, part));
    }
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
    place(c.x + ox, y, c.z + oz, heading, 0, 0, 0.92);
    pl.body.push(base);
    if (!sitting) pushPart(pl.legs, pl.art.hip, 0);
    // The head: looking about; a preen now and then; at dawn the clatter, thrown back over the back.
    let pitch = Math.sin(t * 0.31) * 0.06;
    let yaw = Math.sin(t * 0.21 + which * 2) * 0.7;
    const cyc = 13 + which * 4;
    const ph = (t % cyc) / cyc;
    if (st.clatter) {
      const bout = boutAt(local);
      if (bout > 0) {
        pitch = -1.85 * bout + Math.sin(local * 38 + which) * 0.07 * bout;
        yaw *= 1 - bout;
      }
    } else if (ph > 0.8 && ph < 0.95) {
      const k = Math.sin(((ph - 0.8) / 0.15) * Math.PI);
      pitch = 1.1 * k;
      yaw = 0.9 * k;
    }
    pushPart(pl.head, pl.art.neck, pitch, yaw);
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
    const turn = clock * 0.16;
    const a = storkSoar(st, seed, turn);
    const b = storkSoar(st, seed, turn + 0.03);
    const top = c.y + NEST_HEIGHT + 0.25;
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    // Climbing or coming in, the wings work; on the circle they are held out with a slow beat.
    const working = 1 - a.out;
    const beat = Math.sin(local * (3.2 + 3 * working)) * (0.12 + 0.5 * working) + 0.1;
    place(
      c.x + a.x,
      top + a.y,
      c.z + a.z,
      heading,
      0.12 - 0.5 * working * (st.u < 0.5 ? 1 : -0.4),
      -0.3 * a.out,
      0.92,
    );
    pl.body.push(base);
    pushPart(pl.legs, pl.art.hip, 1.42 * Math.min(1, a.out * 3));
    pushPart(pl.head, pl.art.neck, 1.15 * Math.min(1, a.out * 3));
    pushWings(pl.wing, pl.art.shoulder, beat);
    birdsShown.stork++;
  }

  function hash(i: number, salt: number): number {
    const x = Math.sin((i + 1) * 12.9898 + seed * 0.37 + salt * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function drawSwallows(f: SwallowFlock, pl: FlierPools): void {
    if (!ctx) return;
    for (let i = 0; i < f.n; i++) {
      const a = swallowAt(i, f.seed, clock);
      const b = swallowAt(i, f.seed, clock + 0.06);
      const x = f.x + a.x;
      const z = f.z + a.z;
      const y = groundY(ctx.mirror, x, z) + a.y;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const heading = Math.atan2(dx, dz);
      const c = swallowAt(i, f.seed, clock + 0.12);
      const turn = Math.atan2(c.x - b.x, c.z - b.z) - heading;
      const bank = Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(turn), Math.cos(turn)) * 9));
      const climb = Math.atan2(b.y - a.y, Math.hypot(dx, dz) || 1e-3);
      place(x, y, z, heading, -climb, -bank, 0.75);
      pl.body.push(base);
      // A flurry of quick beats, then a glide with the wings swept.
      const ph = (local * 0.8 + i * 0.37) % 1;
      const beat = ph < 0.6 ? Math.sin(local * 34 + i) * 0.75 : 0.12;
      pushWings(pl.wing, pl.art.shoulder, beat);
    }
    birdsShown.swallow += f.n;
    birdsSpots.swallows.push([f.x, f.z]);
  }

  function drawGeese(s: Skein, pl: FlierPools): void {
    if (!ctx) return;
    const heading = Math.atan2(s.dx, s.dz);
    for (let i = 0; i < s.n; i++) {
      const slot = skeinSlot(i, s.seed);
      // The V breathes a little, each bird holding its place loosely.
      const drift = Math.sin(local * 0.5 + i * 1.9) * 0.08;
      const x = s.x - s.dx * (slot.back + drift) - s.dz * slot.side;
      const z = s.z - s.dz * (slot.back + drift) + s.dx * slot.side;
      const y = s.y + Math.sin(local * 0.7 + i * 1.3) * 0.07 - slot.back * 0.03;
      place(x, y, z, heading, 0, 0, 1.15);
      pl.body.push(base);
      pushWings(pl.wing, pl.art.shoulder, Math.sin(local * 7.5 + i * 2.1) * 0.55 + 0.1);
    }
    birdsShown.goose += s.n;
    birdsSpots.geese = [s.x, s.z, s.y];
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

  /** The hour the birds keep: the Mirror's own clock (eased between turns), or a pinned hour. */
  function hours(): ShownTime {
    const tick = ctx!.mirror.tick.value;
    const t = shownTime(tick, ctx!.env!.shown);
    if (!t.pinned) t.hour += (clock - tick / TICKS_PER_SECOND) / (TICKS_PER_HOUR / TICKS_PER_SECOND);
    return t;
  }

  function draw(dt: number): boolean {
    if (!ctx?.env) return false;
    const env = ctx.env;
    local += (birdsSkip.hold ? 0 : dt) + birdsSkip.seconds;
    // The Mirror's clock in seconds, eased: it steps a turn at a time.
    const target = ctx.mirror.tick.value / TICKS_PER_SECOND + birdsSkip.seconds;
    birdsSkip.seconds = 0;
    if (clock < 0 || Math.abs(target - clock) > 1.5) clock = target;
    else clock += dt * (ctx.mirror.clock.value.speed || 0) + (target - clock) * Math.min(1, dt * 2);
    if (chimneyDirty) {
      chimney = storkChimney(chimneysOf(ctx.mirror), seed);
      chimneyDirty = false;
      nestChicks = -2;
    }
    const now = hours();
    state = storkAt(now.season, now.day, now.hour, seed);
    setNest(state.chicks);
    birdsShown.stork = birdsShown.swallow = birdsShown.goose = 0;
    birdsSpots.stork = chimney ? [chimney.x, chimney.z, chimney.y] : null;
    birdsSpots.swallows.length = 0;
    birdsSpots.geese = null;
    for (const pl of storks.values()) for (const pool of [pl.body, pl.legs, pl.head, pl.wing]) pool.begin();
    for (const pl of fliers.values()) {
      pl.body.begin();
      pl.wing.begin();
    }
    clatterOn = false;
    const fx = env.focus.x;
    const fz = env.focus.z;
    if (chimney && state.here && Math.hypot(chimney.x - fx, chimney.z - fz) < STORK_REACH) {
      const cam = env.camera.position;
      const near = figureNear > 0 && cam.distanceTo(p.set(chimney.x, chimney.y, chimney.z)) < figureNear;
      const pl = storkPools(near);
      drawOnNest(pl, chimney, 0, state, state.brooding);
      if (state.away && env.critters !== 'none') drawSoaring(pl, chimney, state);
      else if (!state.away) drawOnNest(pl, chimney, 1, state, false);
      clatterOn = state.clatter && boutAt(local) > 0;
      birdsSpots.clatter = state.clatter && boutAt(local) >= 1;
    }
    // Swallows near the focus, replanned as the view moves a plot on or the hour turns.
    const cap = SWALLOW_CAP[env.critters];
    const out = cap > 0 && swallowsAbout(now.season, now.day, now.hour, env.wet.value);
    const key = out ? `${Math.floor(fx / 5)}|${Math.floor(fz / 5)}|${now.season}|${now.day}` : '';
    if (key !== flockKey) {
      flockKey = key;
      const mm = ctx.mirror;
      flocks = out
        ? planSwallows(
            {
              open: (x, z) =>
                x >= 0 &&
                z >= 0 &&
                x < MAP_SIZE &&
                z < MAP_SIZE &&
                !mm.occupant(x, z) &&
                !mm.tree(x, z) &&
                !mm.road(x, z),
            },
            fx,
            fz,
            dayNumber(now.year, now.season, now.day),
            seed,
            cap,
          )
        : [];
    }
    if (flocks.length) {
      const pl = flierPools('swallow');
      for (const f of flocks) drawSwallows(f, pl);
    }
    skein = env.critters === 'none' ? null : geeseAt(now.season, now.day, now.hour, now.year, seed);
    if (skein) drawGeese(skein, flierPools('goose'));
    for (const pl of storks.values()) for (const pool of [pl.body, pl.legs, pl.head, pl.wing]) pool.finish();
    for (const pl of fliers.values()) {
      pl.body.finish();
      pl.wing.finish();
    }
    starOn = drawStar(now);
    const drawn = starOn || birdsShown.stork + birdsShown.swallow + birdsShown.goose > 0;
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
    },
    frame(dt) {
      return draw(dt);
    },
    dispose() {
      unregister?.();
      for (const pl of storks.values())
        for (const pool of [pl.body, pl.legs, pl.head, pl.wing]) pool.dispose();
      for (const pl of fliers.values()) {
        pl.body.dispose();
        pl.wing.dispose();
      }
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
