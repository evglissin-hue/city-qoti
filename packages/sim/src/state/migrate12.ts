// Save version 11 to 12 (P9I, gatherings; docs/spec/21-networking-and-saves.md, Version changes).
// Frozen: it reads no system code and no content. It adds the gatherings slice, empty (nothing set
// out, nothing ever held), where it is absent, and is idempotent (a slice already present is left
// alone).
import type { SaveObject } from './version';

export function migrate11to12(save: SaveObject): SaveObject {
  return {
    ...save,
    saveVersion: 12,
    gatherings: save.gatherings ?? { list: [], last: [], firsts: [] },
  };
}
