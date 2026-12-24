// Debug only (`?debug&fixture=grown&hand=<spec>`): the grown village with a hand of undertakings on the
// table at a chosen point, for shots and for playing it alone. The sim runs here, in the page, before the
// valley is written, so the cards are printed with this village's own numbers. Parts of a spec are joined
// with a plus:
//   season:<0-3>             the season it is dealt for, spring to winter (the next one of its kind)
//   round:<2-4>              played on to that round, by whoever plays the other hand
//   cards:<card>,...         these cards in the deal, the first four of them in the first seat's hand
//   laid:<card>,<card>       no draft: these two are the season
//   day:<1-6>, hour:<0-23>   and it is that day of it, at that hour
//   pair                     with a partner who has sat here before, in the Ledger's lens, and is away
import {
  createTickCtx,
  DAYS_PER_SEASON,
  openDraft,
  runTick,
  type SeatId,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  undertake,
  type WorldState,
} from '@qoti/sim';
import { undertakingById } from '@qoti/content';
import { choose } from '../../../../packages/sim/src/systems/hand/draft';
import { ruleOf } from '../../../../packages/sim/src/systems/hand/rules';

const dayOf = (s: WorldState): number => Math.floor((s.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
const tickOf = (day: number, hour: number): number =>
  day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;

function runTo(state: WorldState, tick: number): void {
  const ctx = createTickCtx(state);
  while (state.tick < tick) {
    runTick(state, ctx);
    ctx.events.length = 0;
  }
}

/** Puts these cards in the deal, in the first hand as far as they go, for the ones the seed dealt there. */
function dealt(state: WorldState, ids: readonly string[]): void {
  const d = state.hand.draft;
  if (!d) return;
  for (const [i, id] of ids.entries()) {
    const def = undertakingById.get(id);
    const asked = def && ruleOf(id)?.ask(state, def);
    if (!asked || d.dealt.some((c) => c.card === id)) continue;
    const side = i < 4 ? 0 : 1;
    const out = d.hands[side][i % 4]!;
    d.hands[side][i % 4] = id;
    d.dealt = [...d.dealt.filter((c) => c.card !== out), { card: id, ...asked }].sort((a, b) =>
      a.card < b.card ? -1 : 1,
    );
  }
  d.picked = [null, null];
}

export function handFixture(state: WorldState, spec: string): void {
  const parts = spec.split(/[ +]/);
  const arg = (name: string): string | undefined =>
    parts.find((p) => p.startsWith(`${name}:`))?.slice(name.length + 1);
  const seats: readonly [SeatId, string, number, 'hearth' | 'ledger'][] = [
    [0, 'Ada', 0xd9822b, 'hearth'],
    [1, 'Bo', 0x3f7fb5, 'ledger'],
  ];
  for (const [seat, name, color, lens] of parts.includes('pair') ? seats : seats.slice(0, 1))
    if (!state.seats.some((s) => s.seat === seat))
      state.seats.push({ seat, name, color, lens, lastSeenTick: state.tick });

  const kind = Number(arg('season') ?? 1);
  let index = Math.floor(dayOf(state) / DAYS_PER_SEASON) + 1;
  while (index % 4 !== kind % 4) index++;
  const first = index * DAYS_PER_SEASON;
  // The calendar turned on to the eve of the season, and the season begun as the sim begins it.
  state.tick = tickOf(first - 1, 22);
  const laid = arg('laid')?.split(',');
  if (laid) {
    state.table.opened = state.table.opened.filter(([id]) => id !== 'hand');
    runTo(state, tickOf(first, 6) + 2);
    undertake(state, createTickCtx(state), laid);
    state.table.opened.push(['hand', first]);
    runTo(state, tickOf(first + Number(arg('day') ?? 1) - 1, Number(arg('hour') ?? 7)) + 2);
    return;
  }
  if (!state.table.opened.some(([id]) => id === 'hand')) state.table.opened.push(['hand', first]);
  runTo(state, tickOf(first, 6) + 2);
  const ctx = createTickCtx(state);
  if (!state.hand.draft) openDraft(state, ctx);
  const cards = arg('cards');
  if (cards) dealt(state, cards.split(','));
  const round = Number(arg('round') ?? 1);
  for (let n = 0; n < 12 && state.hand.draft && state.hand.draft.round < round; n++) {
    const d = state.hand.draft;
    for (const side of [0, 1] as const) {
      const who = d.sits[side];
      if (who !== -1 && d.picked[side] === null && state.hand.draft === d)
        choose(state, ctx, who, d.hands[side][n % d.hands[side].length]!);
    }
  }
}
