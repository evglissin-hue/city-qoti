// Village projects (P7I, docs/build/cycle-p7i-projects.md). project.start puts the site down as
// its building under construction, with the first stage's goods on its needs (no coins: materials
// only); project.workDay calls a work day once the stage's goods are in; project.cancel takes the
// site down and gives back everything delivered (as build.remove).
import { content } from '@qoti/content';
import { isInt } from '../rules/geometry';
import { canPlaceBuilding } from '../rules/building';
import { footprintTiles } from '../rules/footprint';
import { decorClosed } from '../rules/reach';
import { placedReaches } from '../rules/without';
import { wouldEnclose } from '../rules/wall';
import { insertBuilding } from '../state/place';
import { townReachesDoor } from '../state/reach';
import { worldIndex } from '../state/worldIndex';
import { chronicle } from '../systems/chronicle/api';
import { seatName } from '../systems/chronicle/text';
import { chargePlacement, matureTreesUnder } from '../systems/economy/api';
import { emitBuilding } from '../systems/economy/emit';
import { activeSite, materialsIn, projectDef, startBlocked, workDayFromNow } from '../systems/projects/api';
import { emitProject, pieceName } from '../systems/projects/index';
import { remove } from './build';
import type { HandlerFor } from './util';

const ROTS = [0, 1, 2, 3];

export const start: HandlerFor<'project.start'> = {
  type: 'project.start',
  validate(state, _seat, cmd) {
    if (typeof cmd.def !== 'string' || !isInt(cmd.x) || !isInt(cmd.z) || !ROTS.includes(cmd.rot))
      return 'INVALID';
    const blocked = startBlocked(state, cmd.def);
    if (blocked) return blocked;
    const def = content.buildingById.get(projectDef(cmd.def)!.building)!;
    const result = canPlaceBuilding(worldIndex(state).reader, def, cmd.x, cmd.z, cmd.rot);
    if (!result.ok) return result.reason ?? 'INVALID';
    if (!townReachesDoor(state, { def: def.id, x: cmd.x, z: cmd.z, rot: cmd.rot })) return 'CUT_OFF';
    if (
      !placedReaches(
        worldIndex(state).reader,
        state.buildings,
        def.id,
        cmd.x,
        cmd.z,
        cmd.rot,
        decorClosed(state.decor),
      )
    )
      return 'CUT_OFF';
    const feet: [number, number, string][] = footprintTiles(def, cmd.x, cmd.z, cmd.rot).map(([x, z]) => [
      x,
      z,
      def.id,
    ]);
    if (
      wouldEnclose(
        worldIndex(state).reader,
        feet,
        state.buildings,
        state.meta.valleyGate,
        decorClosed(state.decor),
      ).length > 0
    )
      return 'CUT_OFF';
    return null;
  },
  apply(state, seat, cmd, ctx) {
    const project = projectDef(cmd.def)!;
    const def = content.buildingById.get(project.building)!;
    const placement = canPlaceBuilding(worldIndex(state).reader, def, cmd.x, cmd.z, cmd.rot);
    const trees = matureTreesUnder(state, def, cmd.x, cmd.z, cmd.rot);
    const b = insertBuilding(state, ctx, def, cmd.x, cmd.z, cmd.rot, seat, {
      foundation: placement.foundation,
    });
    // The first stage's goods only, no work for builders (systems/projects/api.ts).
    const c = b.rt!.construction!;
    c.needs.fill(0);
    c.delivered.fill(0);
    c.work = 0;
    c.workDone = 0;
    for (const [good, qty] of project.stages[0]!.goods) {
      const g = content.goodIndex.get(good);
      if (g !== undefined) c.needs[g]! += qty;
    }
    // Fields under it go, and cleared trees become timber toward the stage (no coins: no cost).
    chargePlacement(state, ctx, b, def, trees);
    // The site went out with the def's empty needs: send it again with the stage's.
    emitBuilding(state, ctx, b);
    state.projects.active = {
      def: project.id,
      siteId: b.id,
      startedBy: seat,
      startedTick: state.tick,
      stage: 0,
      workDay: -1,
      calledBy: -1,
      volunteers: [],
    };
    chronicle(state, ctx, 'project-started', {
      text: [
        ['project', pieceName(project.id)],
        ['credit', seatName(state, seat)],
      ],
      refs: [b.id],
      seats: [seat],
    });
    emitProject(state, ctx);
  },
};

export const workDay: HandlerFor<'project.workDay'> = {
  type: 'project.workDay',
  validate(state) {
    const p = state.projects.active;
    const site = activeSite(state);
    if (!p || !site) return 'NOT_FOUND';
    if (p.workDay >= 0) return 'TOO_MANY';
    return materialsIn(site) ? null : 'NOT_READY';
  },
  apply(state, seat, _cmd, ctx) {
    const p = state.projects.active!;
    p.workDay = workDayFromNow(state);
    p.calledBy = seat;
    emitProject(state, ctx);
  },
};

export const cancel: HandlerFor<'project.cancel'> = {
  type: 'project.cancel',
  validate(state) {
    return state.projects.active ? null : 'NOT_FOUND';
  },
  apply(state, seat, _cmd, ctx) {
    const p = state.projects.active!;
    state.projects.active = null;
    if (state.buildings.some((b) => b.id === p.siteId))
      remove.apply(state, seat, { t: 'build.remove', ids: [p.siteId] }, ctx);
    chronicle(state, ctx, 'project-cancelled', {
      text: [
        ['project', pieceName(p.def)],
        ['credit', seatName(state, seat)],
      ],
      seats: [seat],
    });
    emitProject(state, ctx);
  },
};
