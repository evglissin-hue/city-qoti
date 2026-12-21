// Guests at the inn as the client sees them (docs/build/i4-wave-notes.md, Rulings 38 and 39): the
// tourism view and the guests walking the evening, drawn as walkers (view only, never saved).
import type { TourismView, WorldState } from '../contracts';

/** `tourism.updated` and the snapshot's tourism. */
export function tourismView(state: WorldState): TourismView {
  const t = state.tourism;
  const byInn = new Map<number, number>();
  for (const g of t.guests) byInn.set(g.inn, (byInn.get(g.inn) ?? 0) + 1);
  const rows = [...byInn].sort((a, b) => a[0] - b[0]);
  return {
    guests: t.guests.length,
    // I4 stand-in (I4E): rooms are counted once inns stand.
    rooms: 0,
    byInn: rows,
    season: { guests: t.season.guests, pennies: t.season.pennies },
  };
}

/**
 * Guests on their way between stops, as agent rows after the residents' (AgentFlags.guest), like the
 * day visitors (view/season/visitors.ts). `grow` makes room for `rows` rows in all.
 */
export function writeGuestRows(
  _state: WorldState,
  out: Float32Array<ArrayBuffer>,
  n: number,
  _grow: (rows: number) => Float32Array<ArrayBuffer>,
): { out: Float32Array<ArrayBuffer>; n: number } {
  // I4 stand-in (I4E): no guests walk.
  return { out, n };
}
