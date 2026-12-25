// Homes that wait on evenings (docs/spec/23-two-at-the-table.md, 1; 19-evenings.md, How it works). For both,
// and truly so: a place to go is the Hearth's, something to buy at it is the Ledger's, and a town past its
// first few households grows only as fast as its folk go out.
import { content, TABLE } from '@qoti/content';
import type { Ask, SeatId, WorldState } from '../../../contracts';
import { hasTag } from '../../../state/zones';
import { shareWord } from '../../../view/words';
import { growthWaitsOnEvenings, recentOutShare } from '../../growth/evenings';
import { ask } from '../ask';
import { laidSince, piecesOpen, raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canBuild, canSpend, PIECE_COINS, zonedTiles, zoneOpen } from '../means';
import type { AskLook, AskSource } from '../source';

/** The two halves of the deed since the line was dealt: somewhere to sit, and somebody to buy from. */
function halves(state: WorldState, key: string): AskLook {
  const line = lineOf(state, key);
  const from = line?.from ?? state.nextId;
  const seat = laidSince(state, from, (_d, def) => (def.seats ?? 0) > 0);
  const outlet = raisedSince(state, from, (b) => hasTag(b, 'outlet') && !hasTag(b, 'storehouse'));
  const zoned = zonedTiles(state, 'shops') > (line?.base ?? 0);
  const by: SeatId[] = [...seat.by];
  for (const s of outlet.by) if (!by.includes(s)) by.push(s);
  const value = (seat.n > 0 ? 1 : 0) + (outlet.n > 0 || zoned ? 1 : 0);
  if (value < 2) return { standing: 'open', value, target: 2 };
  return { standing: 'done', value, target: 2, by: by.sort((a, b) => a - b) };
}

export const eveningAsks: AskSource = {
  id: 'evenings',
  asks(state) {
    if (!growthWaitsOnEvenings(state) || !canSpend(state, PIECE_COINS)) return [];
    if (piecesOpen(state, 'seat').length === 0) return [];
    const shops = zoneOpen(state, 'shops');
    if (!shops && !canBuild(state, 'market-stall')) return [];
    const share = recentOutShare(state) ?? 0;
    // The further the town is from full pace, the more it matters.
    const full = content.places.growthFullOutPercent ?? 100;
    const weight = TABLE.weight.evenings + Math.round(((full - Math.min(full, share)) * 10) / full);
    const one: Ask = ask(state, {
      source: 'evenings',
      subject: 'newcomers',
      lane: 'both',
      weight,
      words: 'evenings',
      lever: shops ? 'evenings' : 'evenings-hamlet',
      fills: [['share', share <= 0 ? 'hardly any' : shareWord(share)]],
      ref: { kind: 'tool', tool: 'decor', variant: 'bench' },
      about: 'evenings',
      value: 0,
      target: 2,
      base: zonedTiles(state, 'shops'),
    });
    return [one];
  },
  look(state, key) {
    const both = halves(state, key);
    if (both.standing === 'done') return both;
    return growthWaitsOnEvenings(state) ? both : { standing: 'done', by: [] };
  },
};
