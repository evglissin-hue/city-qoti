// Open Doors: the six people nobody calls on, by name, and two new friends for as many of them as may be
// (one apiece they find by themselves, in a season with every door open). What helps is a basket out of the
// larder, one each a day, with a neighbor to carry it round and stay to eat some of it.
import { handWords } from '@qoti/content';
import type { EntityId, Resident, Undertaken, WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { findById } from '../../../state/entities';
import { fillText } from '../../../view/hamlet';
import { dayIndex } from '../../economy/time';
import { befriend, canBefriend } from '../../residents/friends';
import { compatibility } from '../../residents/traits';
import { foodToSpare, takeFood } from '../larder';
import { homeDoor, manhattan, seasonNow } from '../measure';
import { fullName, someNames } from '../words';
import type { CardRule } from './rule';

function friendsOf(r: Resident): number {
  let n = 0;
  for (const f of r.friends) if (f.level >= 1) n++;
  return n;
}

/** Whoever has fewest friends and has been here long enough to have some, loneliest first (ties by a roll). */
function loneliest(state: WorldState, settled: number, not: readonly EntityId[]): Resident[] {
  const today = dayIndex(state.tick);
  const season = seasonNow(state).index;
  const list: { r: Resident; n: number; roll: number }[] = [];
  for (const r of state.residents) {
    if (r.stage === 'child' || not.includes(r.id)) continue;
    const h = findById(state.households, r.householdId);
    if (!h || !h.homeId || today - h.arrivedDay < settled) continue;
    list.push({ r, n: friendsOf(r), roll: roll(state, 'open-doors', 1000, season, r.id) });
  }
  return list.sort((a, b) => a.n - b.n || a.roll - b.roll || a.r.id - b.r.id).map((x) => x.r);
}

/** Beside `who`: how many friends each had when the card was laid, and then the day each last had a basket. */
const BASKET = 6;
/** What an hour's acquaintance is worth against how well two would suit, in choosing who carries it. */
const KNOWN = 1000;

/** Which of them have not found their friends yet, by where they stand on the list. */
function waiting(state: WorldState, u: Undertaken, each: number): number[] {
  const out: number[] = [];
  (u.who ?? []).forEach((id, i) => {
    const r = findById(state.residents, id);
    if (r && friendsOf(r) < u.data[i]! + each) out.push(i);
  });
  return out;
}

/** Who would carry a basket to somebody: the neighbor they know best without being friends, or would suit best. */
function neighborFor(state: WorldState, r: Resident, near: number): Resident | undefined {
  const door = homeDoor(state, r);
  if (door < 0) return undefined;
  let best: Resident | undefined;
  let most = -1;
  for (const o of state.residents) {
    if (o.id === r.id || !canBefriend(r, o) || o.activity.kind === 'arrive') continue;
    const at = homeDoor(state, o);
    if (at < 0 || manhattan(at, door) > near) continue;
    const known = r.friends.find((f) => f.id === o.id);
    if (known && known.level >= 1) continue;
    const n = (known?.points ?? 0) * KNOWN + compatibility(r, o);
    if (n > most) {
      most = n;
      best = o;
    }
  }
  return best;
}

/** The next basket: to whoever has waited longest for one, and who would take it. */
function nextBasket(
  state: WorldState,
  u: Undertaken,
  n: Readonly<Record<string, number>>,
): { at: number; to: Resident; from: Resident } | null {
  const today = dayIndex(state.tick);
  const had = (i: number): number => u.data[BASKET + i] ?? -1;
  for (const at of waiting(state, u, n.each!).sort((a, b) => had(a) - had(b) || a - b)) {
    if (had(at) >= today) continue;
    const to = findById(state.residents, u.who![at]!)!;
    const from = neighborFor(state, to, n.near!);
    if (from) return { at, to, from };
  }
  return null;
}

export const openDoors: CardRule = {
  ask(state, def) {
    const six = loneliest(state, def.n.settled!, []).slice(0, def.n.lonely!);
    if (six.length < def.n.lonely!) return null;
    six.sort((a, b) => a.id - b.id);
    return { target: def.n.friends!, who: six.map((r) => r.id), data: six.map(friendsOf) };
  },
  begin(_state, _ctx, u) {
    for (let i = 0; i < (u.who?.length ?? 0); i++) u.data[BASKET + i] = -1;
  },
  hour(state, _ctx, u, def) {
    // Somebody who has moved away leaves their place on the list to the next.
    const who = u.who ?? [];
    for (let i = 0; i < who.length; i++) {
      if (findById(state.residents, who[i]!)) continue;
      const next = loneliest(state, def.n.settled!, who)[0];
      if (!next) continue;
      who[i] = next.id;
      u.data[i] = friendsOf(next);
      u.data[BASKET + i] = -1;
    }
  },
  count: (state, u, def) => (u.who ?? []).length - waiting(state, u, def.n.each!).length,
  words(state, u, def) {
    const left = waiting(state, { card: def.id, by: -1, value: 0, ...u }, def.n.each!);
    return [
      [
        'names',
        someNames(
          state,
          left.map((i) => u.who![i]!),
          6,
        ),
      ],
    ];
  },
  give: {
    what: 'basket',
    most(state, u, def) {
      const step = def.n.step!;
      return foodToSpare(state, def.n.keep!) >= step && nextBasket(state, u, def.n) ? step : 0;
    },
    take(state, ctx, u, def, n) {
      const basket = nextBasket(state, u, def.n);
      if (!basket || takeFood(state, n) < n) return;
      const { at, to, from } = basket;
      u.data[BASKET + at] = dayIndex(state.tick);
      befriend(state, to, from, def.n.warmth!);
      ctx.events.push({
        e: 'notify',
        kind: 'basket',
        text: fillText(handWords.basket, [
          ['from', fullName(from)],
          ['to', to.given],
        ]),
      });
    },
  },
  hearts: (_state, u) => u.who ?? [],
};
