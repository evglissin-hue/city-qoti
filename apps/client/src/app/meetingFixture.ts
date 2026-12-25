// Debug only (`?debug&fixture=grown&meeting=<spec>`): the grown village with the town meeting at a chosen
// point, for shots and for playing it alone. The sim runs here, in the page, before the valley is
// written, so the briefs hold this village's own numbers. Parts of a spec are joined with a plus:
//   up                       a petition on the board, the hall not open yet
//   open                     the hall open, at three in the afternoon
//   on:<day>, at:<hour>      played on to the morning of that day first, and to that hour last
//   pair                     with a partner who has sat here before, in the Ledger's lens, and is away
//   is:<petition>            that petition, rather than the season's own choice
//   settled:<custom>,...     these customs settled already ("settled:0" every petition's first side, "settled:1"
//                            its second)
import { customById, petitions } from '@qoti/content';
import {
  runTick,
  createTickCtx,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type WorldState,
} from '@qoti/sim';
import { petitioners } from '../../../../packages/sim/src/systems/meeting/choose';
import { spotWords } from '../../../../packages/sim/src/systems/meeting/facts';
import { fellLaneTree } from '../../../../packages/sim/src/systems/meeting/spots';
import { readTown, spotFor } from '../../../../packages/sim/src/systems/meeting/town';

const dayOf = (s: WorldState): number => Math.floor((s.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

/** Runs the sim on to `hour`:00 of a day. */
function runTo(state: WorldState, day: number, hour: number): void {
  const to = day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
  const ctx = createTickCtx(state);
  while (state.tick < to) {
    runTick(state, ctx);
    ctx.events.length = 0;
  }
}

/** Settles a custom as a meeting would have, some seasons ago, by people who would have asked for it. */
function settle(state: WorldState, id: string): void {
  const c = customById.get(id);
  if (!c || state.meeting.heard.includes(c.petition.id)) return;
  const t = readTown(state);
  const spot = spotFor(t, c.petition) ?? undefined;
  const pair = petitioners(t, c.petition, spot)?.people;
  if (!pair) return;
  const [by, against] = c.side === 0 ? pair : [pair[1], pair[0]];
  state.meeting.settled.push({
    id,
    petition: c.petition.id,
    day: Math.max(0, dayOf(state) - 6 * (petitions.length - state.meeting.settled.length)),
    by: `${by.given} ${by.family}`,
    against: `${against.given} ${against.family}`,
    people: [by.id, against.id],
    seats: state.seats.map((s) => s.seat),
    words: spotWords(t, spot),
    ...(spot && { tile: spot.tile }),
  });
  state.meeting.heard = [...state.meeting.heard, c.petition.id].sort();
  if (id === 'lane-widened' && spot) fellLaneTree(state, createTickCtx(state), spot.tile);
}

export function meetingFixture(state: WorldState, spec: string): void {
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
  const on = arg('on');
  if (on) runTo(state, Number(on), START_HOUR);
  const settled = arg('settled');
  if (settled === '0' || settled === '1')
    for (const p of petitions) settle(state, p.sides[Number(settled) as 0 | 1].custom);
  else for (const id of settled?.split(',') ?? []) settle(state, id);
  const at = arg('at');
  if (!parts.includes('up') && !parts.includes('open')) {
    if (at) runTo(state, dayOf(state), Number(at));
    return;
  }
  const only = arg('is');
  if (only) state.meeting.heard = petitions.map((p) => p.id).filter((id) => id !== only);
  state.table.opened = [['meeting', 0]];
  const day = dayOf(state) + 1;
  runTo(state, day, parts.includes('open') ? 15 : 8);
  if (only) state.meeting.heard = state.meeting.settled.map((s) => s.petition).sort();
  if (at) runTo(state, day, Number(at));
}
