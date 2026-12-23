// The evening walk (docs/spec/23-two-at-the-table.md, 3). Twice a second or so it looks at the walk that is
// out: whether they have come to the end of the way, whether somebody has gone, whether the way still goes
// where it went, whether it is a night to be out in; and it sees to what lies ahead to be noticed. Between
// walks it looks in on what was noticed last time. Where the two of you are is never written down: it is the
// way and the tick (./pace.ts).
import { WALK } from '@qoti/content';
import { TICKS_PER_HOUR } from '../../constants';
import type { System, Walk, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { dayIndex } from '../economy/time';
import { keepBeside } from './companion';
import { changed, lastTick, mendWay, over, sitDown } from './course';
import { badNight, hourToSetOff, tickAt } from './hours';
import { introduceWalk } from './letter';
import { mindNoticed, pointOut } from './noticed';
import { walkArrives, walkStep } from './pace';
import { sightsAlong } from './sights';

/** Ticks between the system's looks, and between those at what was noticed. */
const EVERY = 10;
const MIND = TICKS_PER_HOUR / 4;

/** Seats that have been gone too long to be on it still. */
function dropGone(state: WorldState, w: Walk): boolean {
  const before = w.walkers.length;
  w.walkers = w.walkers.filter((x) => {
    if (state.time.connected.includes(x.seat)) return true;
    const seen = state.seats.find((s) => s.seat === x.seat)?.lastSeenTick ?? 0;
    return state.tick - seen < WALK.dropped;
  });
  return w.walkers.length !== before;
}

/** What lies well ahead is looked at again: people sit down, get up and shut their doors as you walk. */
function lookAhead(state: WorldState, w: Walk): boolean {
  const from = Math.floor(walkStep(w, state.tick)) + WALK.ahead;
  if (from >= w.way.length - 1) return false;
  const kept = w.sights.filter((s) => s.at < from);
  const next = sightsAlong(state, w.way, from, kept);
  const same =
    next.length === w.sights.length &&
    next.every((s, i) => s.kind === w.sights[i]!.kind && s.tile === w.sights[i]!.tile);
  if (same) return false;
  w.sights = next;
  return true;
}

export const walk: System = {
  id: 'walk',
  order: 53,
  every: EVERY,
  offset: 0,
  tick(state, ctx) {
    // The clock has moved on by one already when this comes round.
    let moved = state.tick % MIND < EVERY && mindNoticed(state, ctx);
    const four = state.tick - tickAt(dayIndex(state.tick), WALK.layHour);
    if (four >= 0 && four < EVERY && isStandard(state)) introduceWalk(state, ctx);
    const w = state.walk.now;
    if (w?.stage === 'way') {
      // The evening went by without it: the way is taken up, and nobody minds.
      if (w.day !== dayIndex(state.tick) || hourToSetOff(state) === 'late') {
        state.walk.now = null;
        moved = true;
      }
    } else if (w && isStandard(state)) {
      const bad = badNight(state);
      if (bad) return over(state, ctx, bad);
      if (dropGone(state, w)) moved = true;
      if (w.walkers.length === 0) return over(state, ctx, 'home');
      if (state.tick >= lastTick(w)) return over(state, ctx, 'nine');
      if (w.stage === 'out') {
        if (mendWay(state, w)) moved = true;
        if (state.tick >= walkArrives(w)) {
          sitDown(w);
          moved = true;
        }
      }
      keepBeside(state, w);
      if (pointOut(state, w)) moved = true;
      if (w.stage === 'out' && (state.tick - w.since) % WALK.refresh < EVERY && lookAhead(state, w))
        moved = true;
    }
    if (moved) changed(state, ctx);
  },
};
