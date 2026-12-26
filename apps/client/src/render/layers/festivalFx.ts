import { BONFIRE_FLAME, bonfireFlame, DANCE, HELD, MOTION, seeded } from '@qoti/art';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { audio } from '../../audio/api';
import { BURSTS, SKY_BURSTS } from '../bursts';
import { dayOfTick, eraShowDue } from '../eraMoment';
import {
  festivalFire,
  festivalMaypole,
  ribbonTurn,
  setFestivalFinale,
  type Maypole,
  type RibbonHold,
} from '../festivalDance';
import { lineClear, openTile } from '../festivalGround';
import { idleEnd, layRibbon, ribbonGeometry, type Pole, type Ribbon } from '../festivalRibbons';
import { activeSite, festivalSite, sitePosts } from '../festivalSite';
import { newBodyPose, poseBody } from '../gait';
import { groundY } from '../surface';
import { decorMatrix } from '../kitGeometry';
import type { LayerContext, RenderLayer } from './types';

/** A fire's tongues: the tall one in the middle, the rest round it, each its size and how far out it stands. */
const TONGUES = [
  [1, 0],
  [0.74, 0.055],
  [0.64, 0.075],
  [0.56, 0.085],
  [0.48, 0.095],
] as const;
const FLAMES_PER_FIRE = TONGUES.length;
const EMBERS_PER_FIRE = 14;
const MAX_FIRES = 24;
/** A show is this many rockets, one every SHOW_GAP seconds. */
const ROCKETS = 16;
const SHOW_GAP = 2.4;
const SPARKS = 48;
const RISE = 2.6;
const BURST = 3.2;
/** Soft, warm firework colors: gold, rose, sky, mint, lilac. Never white-hot. */
const SPARK_COLORS = [0xffd27a, 0xf4a0b0, 0x9cc8f0, 0xb8e0a8, 0xc8b0f0];

interface Rocket {
  at: Vector3;
  start: number;
  color: Color;
  height: number;
  /** The launch's whistle and the burst's report have been sounded. */
  launched?: boolean;
  burst?: boolean;
}

/** Bunting along the site's edge, flags that flutter. */
const FLAG_GAP = 0.38;
const FLAG_COLORS = [0xe9707a, 0xf3d35b, 0x8fb8d9, 0x9cc38a, 0xf4ecdd, 0xd99a5e];

/** Ribbons and bunting are stirred while the camera is this near (tiles). */
const SEEN = 60;
/** A ribbon's width, for an eye close by and for one at the play camera (tiles), and where the second is reached. */
const RIBBON = [0.017, 0.034] as const;
const RIBBON_FAR = 20;

/**
 * Festival effects that move on their own (a moving layer, never cached, no sun shadows): the
 * bonfire's flames licking and leaning and embers drifting up and fading, the maypole's ribbons in the
 * hands of whoever dances round it, and fireworks for a
 * rank-up or a sealed Charter (the `fireworks` together moment) and for a new era's first evening
 * (render/eraMoment.ts, in a solo valley too). Fireworks are gentle on purpose
 * (accessibility, 17-presentation.md): each burst blooms over a second and fades over three, in
 * soft colors, and nothing lights the sky or the town: no flashing. The river mirrors them (render/bursts.ts).
 */
export interface FestivalFxLayer extends RenderLayer {
  /**
   * Starts a fireworks show over a point (world x, z), or over the town's middle; `skip` (debug)
   * starts it that many seconds in, for screenshots.
   */
  fireworks(x?: number, z?: number, skip?: number): void;
}

export function festivalFxLayer(): FestivalFxLayer {
  let ctx: LayerContext | null = null;
  let fires: Vector3[] = [];
  let flames: InstancedMesh | null = null;
  let embers: InstancedMesh | null = null;
  let sparks: InstancedMesh | null = null;
  let rockets: Rocket[] = [];
  let time = 0;
  /** The bunting's flags: where each hangs, its phase, and the mesh. */
  let flags: InstancedMesh | null = null;
  let flagSpots: { x: number; y: number; z: number; ax: number; az: number; ph: number }[] = [];
  let flagKey = '';
  /** The day the 21:00 finale last started on, so it runs once. */
  let showDay = -1;
  /** The sim's day a show of any kind last went up on, so an evening has one show, not two. */
  let eveningShow = -1;
  /** The maypole's ribbons, how many, and how firmly each is in somebody's hand (0 hanging by the pole, 1 held). */
  let ribbons: Mesh | null = null;
  let grips: number[] = [];
  const flagGeo = (() => {
    const g = new BufferGeometry();
    g.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-0.07, 0, 0, 0.07, 0, 0, 0, -0.14, 0]), 3),
    );
    g.computeVertexNormals();
    return g;
  })();
  const flagMat = new MeshLambertMaterial({ side: DoubleSide });
  const ribbonMat = new MeshLambertMaterial({ side: DoubleSide, vertexColors: true });
  const flameGeo = bonfireFlame();
  const emberGeo = new IcosahedronGeometry(0.012, 0);
  const sparkGeo = new IcosahedronGeometry(0.075, 0);
  const flameMat = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const emberMat = new MeshBasicMaterial({ color: 0xffc070 });
  const sparkMat = new MeshBasicMaterial({ color: 0xffffff, toneMapped: true });
  const m = new Matrix4();
  const q = new Quaternion();
  const turn = new Quaternion();
  const sc = new Vector3();
  const p = new Vector3();
  const up = new Vector3(0, 1, 0);
  const tilt = new Vector3();
  const flameColors = [new Color(0xffffff), new Color(0xffe2c8), new Color(0xfff2d8)];

  /** The supplies view the fires were built with, and its cold pieces as a key. */
  let seenSupplies: unknown;
  let lastCold = '';
  function coldKey(): string {
    return (ctx?.mirror.supplies.value?.resting ?? [])
      .filter((r) => r.kind === 'cold')
      .map((r) => r.id)
      .join(',');
  }

  function clearFires(): void {
    for (const im of [flames, embers]) {
      if (!im) continue;
      ctx?.scene.remove(im);
      im.dispose();
    }
    flames = null;
    embers = null;
  }

  function rebuild(): void {
    if (!ctx) return;
    clearFires();
    const mirror = ctx.mirror;
    fires = [];
    seenSupplies = mirror.supplies.value;
    lastCold = coldKey();
    // A bonfire resting cold tonight (no firewood) burns no flames.
    const cold = new Set(
      (mirror.supplies.value?.resting ?? []).filter((r) => r.kind === 'cold').map((r) => r.id),
    );
    for (const d of mirror.decor.values()) {
      if (d.def !== 'bonfire' || cold.has(d.id) || fires.length >= MAX_FIRES) continue;
      decorMatrix(mirror, d.fx, d.fz, d.rot, m);
      fires.push(new Vector3(...BONFIRE_FLAME).applyMatrix4(m));
    }
    // In winter the festival's own bonfire burns on the stones the site was given (layers/festival.ts).
    const own = festivalFire();
    fireKey = hearth();
    if (own && fires.length < MAX_FIRES)
      fires.push(new Vector3(own.x, groundY(mirror, own.x, own.z) + 0.04, own.z));
    rebuildFlags(activeSite(mirror.festival.value, mirror.tick.value));
    if (fires.length) {
      flames = new InstancedMesh(flameGeo, flameMat, fires.length * FLAMES_PER_FIRE);
      embers = new InstancedMesh(emberGeo, emberMat, fires.length * EMBERS_PER_FIRE);
      for (let i = 0; i < flames.count; i++) flames.setColorAt(i, flameColors[i % 3]!);
      for (const im of [flames, embers]) {
        im.instanceMatrix.setUsage(DynamicDrawUsage);
        im.frustumCulled = false;
        im.castShadow = false;
        im.renderOrder = 3;
        ctx.scene.add(im);
      }
    }
    animate(0);
    ctx.invalidate();
  }

  /** Where the festival's own fire was last seen to burn, as a key ('' for nowhere). */
  let fireKey = '';
  function hearth(): string {
    const own = festivalFire();
    return own ? `${own.x},${own.z}` : '';
  }

  const pole: Pole = { x: 0, y: 0, z: 0, top: 0 };
  const end = { x: 0, y: 0, z: 0 };
  const hand = { x: 0, y: 0, z: 0 };
  const body = newBodyPose();
  /** Where the hand with the ribbon is, as the rig draws whoever it is on. */
  function handOf(h: RibbonHold): void {
    const { at, guest } = h;
    poseBody(MOTION.dance, DANCE.ribbon, at.phase, 0, 0, 0, false, false, body);
    const [px, py, pz] = HELD.ribbon.at;
    const [side, , fore] = HELD.ring.at;
    const across = (px * guest.reach * body.sxz) / side;
    const ahead = (pz * guest.fore * body.sxz) / fore;
    const [c, s] = [Math.cos(at.heading), Math.sin(at.heading)];
    hand.x = at.x + across * c + ahead * s;
    hand.z = at.z - across * s + ahead * c;
    hand.y = groundY(ctx!.mirror, at.x, at.z) + at.lift + body.y + py * guest.tall * body.sy;
  }

  function clearRibbons(): void {
    if (!ribbons) return;
    ctx?.scene.remove(ribbons);
    ribbons.geometry.dispose();
    ribbons = null;
    grips = [];
  }

  /** The ribbons from the maypole to the hands they are in; true while there are any near enough to be seen. */
  function plait(dt: number): boolean {
    const may: Maypole | null = ctx && festivalMaypole();
    if (!ctx || !may) {
      clearRibbons();
      return false;
    }
    const n = may.held.length;
    if (grips.length !== n) {
      clearRibbons();
      ribbons = new Mesh(ribbonGeometry(n), ribbonMat);
      ribbons.frustumCulled = false;
      ribbons.castShadow = false;
      ribbons.renderOrder = 3;
      ctx.scene.add(ribbons);
      grips = may.held.map((h) => (h ? 1 : 0));
    }
    pole.x = may.x;
    pole.y = groundY(ctx.mirror, may.x, may.z);
    pole.z = may.z;
    pole.top = may.top;
    const cam = ctx.camera.position;
    const far = Math.hypot(cam.x - pole.x, cam.y - pole.y, cam.z - pole.z);
    ribbons!.visible = far < SEEN;
    if (far >= SEEN) {
      // Nobody sees one taken up: whoever comes near finds them in hand.
      grips = may.held.map((h) => (h ? 1 : 0));
      return false;
    }
    const wide = RIBBON[0] + (RIBBON[1] - RIBBON[0]) * Math.min(1, far / RIBBON_FAR);
    const g = ribbons!.geometry;
    for (let k = 0; k < n; k++) {
      const h = may.held[k];
      const grip = (grips[k] = Math.min(1, Math.max(0, grips[k]! + (h ? dt * 1.6 : -dt * 1.6))));
      const { tied, round, passed } = ribbonTurn(k, n);
      idleEnd(pole, tied, end);
      const r: Ribbon = { tied, round: h ? round : 0, passed: h ? passed : 0, ...end, heading: tied };
      if (h) {
        // Taken up from where it hung.
        handOf(h);
        const u = grip * grip * (3 - 2 * grip);
        r.x += (hand.x - r.x) * u;
        r.y += (hand.y - r.y) * u;
        r.z += (hand.z - r.z) * u;
        r.heading = h.at.heading;
      }
      layRibbon(g, k, pole, r, time, wide);
    }
    g.getAttribute('position').needsUpdate = true;
    g.getAttribute('normal').needsUpdate = true;
    return true;
  }

  /** Where a show goes: over the live festival's site, else the town's middle. */
  function showPlace(): [number, number] {
    const site = ctx ? festivalSite(ctx.mirror.festival.value) : null;
    return site && ctx?.mirror.festival.value?.live ? [site.x, site.z] : townMiddle();
  }

  function clearFlags(): void {
    if (!flags) return;
    ctx?.scene.remove(flags);
    flags.dispose();
    flags = null;
  }

  /** Bunting hung on the festoon strings round the site, a flag every FLAG_GAP tiles. */
  function rebuildFlags(site: ReturnType<typeof festivalSite>): void {
    const key = site ? `${site.rect.join(',')}` : '';
    if (key === flagKey && (key === '' || flags)) return;
    flagKey = key;
    clearFlags();
    flagSpots = [];
    if (!ctx || !site) return;
    const pts = sitePosts(site);
    const mirror = ctx.mirror;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      const q = pts[(i + 1) % pts.length]!;
      // Bunting hangs only on the strings the festival layer put up (posts on open ground, no roof under).
      if (
        !openTile(mirror, p[0], p[1]) ||
        !openTile(mirror, q[0], q[1]) ||
        !lineClear(mirror, p[0], p[1], q[0], q[1])
      )
        continue;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const n = Math.max(2, Math.floor(len / FLAG_GAP));
      for (let k = 1; k < n; k++) {
        const t = k / n;
        const x = p[0] + (q[0] - p[0]) * t;
        const z = p[1] + (q[1] - p[1]) * t;
        // The string's sag, as the festoon's: 0.9 high at the posts, 0.16 lower in the middle.
        const y = groundY(ctx.mirror, x, z) + 0.9 - 4 * t * (1 - t) * 0.16 - 0.04;
        flagSpots.push({ x, y, z, ax: (q[0] - p[0]) / len, az: (q[1] - p[1]) / len, ph: (i * 7 + k) * 0.83 });
      }
    }
    if (!flagSpots.length) return;
    flags = new InstancedMesh(flagGeo, flagMat, flagSpots.length);
    flags.instanceMatrix.setUsage(DynamicDrawUsage);
    flags.frustumCulled = false;
    flags.castShadow = false;
    flags.renderOrder = 3;
    for (let i = 0; i < flagSpots.length; i++)
      flags.setColorAt(i, new Color(FLAG_COLORS[i % FLAG_COLORS.length]!));
    ctx.scene.add(flags);
    flutter(0, true);
  }

  const flagQ = new Quaternion();
  const flagQ2 = new Quaternion();
  const xAxis = new Vector3(1, 0, 0);
  /** Sways the flags in a light wind; `calm` hangs them still. */
  function flutter(t: number, calm = false): void {
    if (!flags) return;
    for (let i = 0; i < flagSpots.length; i++) {
      const f = flagSpots[i]!;
      flagQ.setFromAxisAngle(up, Math.atan2(-f.az, f.ax));
      const swing = calm ? 0 : Math.sin(t * 2.6 + f.ph) * 0.4 + Math.sin(t * 1.1 + f.ph * 0.5) * 0.15;
      flagQ2.setFromAxisAngle(xAxis, swing);
      flagQ.multiply(flagQ2);
      m.compose(p.set(f.x, f.y, f.z), flagQ, sc.setScalar(1));
      flags.setMatrixAt(i, m);
    }
    flags.instanceMatrix.needsUpdate = true;
  }

  function startShow(x: number, z: number, skip = 0): void {
    if (!ctx) return;
    eveningShow = dayOfTick(ctx.mirror.tick.value);
    const rnd = seeded(Math.floor(time * 1000) + 1);
    const y = 0;
    rockets = [];
    setFestivalFinale(true);
    for (let i = 0; i < ROCKETS; i++) {
      rockets.push({
        at: new Vector3(x + (rnd() - 0.5) * 6, y, z + (rnd() - 0.5) * 6),
        start: time + 0.5 + i * SHOW_GAP + rnd() * 0.8 - skip,
        // A little over white's brightness so the night's bloom gives each spark a soft halo.
        color: new Color(SPARK_COLORS[Math.floor(rnd() * SPARK_COLORS.length)]!).multiplyScalar(1.3),
        height: 3.6 + rnd() * 2.2,
      });
    }
    if (!sparks) {
      sparks = new InstancedMesh(sparkGeo, sparkMat, ROCKETS * (SPARKS + 1));
      sparks.instanceMatrix.setUsage(DynamicDrawUsage);
      sparks.frustumCulled = false;
      sparks.castShadow = false;
      sparks.renderOrder = 4;
      for (let i = 0; i < sparks.count; i++) sparks.setColorAt(i, new Color(1, 1, 1));
      ctx.scene.add(sparks);
    }
    let i = 0;
    for (const r of rockets) {
      sparks.setColorAt(i++, new Color(0xffe0a0));
      for (let k = 0; k < SPARKS; k++) sparks.setColorAt(i++, r.color);
    }
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
    ctx.invalidate();
  }

  function townMiddle(): [number, number] {
    const mirror = ctx!.mirror;
    const green = mirror.patterns.get('village-green')?.sites[0];
    if (green) return [green.x + 0.5, green.z + 0.5];
    const [x0, z0, x1, z1] = mirror.meta.startArea;
    return [(x0! + x1! + 1) / 2, (z0! + z1! + 1) / 2];
  }

  function animate(dt: number): void {
    time += dt;
    if (flames && embers) {
      let fi = 0;
      let ei = 0;
      for (let f = 0; f < fires.length; f++) {
        const base = fires[f]!;
        for (let k = 0; k < FLAMES_PER_FIRE; k++, fi++) {
          // Each tongue swells, turns and leans on its own slow beat.
          const [size, out] = TONGUES[k]!;
          const ph = time * (2.1 + k * 0.45) + f * 1.7 + k * 2.1;
          const h = 0.86 + 0.18 * Math.sin(ph) + 0.09 * Math.sin(ph * 2.3 + 1);
          const w = 1 + 0.07 * Math.sin(ph * 1.7);
          const a = k * 2.4 + f;
          const [ox, oz] = [Math.cos(a) * out, Math.sin(a) * out];
          tilt.set(Math.sin(ph * 0.7) * 0.16 + 0.05 + ox, 1, Math.cos(ph * 0.9) * 0.14 + oz).normalize();
          q.setFromUnitVectors(up, tilt).multiply(turn.setFromAxisAngle(up, a + ph * 0.3));
          p.set(base.x + ox, base.y, base.z + oz);
          m.compose(p, q, sc.set(w * size, h * size, w * size));
          flames.setMatrixAt(fi, m);
        }
        for (let k = 0; k < EMBERS_PER_FIRE; k++, ei++) {
          // Embers rise, wander and shrink away; no blinking.
          const own = (k * 0.618) % 1;
          const life = (time / (2.2 + 1.6 * own) + k / EMBERS_PER_FIRE + f * 0.31) % 1;
          const a = k * 2.4 + f;
          const wide = 0.1 + 0.34 * own;
          p.set(
            base.x + Math.sin(a + life * (2.5 + 3 * own)) * wide * life,
            base.y + 0.2 + life * (0.9 + 1.5 * own),
            base.z + Math.cos(a + life * (2 + 2.5 * own)) * wide * life,
          );
          m.compose(p, q.identity(), sc.setScalar(Math.max(0.001, (1 - life) * (0.55 + 0.55 * own))));
          embers.setMatrixAt(ei, m);
        }
      }
      flames.instanceMatrix.needsUpdate = true;
      embers.instanceMatrix.needsUpdate = true;
    }
    for (const b of SKY_BURSTS.at.value) b.w = 0;
    let hung = 0;
    if (sparks) {
      let i = 0;
      let live = false;
      for (let r = 0; r < rockets.length; r++) {
        const rk = rockets[r]!;
        const t = time - rk.start;
        // The show's sounds, from where each rocket goes up and bursts.
        if (t > 0 && !rk.launched) {
          rk.launched = true;
          audio().cueAt?.('firework-launch', rk.at.x, rk.at.z);
        }
        if (t > RISE && !rk.burst) {
          rk.burst = true;
          audio().cueAt?.('firework-thump', rk.at.x, rk.at.z);
          audio().cueAt?.('firework-crackle', rk.at.x, rk.at.z, 0.28);
        }
        // The rocket: a small spark climbing, slowing as it goes.
        if (t > 0 && t < RISE) {
          const k = t / RISE;
          p.set(rk.at.x, rk.at.y + rk.height * (1 - (1 - k) * (1 - k)), rk.at.z);
          m.compose(p, q.identity(), sc.setScalar(0.5));
          live = true;
        } else m.compose(p.set(0, -50, 0), q.identity(), sc.setScalar(0.001));
        sparks.setMatrixAt(i++, m);
        // The burst: a sphere of sparks blooming out, drooping and shrinking away.
        const b = t - RISE;
        if (b > 0 && b < BURST && hung < BURSTS) {
          const u = b / BURST;
          SKY_BURSTS.at.value[hung]!.set(
            rk.at.x,
            rk.at.y + rk.height - u * u * 0.9,
            rk.at.z,
            Math.min(1, u * 3) * (1 - u),
          );
          SKY_BURSTS.color.value[hung]!.copy(rk.color);
          hung++;
        }
        for (let k = 0; k < SPARKS; k++, i++) {
          if (b <= 0 || b >= BURST) {
            m.compose(p.set(0, -50, 0), q.identity(), sc.setScalar(0.001));
            sparks.setMatrixAt(i, m);
            continue;
          }
          live = true;
          const u = b / BURST;
          // Fibonacci sphere directions, so the burst is round without randomness.
          const yk = 1 - (2 * (k + 0.5)) / SPARKS;
          const rk2 = Math.sqrt(1 - yk * yk);
          const th = k * 2.39996;
          const reach = 1.9 * (1 - (1 - Math.min(1, u * 1.6)) ** 2);
          p.set(
            rk.at.x + Math.cos(th) * rk2 * reach,
            rk.at.y + rk.height + yk * reach - u * u * 0.9,
            rk.at.z + Math.sin(th) * rk2 * reach,
          );
          const size = Math.min(1, u * 4) * (1 - u) * 1.3;
          m.compose(p, q.identity(), sc.setScalar(Math.max(0.001, size)));
          sparks.setMatrixAt(i, m);
        }
      }
      sparks.instanceMatrix.needsUpdate = true;
      if (!live && rockets.length && time > rockets[rockets.length - 1]!.start + RISE + BURST) {
        rockets = [];
        setFestivalFinale(false);
        ctx?.scene.remove(sparks);
        sparks.dispose();
        sparks = null;
      }
    }
  }

  return {
    id: 'festival-fx',
    motion: 'moving',
    // The festival fire and fireworks glow past the night bloom's threshold.
    glowing() {
      return flames !== null || sparks !== null;
    },
    init(c) {
      ctx = c;
      rebuild();
      if (typeof location !== 'undefined' && /[?&]fireworks\b/.test(location.search)) {
        const [x, z] = showPlace();
        startShow(x, z);
      }
    },
    update(change) {
      if (change.full || change.decor || change.rects.has('height')) rebuild();
      if (change.together.includes('fireworks')) {
        const [x, z] = showPlace();
        startShow(x, z);
      }
    },
    frame(dt) {
      // A new supplies view may put a bonfire out (cold) or light it again.
      if (ctx && ctx.mirror.supplies.value !== seenSupplies) {
        seenSupplies = ctx.mirror.supplies.value;
        if (coldKey() !== lastCold) rebuild();
      }
      // At nine on a festival's evening the finale goes up over the site, for a solo player too.
      if (ctx) {
        const f = ctx.mirror.festival.value;
        const c = ctx.mirror.clock.value;
        if (f?.live && c.hour >= 21 && c.hour < 22 && showDay !== f.day && !sparks) {
          showDay = f.day;
          const [x, z] = showPlace();
          startShow(x, z);
        }
        // A new era's first evening: one show over the town, unless the evening has had its show
        // (the together moment's fireworks for the sealed Charter, or a festival's finale).
        const tick = ctx.mirror.tick.value;
        if (eveningShow !== dayOfTick(tick) && !sparks && eraShowDue(ctx.mirror, tick)) {
          const [x, z] = showPlace();
          startShow(x, z);
        }
        // (The festival's day begins and ends with the clock, and its site may be dressed over again.)
        const site = activeSite(f, tick);
        if (hearth() !== fireKey) rebuild();
        else if ((site ? site.rect.join(',') : '') !== flagKey) rebuildFlags(site);
      }
      // The bunting stirs only while the camera is near enough to see it, and so do the ribbons.
      let stirring = plait(dt);
      if (flags && ctx) {
        const cam = ctx.camera.position;
        const f = flagSpots[0]!;
        if (Math.hypot(cam.x - f.x, cam.z - f.z) < SEEN) {
          stirring = true;
          flutter(time);
        }
      }
      if (!flames && !sparks && !stirring) return false;
      animate(dt);
      return true;
    },
    fireworks(x, z, skip) {
      if (!ctx) return;
      const [mx, mz] = showPlace();
      startShow(x ?? mx, z ?? mz, skip ?? 0);
    },
    dispose() {
      clearFires();
      clearFlags();
      clearRibbons();
      setFestivalFinale(false);
      flagGeo.dispose();
      flagMat.dispose();
      ribbonMat.dispose();
      if (sparks) {
        ctx?.scene.remove(sparks);
        sparks.dispose();
      }
      for (const g of [flameGeo, emberGeo, sparkGeo]) g.dispose();
      for (const mt of [flameMat, emberMat, sparkMat]) mt.dispose();
    },
  };
}
