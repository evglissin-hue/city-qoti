// The windows a riddle lights (docs/spec/23-two-at-the-table.md, 4): one house on the street with a lamp in
// it at an hour when every other is dark, before somebody goes out and a while after they come home; and the
// empty house, while there is somebody in it. The lights layer lights them as it does a home with a candle.
import type { EntityId, RiddleScene } from '@qoti/sim';

/** Ticks before they go out that the lamp is lit, and after they come home that it burns. */
const BEFORE = 90;
const AFTER = 70;

export function riddleWindows(scene: RiddleScene | undefined, tick: number): EntityId[] {
  if (!scene || scene.told || scene.out < 0) return [];
  const homes: EntityId[] = [];
  if (scene.home && tick >= scene.out - BEFORE && tick < scene.out + 12) homes.push(scene.home);
  else if (scene.home && scene.back >= 0 && tick >= scene.back - 6 && tick < scene.back + AFTER)
    homes.push(scene.home);
  if (scene.deed === 'light' && scene.there && scene.thing) homes.push(scene.thing);
  return homes;
}
