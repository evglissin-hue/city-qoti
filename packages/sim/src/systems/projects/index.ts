// Village projects (P7I, docs/build/cycle-p7i-projects.md): the hourly pass. At 09:00 on a called
// work day the volunteers turn out (or, in a storm, the day moves to the next fair one); at 16:00
// the hands that came are counted toward the stage, and a stage with enough is done: the next
// stage's goods go on the site's needs, or, after the last, the piece is finished. A site removed
// by hand ends the project (build.remove has already given its materials back).
import { content } from '@qoti/content';
import { MAP_SIZE, TICKS_PER_HOUR } from '../../constants';
import type { Building, System, TickCtx, WorldState } from '../../contracts';
import { footprintSize } from '../../rules/footprint';
import { projectView } from '../../view/community';
import { chronicle } from '../chronicle/api';
import { numberWord, seatName } from '../chronicle/text';
import { finish } from '../construction';
import { dayIndex, hourOf } from '../economy/time';
import { emitBuilding } from '../economy/emit';
import { defOf } from '../logistics/stores';
import { doorTile } from '../movement/api';
import {
  activeSite,
  BARN_DANCE,
  barnDanceDay,
  greatBarn,
  handsSoFar,
  materialsIn,
  nextWorkDay,
  planVolunteers,
  projectDef,
  stageOf,
  WORK_FROM,
  WORK_TO,
} from './api';
import { isStandard } from '../../state/hamlet';
import { turnOutHour } from './turnout';

export const projects: System = {
  id: 'projects',
  order: 48,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    if (hourOf(state.tick) === BARN_DANCE.from && barnDanceDay(dayIndex(state.tick)))
      barnDanceBegins(state, ctx);
    // P12D: the turn-out's hour (its hands, its work, its view).
    turnOutHour(state, ctx);
    const p = state.projects.active;
    if (!p) return;
    const site = activeSite(state);
    if (!site || site.stage !== 'construction' || !site.rt?.construction) {
      endWithoutSite(state, ctx);
      return;
    }
    const today = dayIndex(state.tick);
    const hour = hourOf(state.tick);
    if (p.workDay >= 0 && p.workDay < today) {
      // A day that came and went without its pass (a save loaded past it): call it off quietly.
      p.workDay = -1;
      p.calledBy = -1;
      p.volunteers = [];
      emitProject(state, ctx);
    }
    // Ready to call: the view's `losing` (who would give up a day's hands) follows the town by the hour.
    if (p.workDay < 0 && materialsIn(site)) emitProject(state, ctx);
    if (p.workDay !== today) return;
    if (hour === WORK_FROM) turnOut(state, ctx, site, today);
    else if (hour === WORK_TO) countHands(state, ctx, site);
  },
};

export function emitProject(state: WorldState, ctx: TickCtx): void {
  ctx.events.push({ e: 'project.updated', p: projectView(state) });
}

/** The site's door as a map point, for notes. */
function at(site: Building): [number, number] {
  const door = doorTile(site);
  return [door % MAP_SIZE, Math.floor(door / MAP_SIZE)];
}

/** "the village sign": the piece, for the Chronicle and the notes. */
export function pieceName(defId: string): string {
  const def = projectDef(defId);
  const b = def ? content.buildingById.get(def.building) : undefined;
  return `the ${(b?.name ?? def?.name ?? 'project').toLowerCase()}`;
}

function turnOut(state: WorldState, ctx: TickCtx, site: Building, today: number): void {
  const p = state.projects.active!;
  const stage = stageOf(p);
  if (!stage) return;
  if (state.weather.today === 'storm') {
    p.workDay = nextWorkDay(today);
    p.volunteers = [];
    ctx.events.push({
      e: 'notify',
      kind: 'project',
      text: `A storm, so no work on ${pieceName(p.def)} today. The work day moves to the next fair one.`,
      at: at(site),
    });
    emitProject(state, ctx);
    return;
  }
  const plan = planVolunteers(state, stage, today);
  p.volunteers = plan.ids;
  const n = plan.ids.length;
  ctx.events.push({
    e: 'notify',
    kind: 'project',
    text:
      n === 0
        ? `Nobody turned out for ${pieceName(p.def)} today. Perhaps a happier week.`
        : `${capitalize(numberWord(n))} ${n === 1 ? 'volunteer' : 'volunteers'} turned out for ${pieceName(p.def)}: ${stage.name.toLowerCase()} today.`,
    at: at(site),
  });
  emitProject(state, ctx);
}

function countHands(state: WorldState, ctx: TickCtx, site: Building): void {
  const p = state.projects.active!;
  const stage = stageOf(p);
  if (!stage) return;
  const c = site.rt!.construction!;
  let came = 0;
  for (const id of p.volunteers) if (state.residents.some((r) => r.id === id)) came++;
  c.workDone = handsSoFar(site) + came;
  p.volunteers = [];
  p.workDay = -1;
  const caller = p.calledBy;
  p.calledBy = -1;
  if (c.workDone < stage.volunteers) {
    ctx.events.push({
      e: 'notify',
      kind: 'project',
      text: `Short-handed on ${pieceName(p.def)}: ${c.workDone} of the ${stage.volunteers} hands it needs. Their work stands; another day will finish it.`,
      at: at(site),
    });
    emitProject(state, ctx);
    return;
  }
  advanceStage(state, ctx, site, caller);
}

/** The stage is done: the next one's goods go on the site, or the piece is finished. */
export function advanceStage(state: WorldState, ctx: TickCtx, site: Building, caller: number): void {
  const p = state.projects.active!;
  const def = projectDef(p.def)!;
  const c = site.rt!.construction!;
  c.workDone = 0;
  p.stage++;
  const next = def.stages[p.stage];
  if (!next) {
    finishProject(state, ctx, site, caller);
    return;
  }
  for (const [good, qty] of next.goods) {
    const g = content.goodIndex.get(good);
    if (g !== undefined) c.needs[g]! += qty;
  }
  ctx.events.push({
    e: 'notify',
    kind: 'project',
    text: `${capitalize(def.stages[p.stage - 1]!.name)}: done. Next on ${pieceName(p.def)}, ${next.name.toLowerCase()}, once its materials are in.`,
    at: at(site),
  });
  emitBuilding(state, ctx, site);
  emitProject(state, ctx);
}

function finishProject(state: WorldState, ctx: TickCtx, site: Building, caller: number): void {
  const p = state.projects.active!;
  const def = projectDef(p.def)!;
  finish(state, ctx, site);
  for (const id of def.unlocks ?? []) {
    if (content.projectById.has(id) || state.hearth.unlocked.includes(id)) continue;
    state.hearth.unlocked.push(id);
  }
  const done = { def: p.def, siteId: site.id, tick: state.tick };
  state.projects.done.push(done);
  state.projects.active = null;
  const hands = def.stages.reduce((n, s) => n + s.volunteers, 0);
  const [w, d] = footprintSize(defOf(site)!, site.rot);
  const seats = caller >= 0 ? [caller as 0 | 1] : [p.startedBy];
  chronicle(state, ctx, 'project-done', {
    text: [
      ['project', pieceName(p.def)],
      ['hands', `${numberWord(hands)} pairs of hands`],
    ],
    refs: [site.id],
    seats,
    snapshot: { focus: [site.x + w / 2, site.z + d / 2], radius: 6 },
  });
  ctx.events.push({ e: 'project.done', d: { ...done } });
  emitProject(state, ctx);
}

/** The site went (removed by hand): the project ends; build.remove gave the materials back. */
function endWithoutSite(state: WorldState, ctx: TickCtx): void {
  const p = state.projects.active!;
  state.projects.active = null;
  chronicle(state, ctx, 'project-cancelled', {
    text: [
      ['project', pieceName(p.def)],
      ['credit', seatName(state, p.startedBy)],
    ],
    seats: [p.startedBy],
  });
  emitProject(state, ctx);
}

/** 19:00 on the barn dance's day: a line in the Chronicle and a note, if the barn stands. */
function barnDanceBegins(state: WorldState, ctx: TickCtx): void {
  const barn = greatBarn(state);
  if (!barn) return;
  chronicle(state, ctx, 'barn-dance', { text: [], refs: [barn.id] });
  ctx.events.push({
    e: 'notify',
    kind: 'project',
    text: 'The barn dance is on tonight. Somebody has found a fiddle, and somebody else is regretting it.',
    at: at(barn),
  });
}

function capitalize(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}
