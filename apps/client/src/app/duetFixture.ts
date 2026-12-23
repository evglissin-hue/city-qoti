// Debug only (`?debug&fixture=grown&duet=<spec>`): the grown village with the moment of something that takes
// two come, for shots and for playing it alone. The sim runs here, in the page, before the valley is written.
// Parts of a spec are joined with a plus:
//   frame                    a project's frame on the ground, two ropes on a peg beside it
//   sign, barn, bandstand, beacon   which project it is (the sign when none is named)
//   at:<hour>                at that hour of the day after (ten when none is named)
//   pair                     with a partner who has sat here before and is away
//   done                     and done: its plate is up
import { content, FRAME_RAISING } from '@qoti/content';
import {
  applyTurn,
  createTickCtx,
  runTick,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type Command,
  type WorldState,
} from '@qoti/sim';
import { lookForMoments } from '../../../../packages/sim/src/systems/duets/index';
import { finish } from '../../../../packages/sim/src/systems/duets/course';

const PROJECTS: Record<string, string> = {
  barn: 'barn-raising',
  bandstand: 'bandstand',
  beacon: 'beacon',
  sign: 'village-sign',
};

const dayOf = (s: WorldState): number => Math.floor((s.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

function send(state: WorldState, cmd: Command): string | undefined {
  const ctx = createTickCtx(state);
  applyTurn(state, { t: state.lastTurn + 1, cmds: [{ seat: 0, seq: 1, cmd }] }, ctx);
  const e = ctx.events.find((ev) => ev.e === 'command.rejected');
  return e && e.e === 'command.rejected' ? e.reason : undefined;
}

/** Runs the sim on to `hour`:00 of a day. */
function runTo(state: WorldState, day: number, hour: number): void {
  const to = day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
  const ctx = createTickCtx(state);
  while (state.tick < to) {
    runTick(state, ctx);
    ctx.events.length = 0;
  }
}

/** A project started where there is room for it round the hall, with its frame's timber all on the ground. */
function frameOnTheGround(state: WorldState, def: string): void {
  if (def !== 'village-sign' && !state.projects.done.some((d) => d.def === 'village-sign'))
    state.projects.done.push({ def: 'village-sign', siteId: 0, tick: 0 });
  const hall = state.buildings.find((b) => b.def === 'town-hall') ?? state.buildings[0]!;
  let open: { x: number; z: number; rot: 0 | 1 | 2 | 3 } | null = null;
  // The nearest site with elbow room in front of it.
  for (let r = 6; r < 26 && !open; r++)
    for (let k = 0; k < r * 8 && !open; k++) {
      const side = Math.floor(k / (r * 2));
      const i = (k % (r * 2)) - r;
      const [x, z] = [
        [hall.x + i, hall.z - r],
        [hall.x + r, hall.z + i],
        [hall.x - i, hall.z + r],
        [hall.x - r, hall.z - i],
      ][side] as [number, number];
      let clear = true;
      for (let dz = -3; dz < 7 && clear; dz++)
        for (let dx = -3; dx < 7 && clear; dx++) {
          const t = (z + dz) * 192 + x + dx;
          clear = state.map.occupant[t] === 0 && state.map.water[t] === 0 && state.map.tree[t] === 0;
        }
      if (!clear) continue;
      for (const rot of [0, 1, 2, 3] as const)
        if (send(state, { t: 'project.start', def, x, z, rot }) === undefined) {
          open = { x, z, rot };
          break;
        }
    }
  if (!open) throw new Error(`No room for ${def}`);
  const p = state.projects.active!;
  p.stage = FRAME_RAISING.find(([id]) => id === def)![1];
  const site = state.buildings.find((b) => b.id === p.siteId)!;
  const c = site.rt!.construction!;
  c.needs.fill(0);
  for (const s of content.projectById.get(def)!.stages.slice(0, p.stage + 1))
    for (const [good, n] of s.goods) c.delivered[content.goodIndex.get(good)!]! += n;
}

export function duetFixture(state: WorldState, spec: string): void {
  const parts = spec.split(/[ +]/);
  const arg = (name: string): string | undefined =>
    parts.find((p) => p.startsWith(`${name}:`))?.slice(name.length + 1);
  const seats: readonly [0 | 1, string, number, 'hearth' | 'ledger'][] = [
    [0, 'Ada', 0xd9822b, 'hearth'],
    [1, 'Bo', 0x3f7fb5, 'ledger'],
  ];
  for (const [seat, name, color, lens] of parts.includes('pair') ? seats : seats.slice(0, 1))
    if (!state.seats.some((s) => s.seat === seat))
      state.seats.push({ seat, name, color, lens, lastSeenTick: state.tick });
  state.guide.over = true;
  const hour = Number(arg('at') ?? 10);
  runTo(state, dayOf(state) + 1, Math.floor(hour));
  if (parts.includes('frame'))
    frameOnTheGround(state, PROJECTS[parts.find((p) => PROJECTS[p])!] ?? 'village-sign');
  const ctx = createTickCtx(state);
  lookForMoments(state, ctx);
  if (!parts.includes('done')) return;
  for (const [act] of [...state.duets.ready]) {
    state.time.connected = state.seats.map((s) => s.seat);
    send(state, { t: 'duet.begin', act, helper: true });
    const d = state.duets.now;
    if (!d) continue;
    if (parts.includes('pair')) {
      d.hands = [0, 1];
      d.helper = 0;
    }
    d.beat = d.beats;
    finish(state, ctx, d);
  }
  state.time.connected = [];
}
