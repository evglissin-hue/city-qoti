// The woods (?scene=woods&debug): the game's own renderer over a small made-up valley with nothing in it
// but trees (`woodsShowcase.ts`), so a crown is judged in the light, the pen, the haze and the level swaps
// it gets in play, in seconds rather than the minute a real valley takes to open. `debug` lets the page pin
// the season, the day, the hour and the weather in the address, as a `?debug` valley does; `x`, `z`, `yaw`,
// `pitch` and `distance` stand the camera, and `quality` picks a preset.
//
// `window.__woods` is what a script drives it with: `view({ x, z, yaw, pitch, distance })`, `look({ season,
// day, hour, weather })`, `stats()`, `sheet('oak')` (every tree of a species, near and far, in rows) and
// `places` (where things stand).
import type { Group } from 'three';
import type { WorldEnv } from '../../client/src/render/env';
import { treeSheet, WOODS_PLACES, woodsValley } from '../../client/src/render/woodsShowcase';
import { openValley } from './valleyPage';

/** Runs the woods page in place of the gallery's own scene. */
export function runWoods(q: URLSearchParams): void {
  const valley = woodsValley();
  const page = openValley(q, valley, { ...WOODS_PLACES.mixed, distance: 48 });
  let sheet: Group | null = null;
  (window as unknown as { __woods: unknown }).__woods = {
    ...page,
    sheet: (id: string) => {
      const { layers, roots, env } = page.renderer as unknown as {
        layers: { id: string }[];
        roots: { root: Group }[];
        env: WorldEnv;
      };
      sheet?.removeFromParent();
      sheet = treeSheet(valley, env, id);
      roots[layers.findIndex((l) => l.id === 'trees')]!.root.add(sheet);
      page.renderer.invalidateStatic();
    },
    places: WOODS_PLACES,
  };
}
