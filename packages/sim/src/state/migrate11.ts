// Save version 10 to 11 (P8, the first days guide as two task lists; docs/spec/21-networking-and-saves.md,
// Version changes). Frozen: it reads no system code and no content. The guide slice keeps its shape
// and changes its meaning: `doneTicks` was the done ticks of the finished steps in step order and
// `step` the index of the open step; from version 11 `doneTicks` is indexed by task (0 while open)
// and `step` counts the tasks done. The list itself changed too, so an old valley's progress does not
// carry over by index: its progress starts empty, and the first hourly check ticks every task whose
// goal already holds (a guide still open) or nothing at all (a guide that is over stays over, and
// reads as closed rather than finished, so its farewell does not open again). Idempotent on the
// slice's values: a guide already empty is left as it is.
import type { SaveObject } from './version';

export function migrate10to11(save: SaveObject): SaveObject {
  const guide = save.guide as Record<string, unknown> | undefined;
  return {
    ...save,
    saveVersion: 11,
    ...(guide && { guide: { ...guide, step: 0, doneTicks: [] } }),
  };
}
