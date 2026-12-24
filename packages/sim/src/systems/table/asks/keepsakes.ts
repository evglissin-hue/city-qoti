// Something happened on a spot with nothing left on it to sit at (docs/spec/23-two-at-the-table.md, 2):
// until six in the morning it waits for whatever is put there. The Hearth's. It is only asked while there
// is a night still to do it in, and is done by any seat at all that takes the spot on.
import { KEEPSAKES, TABLE } from '@qoti/content';
import { decorTileX, decorTileZ } from '../../../conditions/geo';
import { MAP_SIZE } from '../../../constants';
import type { Ask } from '../../../contracts';
import { dayIndex } from '../../economy/time';
import { apart } from '../../keepsakes/spots';
import { ask } from '../ask';
import { laidSince, pieceToTake, tileRect, tilesFor } from '../credit';
import { lineOf } from '../lines';
import { canSpend, PIECE_COINS } from '../means';
import { type AskSource, subjectOf } from '../source';

export const keepsakeAsks: AskSource = {
  id: 'keepsakes',
  asks(state) {
    if (!canSpend(state, PIECE_COINS)) return [];
    const today = dayIndex(state.tick);
    const out: Ask[] = [];
    for (const o of state.keepsakes.orphans) {
      if (o.until <= today || tilesFor(state, 'seat', tileRect(o.tile), KEEPSAKES.hold, 1) === 0) continue;
      out.push(
        ask(state, {
          source: 'keepsakes',
          subject: String(o.tile),
          lane: 'hearth',
          weight: TABLE.weight.memories,
          words: 'memories-waiting',
          ref: { kind: 'tile', tile: o.tile, radius: KEEPSAKES.hold },
          take: pieceToTake(state, 'seat'),
          about: 'seats',
        }),
      );
    }
    return out;
  },
  look(state, key) {
    const tile = Number(subjectOf(key));
    // Read in the command's own breath, before the places are gone over again: a seat put down near enough
    // is the deed, though nobody has sat on it yet.
    const laid = laidSince(
      state,
      lineOf(state, key)?.from ?? state.nextId,
      (d, def) =>
        (def.seats ?? 0) > 0 && apart(decorTileZ(d) * MAP_SIZE + decorTileX(d), tile) <= KEEPSAKES.hold,
    );
    if (laid.n > 0) return { standing: 'done', by: laid.by };
    if (state.places.some((p) => p.memories?.some((m) => m.tile === tile))) return { standing: 'done' };
    return { standing: state.keepsakes.orphans.some((o) => o.tile === tile) ? 'open' : 'gone' };
  },
};
