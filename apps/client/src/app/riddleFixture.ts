// Debug only (`?debug&fixture=grown&riddle=<spec>`): the grown village with a riddle at a chosen point, for
// shots and for playing it alone. The sim runs here, in the page, before the valley is written, so every
// clue is about this village and was dealt on its own morning. Parts of a spec are joined with a plus:
//   open                     its question up, on the first morning, nothing found
//   day:<n>, at:<hour>       played on to that morning of it, and to that hour
//   is:<riddle>              that riddle, rather than the season's own choice
//   why:<reason>             somebody that reason is true of
//   pair, away               with a partner in the Ledger's lens, here or not
//   books                    the other way about: the Ledger's lens, and its half of the clues, are yours
//   found[:<n>]              the clues dealt so far picked up (the first n of each half)
//   named, told, kept        the right one asked, and what came of it
//   asked:<n>                n of the wrong ones asked, on days before
//   night[:<hour>]           the last night of the days asked for really walked, to that hour of it
//   stopped                  the clock stopped, so that what was asked for is what is seen
import { content, riddles } from '@qoti/content';
import {
  createTickCtx,
  DAYS_PER_SEASON,
  runTick,
  type SeatId,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type WorldState,
} from '@qoti/sim';
import { deal, layAnswer, nameThem, open, pick } from '../../../../packages/sim/src/systems/riddle/course';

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

/** Candles and bread for the riddles that want them, in a town saved with none. */
function stockFor(state: WorldState, id: string | undefined): void {
  if (id !== 'every-third-night' && id !== 'the-loaf-that-walks') return;
  const store = state.buildings.find((b) => b.def === 'storehouse' && b.stage === 'built' && b.rt)?.rt?.store;
  if (store) for (const good of ['candles', 'bread']) store[content.goodIndex.get(good)!] = 12;
}

export function riddleFixture(state: WorldState, spec: string): void {
  const parts = spec.split(/[ +]/);
  const has = (name: string): boolean => parts.some((p) => p === name || p.startsWith(`${name}:`));
  if (has('stopped')) state.time.desired = [0, 0];
  const arg = (name: string): string | undefined =>
    parts.find((p) => p.startsWith(`${name}:`))?.slice(name.length + 1);
  if (has('pair') || has('away'))
    for (const [seat, name, color, lens] of [
      [0, 'Ada', 0xd9822b, has('books') ? 'ledger' : 'hearth'],
      [1, 'Bo', 0x3f7fb5, has('books') ? 'hearth' : 'ledger'],
    ] as const)
      if (!state.seats.some((s) => s.seat === seat))
        state.seats.push({ seat, name, color, lens, lastSeenTick: state.tick });
  state.table.opened = [...state.table.opened.filter(([f]) => f !== 'riddle'), ['riddle', 0]];
  // The evening before a season's first morning, without playing the days up to it.
  let day = dayOf(state);
  while (day % DAYS_PER_SEASON !== DAYS_PER_SEASON - 1) day += 1;
  state.tick = tickOf(day, 21);
  stockFor(state, arg('is'));
  const why = arg('why');
  const id = arg('is');
  let picked = false;
  for (let d = 0; d < (why ? 60 : 1) && !picked; d++) {
    state.riddle.now = null;
    picked =
      pick(state, day, id) && (!why || (state.riddle.now as { reason?: string } | null)?.reason === why);
    if (!picked && why) state.seed = `${state.seed}+`;
  }
  const now = state.riddle.now;
  if (!now)
    return console.warn(`nobody in this town for ${id ?? 'a riddle'}${why ? ` because of ${why}` : ''}`);
  const on = Number(arg('day') ?? 1);
  const at = Number(arg('at') ?? 9);
  // The nights before the last are only written down; the last is really walked, when it is asked for.
  const nightHour = arg('night');
  const lived = nightHour === undefined ? -1 : on - 1;
  for (let n = 0; n < on; n++) {
    if (!now.nights.includes(day + n)) continue;
    if (n === lived) {
      state.tick = tickOf(day + n, 22);
      runTo(state, tickOf(day + n + 1, Number(nightHour) || 4));
      if (now.opened < 0 && now.been.some((b) => b.did >= 0))
        state.tick = Math.max(state.tick, tickOf(day + 1, 6));
      break;
    }
    const at4 = tickOf(day + n + 1, 4);
    now.been.push({
      night: day + n,
      out: at4 - 80,
      did: at4,
      home: at4 + 80,
      ...(now.id === 'the-loaf-that-walks' && { left: at4 + 40 }),
    });
    state.tick = tickOf(day + n + 1, 6);
    if (now.opened < 0) open(state, createTickCtx(state), day + n + 1);
    else deal(state, createTickCtx(state), day + n + 1);
  }
  if (lived >= 0 && now.opened < 0) open(state, createTickCtx(state), dayOf(state));
  if (lived < 0) state.tick = Math.max(state.tick, tickOf(day + on, at));
  const ctx = createTickCtx(state);
  if (has('found')) {
    const most = Number(arg('found') ?? 9);
    const seen = { numbers: 0, sights: 0 };
    for (const c of now.clues)
      if (c.text && c.from <= dayOf(state) && seen[c.half] < most) {
        seen[c.half] += 1;
        const seat = (now.halves.find(([, half]) => half === c.half)?.[0] ?? 0) as SeatId;
        c.found = { seat, tick: state.tick };
      }
  }
  const wrong = Number(arg('asked') ?? 0);
  for (const [i, who] of now.suspects
    .filter((x) => x !== now.culprit)
    .slice(0, wrong)
    .entries()) {
    nameThem(state, ctx, 0, who);
    now.asked[now.asked.length - 1]!.day -= wrong - i;
  }
  if (has('named') || has('told') || has('kept')) nameThem(state, ctx, 0, now.culprit);
  if (has('told') || has('kept')) {
    const answer = has('told') ? 'tell' : 'keep';
    for (const s of state.seats) if (now.stage === 'named') layAnswer(state, ctx, s.seat, answer);
  }
  if (id && !riddles.some((r) => r.id === id)) console.warn(`no riddle called ${id}`);
}
