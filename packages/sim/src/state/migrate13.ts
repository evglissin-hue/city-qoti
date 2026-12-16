// Save version 12 to 13 (P12.0, one valley; docs/spec/21-networking-and-saves.md, Version changes).
// Frozen: it reads no system code and no content. It declares every saved field the P12 tracks write,
// empty, where it is absent, and is idempotent (a field already present is left alone):
//   - `marks`: none;
//   - `projects.turnOut`: none called, and none ever (`lastSeason` -1);
//   - `carrier.shipped`: nothing shipped yet, one count a good (as long as the carrier's own per-good
//     rows in this save), and `carrier.first`: no good put first.
// `settings.lean` stays absent: an older valley has no lean and plays on as it did.
import type { SaveObject } from './version';

export function migrate12to13(save: SaveObject): SaveObject {
  const projects = save.projects as { turnOut?: unknown } | undefined;
  const carrier = save.carrier as { bought?: unknown[][]; shipped?: unknown; first?: unknown } | undefined;
  const goods = carrier?.bought?.[0]?.length ?? 0;
  return {
    ...save,
    saveVersion: 13,
    marks: save.marks ?? [],
    ...(projects && {
      projects: { ...projects, turnOut: projects.turnOut ?? { active: null, lastSeason: -1 } },
    }),
    ...(carrier && {
      carrier: {
        ...carrier,
        shipped: carrier.shipped ?? new Array<number>(goods).fill(0),
        first: carrier.first ?? [],
      },
    }),
  };
}
