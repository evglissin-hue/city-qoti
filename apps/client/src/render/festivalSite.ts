// Where a festival is held (P4G), read off its plan: the site's tile rectangle, its middle and its
// radius. Pure, so the festival's pieces, the dance, the fireworks and the crowd's sound all agree.
import { MAP_SIZE, type FestivalView } from '@qoti/sim';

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
