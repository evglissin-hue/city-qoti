// Save version 15 to 16 (the first asks, and sightings that come likelier; docs/spec/21-networking-and-saves.md,
// Version changes). Frozen: it must turn a version 15 save into exactly what version 16 holds, whatever later
// cycles change in the systems or the content, so it reads no system code and no content. Idempotent: a field
// already present is left alone.
//
// What it does: a valley whose founding families are in already was asked for nothing on the way (`guide.asks`), and
// nobody has counted the hours a species might have been seen in and was not (`nature.missed`).
import type { SaveObject } from './version';

export function migrate15to16(save: SaveObject): SaveObject {
  const guide = (save.guide ?? {}) as Record<string, unknown>;
  const nature = (save.nature ?? {}) as Record<string, unknown>;
  return {
    ...save,
    saveVersion: 16,
    guide: { ...guide, asks: guide.asks ?? [] },
    nature: { ...nature, missed: nature.missed ?? [] },
  };
}
