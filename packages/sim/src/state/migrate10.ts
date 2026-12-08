// Save version 9 to 10 (P7.0, the town's wish memory, Village projects and the County Show;
// docs/spec/21-networking-and-saves.md, Version changes). Frozen: it reads no system code and no
// content. It adds the three P7 slices, all empty, where they are absent, and is idempotent (a slice
// already present is left alone). P7G: and `stats.digestGone`, the week's wishes gone with their season,
// empty.
import type { SaveObject } from './version';

export function migrate9to10(save: SaveObject): SaveObject {
  const stats = save.stats as { digestGone?: unknown } | undefined;
  return {
    ...save,
    saveVersion: 10,
    ...(stats && { stats: { ...stats, digestGone: stats.digestGone ?? [] } }),
    wishMemory: save.wishMemory ?? [],
    projects: save.projects ?? { active: null, done: [] },
    show: save.show ?? { results: [] },
  };
}
