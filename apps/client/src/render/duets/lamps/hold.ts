// The lamps two people are lighting (docs/spec/23-two-at-the-table.md, 8): the town has left them dark for the
// evening, so whatever the supplies say of them they do not burn until a taper has been held to each. The
// lights layer asks here before it lights anything.

/** The hours of an evening they are kept dark for: after that somebody goes round and lights them after all. */
const KEPT = [17, 22] as const;

const dark = new Set<number>();
const lit = new Set<number>();
let version = 0;

/** Keeps `all` dark but for those in `burning`; an empty list lets every lamp go back to its own hours. */
export function holdLamps(all: Iterable<number>, burning: Iterable<number> = []): void {
  dark.clear();
  lit.clear();
  for (const id of all) dark.add(id);
  for (const id of burning) {
    dark.delete(id);
    lit.add(id);
  }
  version++;
}

const kept = (hour: number): boolean => dark.size + lit.size > 0 && hour >= KEPT[0] && hour < KEPT[1];

/** Something that changes when what `heldLamps` answers may have. */
export const heldKey = (hour: number): string => (kept(hour) ? `held:${version}` : '');

/** The lamps that burn, as the supplies have them, less those left dark and with those lit by hand. Sorted. */
export function heldLamps(burning: readonly number[], hour: number): readonly number[] {
  if (!kept(hour)) return burning;
  const out = burning.filter((id) => !dark.has(id));
  for (const id of lit) if (!out.includes(id)) out.push(id);
  return out.sort((a, b) => a - b);
}
