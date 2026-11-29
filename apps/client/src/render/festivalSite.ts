// Where a festival is held (P4G), read off its plan: the site's tile rectangle, its middle and its
// radius. Pure, so the festival's pieces, the dance, the fireworks and the crowd's sound all agree.
import { MAP_SIZE, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, type FestivalView } from '@qoti/sim';

export interface FestivalSite {
  /** The site's tile rectangle [x0, z0, x1, z1], inclusive. */
  rect: [number, number, number, number];
  /** Its middle, in world tiles. */
  x: number;
  z: number;
  /** Half the longer side, in tiles: the dancers stay inside it. */
  radius: number;
}

/** The site of a festival's plan, or null when it has none (yet). */
export function festivalSite(f: FestivalView | null | undefined): FestivalSite | null {
  const site = f?.plan?.site;
  if (!site) return null;
  let rect: [number, number, number, number];
  if ('rect' in site) rect = site.rect;
  else {
    const x = site.anchor % MAP_SIZE;
    const z = Math.floor(site.anchor / MAP_SIZE);
    rect = [x - 3, z - 3, x + 3, z + 3];
  }
  const [x0, z0, x1, z1] = rect;
  return {
    rect,
    x: (x0 + x1 + 1) / 2,
    z: (z0 + z1 + 1) / 2,
    radius: Math.max(x1 - x0 + 1, z1 - z0 + 1) / 2,
  };
}

/**
 * The site while the festival is on its day (planned for today, or live), else null: what the layers
 * dress and light. `tick` is the sim's tick.
 */
export function activeSite(f: FestivalView | null | undefined, tick: number): FestivalSite | null {
  if (!f) return null;
  const today = Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
  if (f.day !== today && !f.live) return null;
  return festivalSite(f);
}

/**
 * The posts round a site's edge, a few tiles apart, in order: the festoon lanterns and the bunting
 * hang between each and the next. Corners sit a little in from the tile rect's outer edge.
 */
export function sitePosts(site: FestivalSite): [number, number][] {
  const [x0, z0, x1, z1] = site.rect;
  const a = [x0 + 0.2, z0 + 0.2] as const;
  const b = [x1 + 0.8, z1 + 0.8] as const;
  const pts: [number, number][] = [];
  const edge = (p: readonly [number, number], q: readonly [number, number]): void => {
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3));
    for (let i = 0; i < n; i++) pts.push([p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]);
  };
  edge([a[0], a[1]], [b[0], a[1]]);
  edge([b[0], a[1]], [b[0], b[1]]);
  edge([b[0], b[1]], [a[0], b[1]]);
  edge([a[0], b[1]], [a[0], a[1]]);
  return pts;
}
