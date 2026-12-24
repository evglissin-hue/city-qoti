// Debug only (`?debug&fixture=grown&duet=<spec>`): the grown village with the moment of something that takes
// two come, for shots and for playing it alone. The sim runs here, in the page, before the valley is written.
// Parts of a spec are joined with a plus:
//   frame                    a project's frame on the ground, two ropes on a peg beside it
//   sign, barn, bandstand, beacon   which project it is (the sign when none is named)
//   bells                    three bells down on the grass in a frame
//   lamps                    a lantern walk left dark, with a crock of tapers at each end of it
//   oak                      a hole on the green, and a young oak for it
//   at:<hour>                at that hour of the day after (one the act is open at, when none is named)
//   pair                     with a partner who has sat here before and is away
//   done                     and done: its plate is up
import { content, DUETS, duets, FRAME_RAISING } from '@qoti/content';
import {
  applyTurn,
  createTickCtx,
  facing,
  footprintSize,
  MAP_SIZE,
  runTick,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type Command,
  type Rot4,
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

/** The tiles a raising wants: the site itself, and the ground its haulers and their public stand on. */
function* stage(x: number, z: number, w: number, d: number, rot: Rot4): Generator<number> {
  const [dx, dz] = facing(rot);
  for (let k = -1; k < 6; k++)
    for (let i = -2; i < w + 2; i++) {
      // Along the front, and away from it.
      const fx = dx > 0 ? x + w - 1 + k : dx < 0 ? x - k : x + i;
      const fz = dz > 0 ? z + d - 1 + k : dz < 0 ? z - k : z + i;
      yield fz * MAP_SIZE + fx;
    }
}

/** Tiles round the hall a site is looked for in. */
const ROUND = 44;

/** A project started as near the hall as there is room for it, with its frame's timber all on the ground. */
function frameOnTheGround(state: WorldState, def: string): void {
  if (def !== 'village-sign' && !state.projects.done.some((d) => d.def === 'village-sign'))
    state.projects.done.push({ def: 'village-sign', siteId: 0, tick: 0 });
  const hall = state.buildings.find((b) => b.def === 'town-hall') ?? state.buildings[0]!;
  const building = content.buildingById.get(content.projectById.get(def)!.building)!;
  const tries: { x: number; z: number; rot: Rot4; far: number }[] = [];
  for (let z = hall.z - ROUND; z < hall.z + ROUND; z++)
    for (let x = hall.x - ROUND; x < hall.x + ROUND; x++)
      for (const rot of [0, 1, 2, 3] as const) {
        const [w, d] = footprintSize(building, rot);
        // A road across the front of it is as good to stand on as any grass.
        const free = [...stage(x, z, w, d, rot)].every(
          (t) => state.map.occupant[t] === 0 && state.map.water[t] === 0,
        );
        if (free) tries.push({ x, z, rot, far: Math.hypot(x - hall.x, z - hall.z) });
      }
  tries.sort((a, b) => a.far - b.far);
  const open = tries.find(
    ({ x, z, rot }) => send(state, { t: 'project.start', def, x, z, rot }) === undefined,
  );
  if (!open) throw new Error(`No room for ${def}`);
  // Nobody raises a frame with a birch in the way.
  const [w, d] = footprintSize(building, open.rot);
  for (const t of stage(open.x, open.z, w, d, open.rot)) state.map.tree[t] = 0;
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
  const act = duets.find((d) => parts.includes(d.id));
  const hour = Number(arg('at') ?? (act ? Math.min(act.hours[0] + 2, act.hours[1] - 1) : 10));
  runTo(state, dayOf(state) + 1, Math.floor(hour));
  if (parts.includes('frame'))
    frameOnTheGround(state, PROJECTS[parts.find((p) => PROJECTS[p])!] ?? 'village-sign');
  const ctx = createTickCtx(state);
  // Whatever else the town is ready for can wait: this is a picture of one of them.
  state.duets.ready = [];
  for (let i = 0; i < duets.length && !state.duets.ready.some((r) => r[0] === act?.id); i++) {
    lookForMoments(state, ctx);
    for (const r of state.duets.ready) if (r[0] !== act?.id) r[1] -= DUETS.apart;
  }
  state.duets.ready = state.duets.ready.filter((r) => r[0] === act?.id);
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
