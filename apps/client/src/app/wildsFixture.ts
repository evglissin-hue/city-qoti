// Debug only (`?debug&fixture=grown&wilds=<spec>`): the grown village with the valley's turn at a chosen
// point, for shots and for playing it alone. The sim runs here, in the page, before the valley is written,
// so the river takes this village's own bank. Parts of a spec are joined with a plus:
//   turns:<turn>,...         these moves, wherever this valley has the best ground for them (else the year's own)
//   regard:<n>,<n>,<n>       how the river, the wood and the hill stand with the town
//   told | night | morning   the second of autumn at eight, the third of winter at ten at night, the fourth at eight
//   made                     made here and now, whatever the time of year, with the calendar left alone
//   on:<day>, at:<hour>      that many days after the point above, and at that hour
//   years:<n>                so many winters of it gone by already
//   deeds:<deed>*<n>,...     what the town did this year
//   path                     with a walk laid into the wood and another along a slope, that nobody takes
//   pair                     with a partner who has sat here before, in the Ledger's lens, and is away
import { WILD_POWERS, wildTurnById } from '@qoti/content';
import {
  createTickCtx,
  runTick,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type WildMove,
  type WorldState,
} from '@qoti/sim';
import { deed } from '../../../../packages/sim/src/systems/wilds/deeds';
import {
  dueOn,
  foretell,
  groundFor,
  moveOf,
  toldOn,
  yearOf,
} from '../../../../packages/sim/src/systems/wilds/foretell';
import { readLand } from '../../../../packages/sim/src/systems/wilds/land';
import { makeMove, thaw } from '../../../../packages/sim/src/systems/wilds/night';
import { idlePath } from '../../../../packages/sim/test/wilds/path';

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

/** These moves on the best ground for them, foretold on a day of a year. */
function told(state: WorldState, ids: readonly string[], year: number): WildMove[] {
  const out: WildMove[] = [];
  for (const id of ids) {
    const def = wildTurnById.get(id);
    const g = def && groundFor(readLand(state), def, year, out);
    if (g) out.push(moveOf(state, def, g, toldOn(year), dueOn(year)));
  }
  return out.sort((a, b) => WILD_POWERS.indexOf(a.power) - WILD_POWERS.indexOf(b.power));
}

export function wildsFixture(state: WorldState, spec: string): void {
  const parts = spec.split(/[ +]/);
  const arg = (name: string): string | undefined =>
    parts.find((p) => p.startsWith(`${name}:`))?.slice(name.length + 1);
  if (parts.includes('pair'))
    for (const [seat, name, color, lens] of [
      [0, 'Ada', 0xd9822b, 'hearth'],
      [1, 'Bo', 0x3f7fb5, 'ledger'],
    ] as const)
      if (!state.seats.some((s) => s.seat === seat))
        state.seats.push({ seat, name, color, lens, lastSeenTick: state.tick });
  const w = state.wilds;
  const ids = arg('turns')?.split(',');
  const regard = arg('regard')?.split(',').map(Number);
  if (regard?.length === 3) w.regard = [regard[0]!, regard[1]!, regard[2]!];
  for (const d of arg('deeds')?.split(',') ?? []) {
    const [id, n] = d.split('*');
    deed(state, id!, Number(n ?? 1));
  }
  const ctx = createTickCtx(state);
  if (parts.includes('path')) for (const where of ['wood', 'slope'] as const) idlePath(state, ctx, where);
  const years = Number(arg('years') ?? 0);
  let year = yearOf(dayOf(state));
  for (let k = 0; k < years; k++, year++) {
    state.tick = tickOf(toldOn(year), 6);
    foretell(state);
    for (const m of w.moves) makeMove(state, ctx, m);
    thaw(state);
  }
  if (parts.includes('made')) {
    if (ids) w.moves = told(state, ids, yearOf(dayOf(state)));
    else foretell(state);
    for (const m of w.moves) makeMove(state, ctx, m);
    return;
  }
  // The next autumn that has not begun, or this one's own winter.
  if (toldOn(year) <= dayOf(state)) year++;
  const later = Number(arg('on') ?? 0);
  const at = arg('at');
  const point = parts.includes('night') ? 'night' : parts.includes('morning') ? 'morning' : 'told';
  state.tick = tickOf(toldOn(year) - 1, 23);
  if (ids) {
    runTo(state, tickOf(toldOn(year), 7));
    w.moves = told(state, ids, year);
  } else runTo(state, tickOf(toldOn(year), 7));
  if (point === 'told') {
    runTo(state, tickOf(toldOn(year) + later, Number(at ?? 8)) + 2);
    return;
  }
  // Winter as winter begins it, and the town let run through the night or up to it.
  state.tick = tickOf(dueOn(year) - 3, 23);
  runTo(state, tickOf(dueOn(year) - 3, 23) + 2 * TICKS_PER_HOUR);
  state.tick = Math.max(state.tick, tickOf(dueOn(year) - 1, 12));
  const day = dueOn(year) + later - (point === 'night' ? 1 : 0);
  runTo(state, tickOf(day, Number(at ?? (point === 'night' ? 22 : 8))) + 2);
}
