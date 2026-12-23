// People who stood last evening for want of a seat (docs/spec/23-two-at-the-table.md, 1). The Hearth's.
// Counted from the rounds themselves, which are kept until the next is planned at five, so the card knows
// where they stood and not only that they did. A town with nothing to sit on at all is asked for its first.
import { content, TABLE, type DecorDef } from '@qoti/content';
import { RoundFlags } from '../../../constants';
import type { Ask, Place, WorldState } from '../../../contracts';
import { placeState, shownName } from '../../../state/evenings';
import { placeById } from '../../places/api';
import { ask } from '../ask';
import { laidSince, pieceNear, pieceToTake, roomFor, tilesRect } from '../credit';
import { lineOf } from '../lines';
import { canSpend, PIECE_COINS } from '../means';
import { type AskSource, subjectOf } from '../source';

/** How near a place a new seat takes its people in. */
const REACH = 2;
/** Most seats one line asks for. */
const MOST = 3;

/** People who stood at each place last evening, the most first (of equals, by the place's id). */
function stood(state: WorldState): [place: string, n: number][] {
  const n = new Map<string, number>();
  for (const r of state.residents)
    for (const stop of r.round ?? [])
      if (stop.flags & (RoundFlags.standing | RoundFlags.turnedAway))
        n.set(stop.place, (n.get(stop.place) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

/** Pieces wanted for so many: a bench seats two, and serves three or four of an evening each. */
function pieces(n: number): number {
  return Math.max(1, Math.min(MOST, Math.ceil(n / 6)));
}

/** Where the seats go, by what the place is: in it, round it, or by its door. */
function leverFor(place: Place, want: number): string {
  if (place.sheltered) return 'seats-door';
  const by = place.source === 'host';
  return `${by ? 'seats-by' : 'seats'}${want === 1 ? '-one' : ''}`;
}

/** Under this subject the line is about the town's first seat, and not about a place. */
const FIRST = 'first';

const sits = (def: DecorDef): boolean => (def.seats ?? 0) > 0;

function anySeat(state: WorldState): boolean {
  return state.decor.some((d) => {
    const def = content.decorById.get(d.def);
    return !!def && sits(def);
  });
}

export const seatAsks: AskSource = {
  id: 'seats',
  asks(state) {
    if (!canSpend(state, PIECE_COINS)) return [];
    const out: Ask[] = [];
    for (const [id, n] of stood(state)) {
      if (n < TABLE.stood || out.length >= 2) break;
      const place = placeById(state, id);
      const row = placeState(state, id);
      if (!place || !row || place.source === 'porch' || id.startsWith('festival:')) continue;
      if (!roomFor(state, 'seat', tilesRect(place.tiles), REACH)) continue;
      const want = pieces(n);
      out.push(
        ask(state, {
          source: 'seats',
          subject: id,
          lane: 'hearth',
          weight: TABLE.weight.seats + Math.min(TABLE.weight.seatsMost, n - TABLE.stood),
          words: 'seats',
          lever: leverFor(place, want),
          fills: [
            ['place', shownName(row)],
            ['n', n],
            ['more', want],
          ],
          ref: { kind: 'place', id },
          take: pieceToTake(state, 'seat'),
          about: 'seats',
          value: 0,
          target: want,
        }),
      );
    }
    if (out.length > 0 || anySeat(state)) return out;
    return [
      ask(state, {
        source: 'seats',
        subject: FIRST,
        lane: 'hearth',
        weight: TABLE.weight.seatsFirst,
        words: 'seats-first',
        ref: { kind: 'tool', tool: 'decor', variant: 'bench' },
        about: 'seats',
      }),
    ];
  },
  look(state, key) {
    const line = lineOf(state, key);
    if (subjectOf(key) === FIRST) {
      const laid = laidSince(state, line?.from ?? state.nextId, (_d, def) => sits(def));
      return laid.n > 0 ? { standing: 'done', by: laid.by } : { standing: 'open' };
    }
    const place = placeById(state, subjectOf(key));
    // Taken down, or made part of a bigger one: nobody is standing there any more.
    if (!place) return { standing: 'gone' };
    const at = tilesRect(place.tiles);
    const target = line?.target ?? 1;
    const laid = laidSince(
      state,
      line?.from ?? state.nextId,
      (d, def) => sits(def) && pieceNear(d, at, REACH),
    );
    const value = Math.min(target, laid.n);
    return value >= target
      ? { standing: 'done', value, target, by: laid.by }
      : { standing: 'open', value, target };
  },
};
