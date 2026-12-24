// People who stood last evening for want of a seat (docs/spec/23-two-at-the-table.md, 1). The Hearth's.
// Counted from the rounds themselves, which are kept until the next is planned at five, so the card knows
// where they stood and not only that they did. Only a place that would take another seat for its own is
// asked about: folk at a stall, round a fire or along a lantern walk are on their feet because of what it
// is, and a bench beside it is another place. A town with nothing to sit on at all is asked for its first.
import { content, TABLE, type DecorDef } from '@qoti/content';
import { MAP_SIZE, RoundFlags } from '../../../constants';
import type { Ask, Place, WorldState } from '../../../contracts';
import { findById } from '../../../state/entities';
import { placeState, shownName } from '../../../state/evenings';
import { placeById } from '../../places/api';
import { ask } from '../ask';
import { laidSince, pieceToTake, tileRect, tilesFor, tilesRect } from '../credit';
import { lineOf } from '../lines';
import { canSpend, PIECE_COINS } from '../means';
import { type AskSource, subjectOf } from '../source';
import { placeWord } from '../words';

/** Most seats one line asks for. */
const MOST = 3;

/** The patterns that count benches, each with the row of words that says where another one is theirs. */
const SEATED = new Map([
  ['pocket-park', 'seats-park'],
  ['promenade-by-the-water', 'seats-along'],
  ['tree-place', 'seats-tree'],
  ['well-gathering-place', 'seats-well'],
]);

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

/** How many more seats a place would take for its own, as things stand, and the words for where; or null. */
export function seatRoom(state: WorldState, place: Place): { most: number; lever: string } | null {
  if (place.source === 'site') {
    const lever = SEATED.get(place.def);
    const most = lever ? tilesFor(state, 'bench', tilesRect(place.tiles), 0, MOST) : 0;
    return lever && most > 0 ? { most, lever } : null;
  }
  if (place.source !== 'seats') return null;
  // A sitting spot is up to four seats a few steps from the first of them, the short way round.
  const left = content.places.spotMaxPieces - place.members.length;
  const reach = content.places.spotRadius;
  const x0 = place.tile % MAP_SIZE;
  const z0 = (place.tile - x0) / MAP_SIZE;
  const by = (x: number, z: number): boolean => Math.abs(x - x0) + Math.abs(z - z0) <= reach;
  const most = left > 0 ? tilesFor(state, 'seat', tileRect(place.tile), reach, left, by) : 0;
  return most > 0 ? { most, lever: 'seats-spot' } : null;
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
      const takes = place && seatRoom(state, place);
      if (!row || !takes) continue;
      const want = Math.min(takes.most, pieces(n));
      out.push(
        ask(state, {
          source: 'seats',
          subject: id,
          lane: 'hearth',
          weight: TABLE.weight.seats + Math.min(TABLE.weight.seatsMost, n - TABLE.stood),
          words: 'seats',
          lever: takes.lever,
          fills: [
            ['place', placeWord(shownName(row))],
            ['n', n],
            ['more', want],
            ['es', want === 1 ? '' : 'es'],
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
    const from = line?.from ?? state.nextId;
    const id = subjectOf(key);
    const anywhere = laidSince(state, from, (_d, def) => sits(def));
    if (id === FIRST) return anywhere.n > 0 ? { standing: 'done', by: anywhere.by } : { standing: 'open' };
    const place = placeById(state, id);
    if (!place) {
      // The seat that made a pattern of the lot: the spot is part of something better, and the deed is done.
      const seed = id.startsWith('seats:') && findById(state.decor, Number(id.slice('seats:'.length)));
      return seed && anywhere.n > 0 ? { standing: 'done', by: anywhere.by } : { standing: 'gone' };
    }
    const target = line?.target ?? 1;
    const laid = laidSince(state, from, (d, def) => sits(def) && place.members.includes(d.id));
    const value = Math.min(target, laid.n);
    return value >= target
      ? { standing: 'done', value, target, by: laid.by }
      : { standing: 'open', value, target };
  },
};
