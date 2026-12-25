// What an undertaking leaves behind when it is brought off (docs/spec/23-two-at-the-table.md, 6): the
// first of its card's leavings the town has not got yet. In a season whose two cards belong together
// there is half as much again of whatever comes in numbers.
import { content, HAND, type Leaving, type UndertakingDef } from '@qoti/content';
import { PENNIES_PER_COIN, MAP_SIZE } from '../../constants';
import type { TickCtx, Undertaken, WorldState } from '../../contracts';
import { patternView, townView } from '../../view/hamlet';
import { pay } from '../economy/money';
import { hintOrderFor } from '../hearth/patterns/engine';
import { remember } from '../keepsakes/api';
import { stowNearest } from '../logistics/stores';
import { addBond } from '../residents/api';
import { placeOf } from './measure';
import type { CardRule } from './rules/rule';

/** The season it is left in: whether its two cards belong together, and what it is called. */
export interface Leave {
  paired: boolean;
  name: string;
}

/**
 * Leaves what the card leaves, and answers which line of its `left` that was; the last line when the
 * town had them all, -1 when the card has none for that. What several things can come of (a memory at
 * each of the places it is about) all comes; of a list of pieces, only the first the town has not got.
 */
export function leaveBehind(
  state: WorldState,
  ctx: TickCtx,
  u: Undertaken,
  def: UndertakingDef,
  rule: CardRule,
  how: Leave,
): number {
  let line = 0;
  for (const what of def.leaves) {
    if (what.kind === 'piece') {
      const i = what.ids.findIndex((id) => isShut(state, id));
      if (i >= 0) {
        state.hearth.unlocked.push(what.ids[i]!);
        ctx.events.push({ e: 'town.updated', t: townView(state) });
        return line + i;
      }
      line += what.ids.length;
      continue;
    }
    if (given(state, ctx, u, def, rule, what, how)) return line;
    line += 1;
  }
  return line < def.left.length ? line : -1;
}

/** Which line of a card's `left` it would leave as things stand (for the card's face). */
export function wouldLeave(state: WorldState, def: UndertakingDef): number {
  let line = 0;
  for (const what of def.leaves) {
    if (what.kind === 'piece') {
      const i = what.ids.findIndex((id) => isShut(state, id));
      if (i >= 0) return line + i;
      line += what.ids.length;
      continue;
    }
    if (what.kind !== 'page' || nextPage(state)) return line;
    line += 1;
  }
  return Math.min(line, def.left.length - 1);
}

/** True for a piece of the shelf nobody has earned yet. */
function isShut(state: WorldState, id: string): boolean {
  return (content.decorById.get(id)?.locked ?? false) && !state.hearth.unlocked.includes(id);
}

/** The next page of the Pattern Book beyond the ones already hinted at. */
function nextPage(state: WorldState) {
  const h = state.hearth;
  return hintOrderFor(state).find(
    (p) => !h.hints.includes(p.id) && !h.discovered.some((d) => d.pattern === p.id),
  );
}

function more(n: number, paired: boolean): number {
  return paired ? Math.ceil((n * HAND.pairing) / 100) : n;
}

function given(
  state: WorldState,
  ctx: TickCtx,
  u: Undertaken,
  def: UndertakingDef,
  rule: CardRule,
  what: Exclude<Leaving, { kind: 'piece' }>,
  how: Leave,
): boolean {
  switch (what.kind) {
    case 'goods': {
      const g = content.goodIndex.get(what.good);
      if (g === undefined) return false;
      const [gx, gz] = state.meta.valleyGate;
      stowNearest(state, gz * MAP_SIZE + gx, g, more(what.n, how.paired), 0);
      return true;
    }
    case 'coins':
      pay(state, 'outside', 'treasury', more(what.n, how.paired) * PENNIES_PER_COIN, 'grants');
      return true;
    case 'hearts': {
      const who = (rule.hearts?.(state, u, def) ?? []).slice(0, more(what.most, how.paired));
      for (const id of who) addBond(state, id, 1, 'other');
      return who.length > 0;
    }
    case 'memory': {
      // The card has done its part whether or not the place had room for one more.
      for (const id of rule.spots?.(state, u, def) ?? []) {
        const place = placeOf(state, id);
        if (place) remember(state, ctx, id, what.memory, u.who ?? [], { thing: how.name, n: u.value });
      }
      return true;
    }
    case 'page': {
      const page = nextPage(state);
      if (!page) return false;
      state.hearth.hints.push(page.id);
      ctx.events.push({ e: 'pattern.updated', p: patternView(state, page.id) });
      return true;
    }
    case 'stays':
      return rule.stays?.(state, ctx, u, def) ?? false;
  }
}
