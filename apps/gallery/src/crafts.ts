// What people make (?scene=crafts&debug): the game's own renderer over a green with a street, a path and
// a river (`craftsShowcase.ts`), so a lamp, a wall or a boat is judged in the light, the pen and the
// lamplight it gets in play, in seconds. `quality` picks a preset.
//
// `window.__crafts` is what a script drives it with: `set([{ def: 'lantern', x, z, rot }, { kit: 'cart',
// opts: { seed: 3 } }])`, `view({ x, z, yaw, pitch, distance })`, `look({ season, day, hour, weather })`,
// `stats()`, and `places` (where the street, the path and the river are).
import type { Group, Material } from 'three';
import { craftsValley, CRAFTS, setCrafts, type CraftPiece } from '../../client/src/render/craftsShowcase';
import { valleyPage } from './valleyPage';

/** Runs the crafts page in place of the gallery's own scene. */
export function runCrafts(q: URLSearchParams): void {
  const valley = craftsValley();
  const start = { x: CRAFTS.x, z: CRAFTS.street, distance: 14, pitch: 0.5, yaw: 0.4 };
  const page = valleyPage(q, valley, CRAFTS, start);
  let kits: Group | null = null;
  (window as unknown as { __crafts: unknown }).__crafts = {
    ...page,
    set: (pieces: CraftPiece[]) => {
      const r = page.renderer as unknown as {
        layers: { id: string }[];
        roots: { root: Group }[];
        material: Material;
      };
      kits?.removeFromParent();
      kits = setCrafts(valley, pieces, r.material);
      r.roots[r.layers.findIndex((l) => l.id === 'decor')]!.root.add(kits);
      page.renderer.invalidateStatic();
    },
  };
}
