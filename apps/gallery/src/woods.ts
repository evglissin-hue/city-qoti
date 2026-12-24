// The woods (?scene=woods&debug): the game's own renderer over a small made-up valley with nothing in it
// but trees (`woodsShowcase.ts`). See valleyPage.ts for the address and for what a script drives it with;
// here `window.__woods` is that page too, with `sheet('oak')` beside it: every tree of a species, near and
// far, in rows.
import type { Group } from 'three';
import type { WorldEnv } from '../../client/src/render/env';
import { treeSheet, WOODS_PLACES, woodsValley } from '../../client/src/render/woodsShowcase';
import { valleyPage } from './valleyPage';

/** Runs the woods page in place of the gallery's own scene. */
export function runWoods(q: URLSearchParams): void {
  const valley = woodsValley();
  const page = valleyPage(q, valley, WOODS_PLACES, WOODS_PLACES.mixed);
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
  };
}
