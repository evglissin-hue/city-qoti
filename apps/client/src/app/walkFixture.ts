// Debug only (`?debug&fixture=grown&walk=<spec>`): the grown village with an evening walk at a chosen
// point, for shots and for playing it alone. The sim runs here, in the page, before the valley is written,
// so everything along the way is as it would be. Parts of a spec are joined with a plus:
//   at:<hour>          the hour it sets off (parts of one allowed; 17.1 when left out)
//   steps:<n>          walked on this many steps of the way
//   sat                walked to the end of it, and sat down
//   way                the usual way laid, and not set off on
//   pair               with a partner beside you (their seat was there a moment ago)
//   away               with a partner who has sat here before and is away
//   on:<day>           played on to that day first (a day index), at speed
//   season:<0..3>      the same, to the second day of that season
//   storm, rain        that weather, on the evening
//   noticed:<n>        the first n things along the way noticed already, turn about
//   lap                everything noticed last time put right: a lap of honor
//   to:<x>,<z>         a point of a way of one's own, any number of them, instead of the usual one
import {
  applyTurn,
  createTickCtx,
  runTick,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  walkArrives,
  type Command,
  type SeatId,
  type WorldState,
} from '@qoti/sim';

const dayOf = (s: WorldState): number => Math.floor((s.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

/** Runs the sim on to an hour of a day. */
function runTo(state: WorldState, day: number, hour: number): void {
  const to = Math.round(day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR);
  const ctx = createTickCtx(state);
  while (state.tick < to) {
    runTick(state, ctx);
    ctx.events.length = 0;
  }
}

function ticks(state: WorldState, n: number): void {
  const ctx = createTickCtx(state);
  for (let i = 0; i < n; i++) {
    runTick(state, ctx);
    ctx.events.length = 0;
  }
}

function send(state: WorldState, cmd: Command, seat: SeatId = 0): void {
  const ctx = createTickCtx(state);
  const desired = state.time.desired;
  state.time.desired = [0, 0, 0, 0];
  applyTurn(state, { t: state.lastTurn + 1, cmds: [{ seat, seq: 1, cmd }] }, ctx);
  state.time.desired = desired;
  const no = ctx.events.find((e) => e.e === 'command.rejected');
  if (no) console.warn(`walk fixture: ${cmd.t} was refused`, no);
}

export function walkFixture(state: WorldState, spec: string): void {
  const parts = spec.split(/[ +]/);
  const args = (name: string): string[] =>
    parts.filter((p) => p.startsWith(`${name}:`)).map((p) => p.slice(name.length + 1));
  const num = (name: string): number | undefined => {
    const v = args(name)[0];
    return v === undefined ? undefined : Number(v);
  };
  const has = (name: string): boolean => parts.includes(name);
  const hour = num('at') ?? 17.1;
  const season = num('season');
  const today = dayOf(state);
  let day = num('on') ?? today;
  if (season !== undefined) {
    // The second day of the next season of that kind.
    day = Math.floor(today / 24) * 24 + season * 6 + 1;
    while (day < today) day += 24;
  }
  if (day === today && state.tick >= day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR) day++;
  for (const [seat, name, color, lens] of [
    [0, 'Ada', 0xd9822b, 'hearth'],
    ...(has('pair') || has('away') ? ([[1, 'Bo', 0x3f7fb5, 'ledger']] as const) : []),
  ] as const)
    if (!state.seats.some((s) => s.seat === seat))
      state.seats.push({ seat, name, color, lens, lastSeenTick: state.tick });
  state.guide.over = true;
  state.time.connected = has('pair') ? [0, 1] : [0];
  runTo(state, day, 16.4);
  for (const w of ['storm', 'rain', 'clear', 'snow'] as const) if (has(w)) state.weather.today = w;
  const points = args('to').map((p) => p.split(',').map(Number) as [number, number]);
  for (const [i, [x, z]] of points.entries())
    send(state, { t: 'walk.point', x, z }, has('pair') && i % 2 ? 1 : 0);
  if (points.length === 0) send(state, { t: 'walk.usual' });
  if (has('way')) {
    runTo(state, day, hour);
    return;
  }
  runTo(state, day, hour);
  if (has('lap') && state.walk.noticed.length === 0) {
    const who = state.residents.filter((r) => r.stage !== 'child').slice(0, 3);
    state.walk.noticed = who.map((r, i) => ({
      id: state.walk.next++,
      kind: 'dark',
      lane: 'hearth',
      tile: r.tile,
      at: 1,
      subject: `tile:${r.tile}`,
      text: 'There was no light here.',
      closes: 'A lantern.',
      who: r.id,
      by: i % 2 ? 1 : 0,
      day: day - 1,
      from: 1,
      done: { day, by: [0] },
    }));
  }
  if (has('pair')) send(state, { t: 'walk.join' }, 1);
  send(state, { t: 'walk.setOff' });
  const w = state.walk.now;
  if (!w) return;
  // A pair's second seat is not really there: keep it in while the sim runs here.
  const pace = (walkArrives(w) - w.since) / Math.max(1, w.way.length - 1);
  if (has('sat')) ticks(state, walkArrives(w) - state.tick + 20);
  else ticks(state, Math.max(0, w.since - state.tick + Math.round((num('steps') ?? 0) * pace)));
  const now = state.walk.now;
  const n = num('noticed') ?? 0;
  if (now)
    for (const [i, s] of now.sights.slice(0, n).entries())
      state.walk.noticed.push({
        ...s,
        id: state.walk.next++,
        by: has('pair') && i % 2 ? 1 : i % 3 === 2 && now.companion !== undefined ? -1 : 0,
        day: now.day,
        from: state.nextId,
      });
  for (const s of state.seats) s.lastSeenTick = state.tick;
}
