import {
  BAND_STAGE,
  beam,
  bandStage,
  circusGeometry,
  crateOf,
  festoonPosts,
  garlandRun,
  lanternPole,
  MAYPOLE,
  maypole,
  mergeFlat,
  pumpkin,
  seeded,
  sheaf,
  ShapeBuilder,
  STALL_COUNTER,
  stoneRing,
} from '@qoti/art';
import { DECOR_ROTATIONS, MAP_SIZE } from '@qoti/sim';
import { Mesh, type BufferGeometry } from 'three';
import type { Mirror } from '../../state/mirror';
import type { LightDisc } from '../lightMap';
import { fpToWorld } from '../coords';
import { decorMatrix } from '../kitGeometry';
import { groundY } from '../surface';
import { bandOnSouth, bandSpots, setFestivalGround } from '../festivalDance';
import type { Stage } from '../festivalFloor';
import { danceMiddle, freeSpot, lineClear, openTile, roomAt, standsAbout, wayClear } from '../festivalGround';
import { activeSite, sitePosts } from '../festivalSite';
import type { LayerContext, RenderLayer } from './types';

/**
 * What a festival and the circus put up that is not decor of its own (docs/spec/12-hearth.md,
 * Festivals): festoon lanterns on posts round the festival's site all through its day (lit at
 * night by the kit material's glow), the menu's goods set out in crates on every festival stall, and
 * the circus tent with its wagons on the Village Green while the circus is in town. Static: it
 * rebuilds, and drops the still frame, only when one of those changes.
 */
/** The festoon lanterns' paper colors, as the kit paints them. */
const FESTOON_COLORS = [0xffc977, 0xf2b8c6, 0xffd58a, 0xbfe0a0];

/** Builds a piece in kit-local space and stands it on the ground at (x, z), turned by `yaw`. */
function stand(
  m: Mirror,
  x: number,
  z: number,
  build: (s: ShapeBuilder) => void,
  parts: BufferGeometry[],
  yaw = 0,
): void {
  const s = new ShapeBuilder();
  build(s);
  const g = s.build();
  if (yaw) g.rotateY(yaw);
  g.translate(x, groundY(m, x, z), z);
  parts.push(g);
}

/** A string of lanterns from a to b (world, height included); lights go to the light map. */
function lanternString(
  s: ShapeBuilder,
  a: [number, number, number],
  b: [number, number, number],
  discs: LightDisc[],
  base: number,
  sag = 0.16,
): void {
  const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) * 2.2));
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * sag,
      a[2] + (b[2] - a[2]) * t,
    ]);
  }
  for (let i = 0; i < n; i++) beam(s, pts[i]!, pts[i + 1]!, 0.004, 0x3b3229);
  for (let i = 1; i < n; i++) {
    const p = pts[i]!;
    s.glow(2);
    s.blob(
      p[0],
      p[1] - 0.03,
      p[2],
      0.026,
      0.032,
      0.026,
      FESTOON_COLORS[(base + i) % FESTOON_COLORS.length]!,
      0,
    );
    s.glow(0);
    if (i % 2 === 1)
      discs.push({
        x: p[0],
        z: p[2],
        radius: 1.6,
        color: FESTOON_COLORS[(base + i) % FESTOON_COLORS.length]!,
        intensity: 0.45,
      });
  }
}

/** How far past the site the crowd may stand (tiles). */
const CROWD = 3;
/** The stage stands this far from the middle of the dance at least, along the way it faces (tiles). */
const STAGE_OFF = 1.9;
/** What the players may have put up themselves for a dance to go round, and how much room it must have (tiles). */
const HEARTS: ReadonlySet<string> = new Set(['bonfire', 'maypole']);
const HEART_ROOM = 1.3;

/** The drummer's drum on its three legs, before whoever plays it (the fiddle and the concertina are in their hands). */
function drum(s: ShapeBuilder, deck: number): void {
  const [x, z] = [0, 0.13];
  const top = deck + 0.295;
  for (const a of [0.5, 2.6, 4.7])
    beam(
      s,
      [x + Math.cos(a) * 0.05, top - 0.03, z + Math.sin(a) * 0.05],
      [x + Math.cos(a) * 0.09, deck, z + Math.sin(a) * 0.09],
      0.007,
      0x6f4a2e,
    );
  s.cylinder(x, z, 0.066, 0.07, top - 0.055, top - 0.006, 0x9c4a3a, 12);
  s.cylinder(x, z, 0.074, 0.074, top - 0.012, top, 0xefe2c4, 12);
}

function dressSite(
  m: Mirror,
  site: NonNullable<ReturnType<typeof activeSite>>,
  season: number,
  parts: BufferGeometry[],
  discs: LightDisc[],
  danced: boolean,
): void {
  const rnd = seeded(site.rect[0] * 193 + site.rect[1] * 31 + season);
  const [x0, z0, x1, z1] = site.rect;
  // The master's chair: a site with streets and buildings on it is dressed only on its open
  // ground. The dance goes round the middle, or where there is more room for it clear of what stands about
  // (in the street, if that is where it is: the pole then stands by the side of it), and the stage takes a
  // free three-by-one spot near the north edge that the band can walk to, or a stage the players put up on the site; with neither, the
  // band stands by the ring. A maypole or a fire of the players' own on the site is what the ring goes
  // round, when there is room round it.
  setFestivalGround(null);
  const round = standsAbout(m, site.rect, CROWD);
  const onSite = [...m.decor.values()].filter((d) => {
    const x = fpToWorld(d.fx);
    const z = fpToWorld(d.fz);
    return x >= x0 && x <= x1 + 1 && z >= z0 && z <= z1 + 1;
  });
  const middle = { x: site.x, z: site.z + 0.6 };
  let centre = danceMiddle(m, site.rect, middle, round, site.radius) ?? {
    ...middle,
    radius: 0,
    street: true,
  };
  let own: string | null = null;
  for (const d of onSite) {
    if (own || !HEARTS.has(d.def) || (d.def === 'maypole' && season !== 0)) continue;
    const at = { x: fpToWorld(d.fx), z: fpToWorld(d.fz) };
    const others = round.filter((o) => Math.hypot(o.x - at.x, o.z - at.z) > 0.01);
    const radius = roomAt(m, others, at.x, at.z, site.radius);
    if (radius < HEART_ROOM) continue;
    own = d.def;
    centre = { ...at, radius, street: false };
    round.splice(0, round.length, ...others);
  }
  const players = onSite.find((d) => d.def === 'festival-stage');
  const free = freeSpot(
    m,
    site.rect,
    3,
    1,
    { x: centre.x, z: z0 + 1 },
    (x, z) =>
      Math.abs(z - centre.z) >= STAGE_OFF &&
      wayClear(m, x, z, centre.x, centre.z) &&
      round.every((o) => Math.abs(o.x - x) > BAND_STAGE.halfW + o.r || Math.abs(o.z - z) > 0.6 + o.r),
  );
  const stage: Stage | null = players
    ? {
        x: fpToWorld(players.fx),
        z: fpToWorld(players.fz),
        heading: (-players.rot * 2 * Math.PI) / DECOR_ROTATIONS,
        wide: 0.55,
        apart: 0.3,
      }
    : free;
  // What the ring goes round, or in the street what stands by the side of it: ribbons only from a maypole.
  const wide = Math.min(centre.radius, 3) + 0.3;
  const beside = (x: number, z: number): boolean =>
    Math.hypot(x - centre.x, z - centre.z) >= wide &&
    round.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 0.4) &&
    (!stage || Math.abs(x - stage.x) > 1.4 || Math.abs(z - stage.z) > 1);
  const pole = centre.street ? freeSpot(m, site.rect, 1, 1, centre, beside) : centre;
  const poleH = own === 'maypole' ? 1.05 : season === 0 ? MAYPOLE.height : 1.45;
  const fire = season === 3 && !own ? pole : null;
  const hot = fire !== null || own === 'bonfire';
  const open = (x: number, z: number): boolean => openTile(m, x, z);
  for (const [x, z] of sitePosts(site)) if (open(x, z)) round.push({ x, z, r: 0.05 });
  if (pole && centre.street) round.push({ x: pole.x, z: pole.z, r: hot ? 0.45 : 0.05 });
  setFestivalGround({
    stage,
    centre: { x: centre.x, z: centre.z },
    radius: centre.radius,
    open,
    between: (ax, az, bx, bz) => wayClear(m, ax, az, bx, bz),
    // (Its own ribbons hang where they are pegged until somebody is there to dance with them.)
    heart: centre.street
      ? { r: 0, ribbons: null }
      : { r: hot ? 0.38 : 0.05, ribbons: danced && season === 0 && !hot ? poleH : null },
    round,
    fire: fire && { x: fire.x, z: fire.z },
  });
  // The band's stage facing the ring (a players' stage has its own boards), and the drum on either.
  if (stage) {
    if (!players) stand(m, stage.x, stage.z, (s) => bandStage(s, rnd), parts, bandOnSouth() ? Math.PI : 0);
    const boards = groundY(m, stage.x, stage.z) + (players ? 0.16 : BAND_STAGE.deck);
    const spots = bandSpots(site);
    stage.lifts = spots.map((p) => boards - groundY(m, p.x, p.z));
    const [, , p] = spots;
    stand(m, p!.x, p!.z, (s) => drum(s, stage.lifts![2]!), parts, p!.heading);
  }
  // The ring's centrepiece: a maypole in spring, a pole of lanterns otherwise (a bonfire's stones in winter).
  if (pole && !own && season === 0)
    stand(m, pole.x, pole.z, (s) => maypole(s, rnd, danced && !centre.street), parts);
  else if (pole && !own)
    stand(
      m,
      pole.x,
      pole.z,
      (s) => {
        lanternPole(s, poleH);
        if (season === 3) stoneRing(s, rnd);
      },
      parts,
    );
  if (fire) discs.push({ x: fire.x, z: fire.z, radius: 4, color: 0xffa040, intensity: 0.7 });
  const corners: [number, number][] = [
    [x0 + 0.2, z0 + 0.2],
    [x1 + 0.8, z0 + 0.2],
    [x1 + 0.8, z1 + 0.8],
    [x0 + 0.2, z1 + 0.8],
  ];
  // Lantern strings fanned from the top of the pole to the site's four corners (a fire of the players' own has
  // none over it to hang them from).
  if (pole && own !== 'bonfire') {
    const topY = groundY(m, pole.x, pole.z) + poleH;
    const s = new ShapeBuilder();
    corners.forEach(([cx, cz], i) => {
      if (open(cx, cz) && lineClear(m, pole.x, pole.z, cx, cz))
        lanternString(s, [pole.x, topY, pole.z], [cx, groundY(m, cx, cz) + 0.9, cz], discs, i, 0.1);
    });
    parts.push(s.build());
  }
  // Summer: garlands of leaves and flowers along the edges. Autumn: sheaves and pumpkins by the posts.
  if (season === 1) {
    const g = new ShapeBuilder();
    const edges: [[number, number], [number, number]][] = [
      [corners[0]!, corners[1]!],
      [corners[1]!, corners[2]!],
      [corners[2]!, corners[3]!],
      [corners[3]!, corners[0]!],
    ];
    for (const [a, b] of edges)
      if (openTile(m, a[0], a[1]) && openTile(m, b[0], b[1]) && lineClear(m, a[0], a[1], b[0], b[1]))
        garlandRun(
          g,
          [a[0], groundY(m, a[0], a[1]) + 0.72, a[1]],
          [b[0], groundY(m, b[0], b[1]) + 0.72, b[1]],
          rnd,
        );
    parts.push(g.build());
  } else if (season === 2) {
    for (let i = 0; i < 14; i++) {
      const t = (i + 0.5) / 14;
      const per = 2 * (x1 - x0 + 1 + (z1 - z0 + 1));
      let d = t * per;
      let px: number;
      let pz: number;
      const w = x1 - x0 + 1;
      const h = z1 - z0 + 1;
      if (d < w) [px, pz] = [x0 + d, z0];
      else if ((d -= w) < h) [px, pz] = [x1 + 1, z0 + d];
      else if ((d -= h) < w) [px, pz] = [x1 + 1 - d, z1 + 1];
      else [px, pz] = [x0, z1 + 1 - (d - w)];
      px += (centre.x - px) * 0.04 + (rnd() - 0.5) * 0.3;
      pz += (centre.z - pz) * 0.04 + (rnd() - 0.5) * 0.3;
      if (!openTile(m, px, pz, false)) continue;
      stand(m, px, pz, (b) => (i % 3 === 0 ? sheaf(b, rnd) : pumpkin(b, rnd)), parts);
      round.push({ x: px, z: pz, r: 0.12 });
    }
  }
}

export function festivalLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let mesh: Mesh | null = null;
  let key = '';
  let timer = 0;

  /** The festival's site as a tile rect, when it is planned for today. */
  function siteRect(): [number, number, number, number] | null {
    return activeSite(ctx?.mirror.festival.value, ctx?.mirror.tick.value ?? 0)?.rect ?? null;
  }

  /** The Village Green's middle while a circus is on, or null. */
  function circusAt(): [number, number] | null {
    const m = ctx?.mirror;
    const on = m?.weather.value?.events.some((e) => e.event === 'circus' && e.active);
    if (!m || !on) return null;
    const site = m.patterns.get('village-green')?.sites[0];
    if (!site) return null;
    if (!site.tiles.length) return [site.x + 0.5, site.z + 0.5];
    let sx = 0;
    let sz = 0;
    for (const t of site.tiles) {
      sx += t % MAP_SIZE;
      sz += Math.floor(t / MAP_SIZE);
    }
    return [sx / site.tiles.length + 0.5, sz / site.tiles.length + 0.5];
  }

  function stateKey(): string {
    const m = ctx!.mirror;
    const rect = siteRect();
    const menu = m.festival.value?.plan?.menu.map(([g]) => g) ?? [];
    const stalls = [...m.decor.values()]
      .filter((d) => d.def === 'festival-stall')
      .map((d) => `${d.id}@${d.fx},${d.fz},${d.rot}`);
    const circus = circusAt();
    const season = m.clock.value.season;
    const live = m.festival.value?.live ? 'live' : '';
    return `${rect?.join(',') ?? ''}|${live}|${season}|${menu.join(',')}|${stalls.join(';')}|${circus?.join(',') ?? ''}|${standing(rect)}`;
  }

  /** What stands on the site and round it, as one number: the dance goes round where there is room. */
  function standing(rect: readonly [number, number, number, number] | null): number {
    if (!rect) return 0;
    const m = ctx!.mirror;
    let h = 0;
    for (const d of m.decor.values()) {
      const [x, z] = [fpToWorld(d.fx), fpToWorld(d.fz)];
      if (x < rect[0] - CROWD || x > rect[2] + 1 + CROWD || z < rect[1] - CROWD || z > rect[3] + 1 + CROWD)
        continue;
      h = (Math.imul(h, 31) + d.id * 7 + d.fx + d.fz * 3 + d.rot) | 0;
    }
    for (let z = Math.max(0, rect[1] - CROWD); z <= Math.min(MAP_SIZE - 1, rect[3] + CROWD); z++)
      for (let x = Math.max(0, rect[0] - CROWD); x <= Math.min(MAP_SIZE - 1, rect[2] + CROWD); x++)
        h = (Math.imul(h, 31) + m.occupant(x, z) * 2 + (m.tree(x, z) ? 1 : 0)) | 0;
    return h;
  }

  function rebuild(): void {
    if (!ctx) return;
    const k = stateKey();
    if (k === key) return;
    key = k;
    if (mesh) {
      ctx.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh = null;
    }
    const m = ctx.mirror;
    const parts: BufferGeometry[] = [];
    const rnd = seeded(7);
    const discs: LightDisc[] = [];
    const rect = siteRect();
    if (rect) {
      // Posts at the corners and every few tiles along each edge, a string of lanterns between.
      const [x0, z0, x1, z1] = rect;
      const a = [x0 + 0.2, z0 + 0.2] as const;
      const b = [x1 + 0.8, z1 + 0.8] as const;
      const pts: [number, number][] = [];
      const edge = (p: readonly [number, number], q: readonly [number, number]): void => {
        const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3));
        for (let i = 0; i < n; i++)
          pts.push([p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]);
      };
      edge([a[0], a[1]], [b[0], a[1]]);
      edge([b[0], a[1]], [b[0], b[1]]);
      edge([b[0], b[1]], [a[0], b[1]]);
      edge([a[0], b[1]], [a[0], a[1]]);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i]!;
        const q = pts[(i + 1) % pts.length]!;
        // Posts stand on open ground and their string passes over no roof.
        if (!openTile(m, p[0], p[1]) || !openTile(m, q[0], q[1]) || !lineClear(m, p[0], p[1], q[0], q[1]))
          continue;
        const s = new ShapeBuilder();
        // Kit space is local to the first post; lift it onto the ground there.
        const lights = festoonPosts(s, [0, 0], [q[0] - p[0], q[1] - p[1]], rnd);
        for (const l of lights) {
          discs.push({
            x: p[0] + l[0],
            z: p[1] + l[2],
            radius: 1.6,
            color: FESTOON_COLORS[discs.length % FESTOON_COLORS.length]!,
            intensity: 0.45,
          });
        }
        s.translate(p[0], groundY(m, p[0], p[1]), p[1]);
        parts.push(s.build());
      }
    }
    // The site dressed: the band's stage and instruments, lantern strings fanned from the ring's
    // middle, and the season's centrepiece and trimmings.
    const site = activeSite(m.festival.value, m.tick.value);
    if (site) dressSite(m, site, m.clock.value.season, parts, discs, m.festival.value?.live === true);
    else setFestivalGround(null);
    const menu = m.festival.value?.plan?.menu.map(([g]) => g) ?? [];
    if (menu.length) {
      for (const d of m.decor.values()) {
        if (d.def !== 'festival-stall') continue;
        const s = new ShapeBuilder();
        const r = seeded(d.id);
        const goods =
          menu.length === 1
            ? [menu[0]!, menu[0]!]
            : [menu[d.id % menu.length]!, menu[(d.id + 1) % menu.length]!];
        const { y, x0, x1, z } = STALL_COUNTER;
        crateOf(s, goods[0]!, x0 + 0.12, y, z, r);
        crateOf(s, goods[1]!, x1 - 0.12, y, z, r);
        const g = s.build();
        g.applyMatrix4(decorMatrix(m, d.fx, d.fz, d.rot));
        parts.push(g);
      }
    }
    const circus = circusAt();
    if (circus) {
      const g = circusGeometry('high').build();
      g.translate(circus[0], groundY(m, circus[0], circus[1]), circus[1]);
      parts.push(g);
    }
    if (parts.length) {
      const g = mergeFlat(parts);
      for (const p of parts) p.dispose();
      mesh = new Mesh(g, ctx.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      ctx.scene.add(mesh);
    }
    ctx.env?.lightWriter.set('festival', discs);
    ctx.invalidate();
  }

  return {
    id: 'festival',
    init(c) {
      ctx = c;
      rebuild();
    },
    update(change) {
      if (change.full || change.decor || change.seasons || change.patterns || change.rects.has('height'))
        rebuild();
    },
    frame(dt) {
      // The festival's day starts and ends with the clock, not with an event: look once a second.
      timer -= dt;
      if (!ctx || timer > 0) return false;
      timer = 1;
      const k = stateKey();
      if (k !== key) rebuild();
      return false;
    },
    dispose() {
      ctx?.env?.lightWriter.clear('festival');
      if (mesh) {
        ctx?.scene.remove(mesh);
        mesh.geometry.dispose();
      }
    },
  };
}
