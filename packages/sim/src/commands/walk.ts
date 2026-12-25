// The evening walk (docs/spec/23-two-at-the-table.md, 3): laying the way, setting off, coming along, going
// home, noticing. Either seat does any of them; what comes of it is in systems/walk/course.ts.
import { MAP_SIZE } from '../constants';
import type { RejectReason, WorldState } from '../contracts';
import { WALK } from '@qoti/content';
import { isInt } from '../rules/geometry';
import {
  changed,
  goHome,
  joinIn,
  lay,
  layUsual,
  setOff as begin,
  unlay,
  walkOut,
  withPoint,
} from '../systems/walk/course';
import { badNight, hourToSetOff, layingHour } from '../systems/walk/hours';
import { isNoticed, noticedBy, noticeSight, sightNear } from '../systems/walk/noticed';
import { usualWay } from '../systems/walk/way';
import type { HandlerFor } from './util';

/** The way may be laid or changed now. */
function laying(state: WorldState): RejectReason | null {
  if (walkOut(state)) return 'NOT_ALLOWED';
  return layingHour(state) ? null : 'NOT_YET';
}

export const point: HandlerFor<'walk.point'> = {
  type: 'walk.point',
  validate(state, _seat, cmd) {
    if (!isInt(cmd.x) || !isInt(cmd.z)) return 'INVALID';
    if (cmd.x < 0 || cmd.z < 0 || cmd.x >= MAP_SIZE || cmd.z >= MAP_SIZE) return 'OUT_OF_BOUNDS';
    const no = laying(state);
    if (no) return no;
    const next = withPoint(state, cmd.x, cmd.z);
    return typeof next === 'string' ? next : null;
  },
  apply(state, seat, cmd, ctx) {
    const next = withPoint(state, cmd.x, cmd.z);
    if (typeof next === 'string') return;
    lay(state, [...(state.walk.now?.points ?? []), { tile: next.tile, seat }], next.way);
    changed(state, ctx);
  },
};

export const unpoint: HandlerFor<'walk.unpoint'> = {
  type: 'walk.unpoint',
  validate(state) {
    if (!state.walk.now || walkOut(state)) return 'NOT_FOUND';
    return state.walk.now.points.length > 0 ? null : 'NOT_FOUND';
  },
  apply(state, _seat, _cmd, ctx) {
    unlay(state);
    changed(state, ctx);
  },
};

export const usual: HandlerFor<'walk.usual'> = {
  type: 'walk.usual',
  validate(state) {
    return laying(state) ?? (usualWay(state) ? null : 'NO_WAY');
  },
  apply(state, seat, _cmd, ctx) {
    layUsual(state, seat);
    changed(state, ctx);
  },
};

export const setOff: HandlerFor<'walk.setOff'> = {
  type: 'walk.setOff',
  validate(state) {
    // Out already: whoever pressed a moment later comes along.
    if (walkOut(state)) return null;
    if (badNight(state)) return 'NOT_TONIGHT';
    const hour = hourToSetOff(state);
    if (hour) return hour === 'early' ? 'NOT_YET' : 'TOO_LATE';
    if ((state.walk.now?.way.length ?? 0) > 1) return null;
    return usualWay(state) ? null : 'NO_WAY';
  },
  apply(state, seat, _cmd, ctx) {
    if (walkOut(state)) joinIn(state, seat);
    else {
      if ((state.walk.now?.way.length ?? 0) < 2) layUsual(state, seat);
      begin(state, seat);
    }
    changed(state, ctx);
  },
};

export const join: HandlerFor<'walk.join'> = {
  type: 'walk.join',
  validate(state, seat) {
    const w = state.walk.now;
    if (!w) return 'NOT_FOUND';
    return w.walkers.some((x) => x.seat === seat) ? 'ALREADY_SET' : null;
  },
  apply(state, seat, _cmd, ctx) {
    joinIn(state, seat);
    changed(state, ctx);
  },
};

export const leave: HandlerFor<'walk.leave'> = {
  type: 'walk.leave',
  validate(state, seat) {
    return state.walk.now?.walkers.some((x) => x.seat === seat) ? null : 'NOT_FOUND';
  },
  apply(state, seat, _cmd, ctx) {
    goHome(state, ctx, seat);
  },
};

export const notice: HandlerFor<'walk.notice'> = {
  type: 'walk.notice',
  validate(state, seat, cmd) {
    if (typeof cmd.kind !== 'string' || !isInt(cmd.tile)) return 'INVALID';
    const w = walkOut(state);
    if (!w || !w.walkers.some((x) => x.seat === seat)) return 'NOT_FOUND';
    const s = sightNear(state, w, cmd.kind, cmd.tile);
    if (!s || isNoticed(state, s)) return 'NOT_FOUND';
    return noticedBy(state, seat, w.day) >= WALK.each ? 'HAD_YOURS' : null;
  },
  apply(state, seat, cmd, ctx) {
    const w = walkOut(state)!;
    noticeSight(state, w, sightNear(state, w, cmd.kind, cmd.tile)!, seat);
    changed(state, ctx);
  },
};
