// Debug only (`?debug&fixture=grown&project=<spec>`, P7I): the grown village with a Village project
// already under way, for shots of its stages. The sim runs here, in the page, before the valley is
// written, so the first frame shows the site as it stands then. Specs:
//   sign:piles0 | sign:piles1 | sign:piles2   the village sign with that stage's goods all in
//   sign:work1                                the sign, noon on the work day of its second stage
//   sign:done                                 the finished sign
//   all                                       the sign, the great barn, the bandstand and the beacon, finished
// Pieces are put up through `project.start` like a player's, then finished at once (no goods, no days)
// where a spec says "done"; the days of a real project run only where a spec names a stage.
import { content } from '@qoti/content';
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
import { advanceStage } from '../../../../packages/sim/src/systems/projects/index';
import { materialsIn } from '../../../../packages/sim/src/systems/projects/api';

const day = (state: WorldState): number =>
  Math.floor((state.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
const hour = (state: WorldState): number =>
  Math.floor(((state.tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) / TICKS_PER_HOUR);

function send(state: WorldState, cmd: Command, seat: 0 | 1 = 0): string | undefined {
  const ctx = createTickCtx(state);
  applyTurn(state, { t: state.lastTurn + 1, cmds: [{ seat, seq: 1, cmd }] }, ctx);
  const e = ctx.events.find((ev) => ev.e === 'command.rejected');
  return e && e.e === 'command.rejected' ? e.reason : undefined;
}

function runUntil(state: WorldState, done: () => boolean, max: number): void {
  for (let i = 0; i < max && !done(); i++) runTick(state, createTickCtx(state));
}

function runTo(state: WorldState, d: number, h: number): void {
  runUntil(state, () => day(state) > d || (day(state) === d && hour(state) >= h), TICKS_PER_DAY * 20);
}

function stock(state: WorldState, n: number): void {
  const store = state.buildings.find((b) => b.def === 'storehouse' && b.stage === 'built' && b.rt);
  if (!store?.rt) return;
  for (const g of ['stone', 'timber', 'brick', 'firewood']) {
    const i = content.goodIndex.get(g)!;
    store.rt.store[i] = (store.rt.store[i] ?? 0) + n;
  }
}

/** The tiles on the square ring `r` out from (cx, cz), walked round from the `side`th quarter. */
function ring(cx: number, cz: number, r: number, side: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = -r; i < r; i++) out.push([cx + i, cz - r]);
  for (let i = -r; i < r; i++) out.push([cx + r, cz + i]);
  for (let i = r; i > -r; i--) out.push([cx + i, cz + r]);
  for (let i = r; i > -r; i--) out.push([cx - r, cz + i]);
  const shift = (side * r) % out.length;
  return [...out.slice(shift), ...out.slice(0, shift)];
}

/** Starts the piece at the first spot ringing the town hall, `from` tiles out or further, where it fits. */
function startAt(state: WorldState, def: string, from: number, side: number): void {
  const hall = state.buildings.find((b) => b.def === 'town-hall') ?? state.buildings[0]!;
  for (let r = from; r < from + 20; r++)
    for (const [x, z] of ring(hall.x, hall.z, r, side))
      for (const rot of [0, 1, 2, 3] as const)
        if (send(state, { t: 'project.start', def, x, z, rot }) === undefined) return;
  throw new Error(`No room for ${def}`);
}

/** Starts a piece and finishes it at once (its stages skipped), as a finished project. */
function finishAtOnce(state: WorldState, def: string, from: number, side: number): void {
  startAt(state, def, from, side);
  const p = state.projects.active!;
  const site = state.buildings.find((b) => b.id === p.siteId)!;
  p.stage = content.projectById.get(def)!.stages.length - 1;
  advanceStage(state, createTickCtx(state), site, 0);
}

function stageGoodsIn(state: WorldState): boolean {
  const site = state.buildings.find((b) => b.id === state.projects.active?.siteId);
  return !!site && materialsIn(site);
}

/** One stage's work: goods in, a work day called, and its 16:00 passed. */
function finishStage(state: WorldState): void {
  runUntil(state, () => stageGoodsIn(state), TICKS_PER_DAY * 4);
  if (send(state, { t: 'project.workDay' }) !== undefined) return;
  const d = state.projects.active!.workDay;
  runTo(state, d, 17);
}

export function projectFixture(state: WorldState, spec: string): void {
  if (spec === 'all') {
    for (const [def, from, side] of [
      ['village-sign', 11, 3],
      ['bandstand', 11, 5],
      ['barn-raising', 4, 1],
      ['beacon', 11, 7],
    ] as const)
      try {
        finishAtOnce(state, def, from, side);
      } catch {
        // A piece with no room in this town goes without (the great barn wants a road at its door).
      }
    return;
  }
  const [, what] = spec.split(':');
  stock(state, 300);
  startAt(state, 'village-sign', 11, 3);
  const m = /^(piles|work)(\d)$/.exec(what ?? '');
  if (what === 'done') {
    for (let s = 0; s < 3; s++) finishStage(state);
    return;
  }
  if (!m) return;
  const stage = Number(m[2]);
  for (let s = 0; s < stage; s++) finishStage(state);
  runUntil(state, () => stageGoodsIn(state), TICKS_PER_DAY * 4);
  if (m[1] === 'work' && send(state, { t: 'project.workDay' }) === undefined)
    runTo(state, state.projects.active!.workDay, 12);
}
