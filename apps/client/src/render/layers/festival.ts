import {
  BAND_STAGE,
  beam,
  bandProps,
  bandStage,
  circusGeometry,
  crateOf,
  festoonPosts,
  garlandRun,
  lanternPole,
  maypole,
  mergeFlat,
  pumpkin,
  seeded,
  sheaf,
  ShapeBuilder,
  STALL_COUNTER,
  stoneRing,
} from '@qoti/art';
import { MAP_SIZE } from '@qoti/sim';
import { Mesh, type BufferGeometry } from 'three';
import type { Mirror } from '../../state/mirror';
import type { LightDisc } from '../lightMap';
import { fpToWorld } from '../coords';
import { decorMatrix } from '../kitGeometry';
import { groundY } from '../surface';
import { bandOnSouth, bandSpots, hasStage, setFestivalGround, stageAt } from '../festivalDance';
import { freeSpot, lineClear, nearestOpen, openRadius, openTile } from '../festivalGround';
import { activeSite } from '../festivalSite';
import type { LayerContext, RenderLayer } from './types';

/**
 * C5E: what a festival and the circus put up that is not decor of its own (docs/spec/12-hearth.md,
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

function dressSite(
  m: Mirror,
  site: NonNullable<ReturnType<typeof activeSite>>,
  season: number,
  parts: BufferGeometry[],
  discs: LightDisc[],
): void {
  const rnd = seeded(site.rect[0] * 193 + site.rect[1] * 31 + season);
  const [x0, z0, x1, z1] = site.rect;
  // P4 (the master's chair): a site with streets and buildings on it is dressed only on its open
  // ground. The ring's middle moves to the nearest open tile off the roads, the rings keep to the
  // ground that stays open round it, and the stage takes a free three-by-one spot near the north
  // edge, or a stage the players put up on the site; with neither, the band stands by the ring.
  setFestivalGround(null);
  const middle = { x: site.x, z: site.z + 0.6 };
  const centre = openTile(m, middle.x, middle.z, false)
    ? middle
    : (nearestOpen(m, middle.x, middle.z, site.rect) ?? middle);
  const players = [...m.decor.values()].find((d) => {
    if (d.def !== 'festival-stage') return false;
    const x = fpToWorld(d.fx);
    const z = fpToWorld(d.fz);
    return x >= x0 && x <= x1 + 1 && z >= z0 && z <= z1 + 1;
  });
  const stageSpot = players
    ? { x: fpToWorld(players.fx), z: fpToWorld(players.fz) }
    : freeSpot(m, site.rect, 3, 1, { x: centre.x, z: z0 + 1 });
  setFestivalGround({
    stage: stageSpot,
    centre,
    radius: openRadius(m, centre.x, centre.z, site.radius),
    open: (x, z) => openTile(m, x, z),
  });
  // The band's stage facing the ring, with the three instruments on it (a players' stage has its own).
  if (hasStage() && !players) {
    const stage = stageAt(site);
    stand(
      m,
      stage.x,
      stage.z,
      (s) => {
        bandStage(s, rnd);
        bandProps(
          s,
          bandSpots(site).map((p) => [p.x - stage.x, p.z - stage.z] as const),
          BAND_STAGE.deck + 0.34,
        );
      },
      parts,
      bandOnSouth() ? Math.PI : 0,
    );
  }
  // The ring's centrepiece: a maypole in spring, a pole of lanterns otherwise (a bonfire's stones in winter).
  const poleH = 1.45;
  if (season === 0) stand(m, centre.x, centre.z, (s) => maypole(s, rnd), parts);
  else
    stand(
      m,
      centre.x,
      centre.z,
      (s) => {
        lanternPole(s, poleH);
        if (season === 3) stoneRing(s, rnd);
      },
      parts,
    );
  if (season === 3) discs.push({ x: centre.x, z: centre.z, radius: 4, color: 0xffa040, intensity: 0.7 });
  // Lantern strings fanned from the top of the pole to the site's four corners and the stage.
  const topY = groundY(m, centre.x, centre.z) + (season === 0 ? 1.5 : poleH);
  const corners: [number, number][] = [
    [x0 + 0.2, z0 + 0.2],
    [x1 + 0.8, z0 + 0.2],
    [x1 + 0.8, z1 + 0.8],
    [x0 + 0.2, z1 + 0.8],
  ];
  const s = new ShapeBuilder();
  const openCorner = corners.map(
    ([cx, cz]) => openTile(m, cx, cz) && lineClear(m, centre.x, centre.z, cx, cz),
  );
  corners.forEach(([cx, cz], i) => {
    if (openCorner[i])
      lanternString(s, [centre.x, topY, centre.z], [cx, groundY(m, cx, cz) + 0.9, cz], discs, i, 0.1);
  });
  parts.push(s.build());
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
      if (openTile(m, px, pz, false))
        stand(m, px, pz, (b) => (i % 3 === 0 ? sheaf(b, rnd) : pumpkin(b, rnd)), parts);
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
    return `${rect?.join(',') ?? ''}|${season}|${menu.join(',')}|${stalls.join(';')}|${circus?.join(',') ?? ''}`;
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
        // P4: posts stand on open ground and their string passes over no roof.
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
    // P4G: the site dressed: the band's stage and instruments, lantern strings fanned from the ring's
    // middle, and the season's centrepiece and trimmings.
    const site = activeSite(m.festival.value, m.tick.value);
    if (site) dressSite(m, site, m.clock.value.season, parts, discs);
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
