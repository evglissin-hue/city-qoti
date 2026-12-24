// The plates the town puts up when something that takes two is done (docs/spec/23-two-at-the-table.md, 8):
// one an act, never from the shelf, and never taken for a cozy piece somebody has earned. A plate is a piece
// like any other and may be moved; the names on it are drawn from the valley's own record.
import type { DecorDef } from '../types';

export function plate(act: string, name: string): DecorDef {
  return {
    id: `plaque-${act}`,
    name,
    lane: 'shared',
    radius: 30,
    onRoad: true,
    tags: ['plaque'],
    art: { kit: `plaque-${act}` },
    charm: [{ category: 'view', value: 2, radius: 2 }],
    locked: true,
  };
}
