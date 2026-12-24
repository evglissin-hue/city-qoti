// The evening walk seen from the table (docs/spec/23-two-at-the-table.md, 3): whether there is one to go on
// tonight, what the one key does about it, and the way while it is being laid. The key goes out by the way
// that is laid or the usual one, comes along with whoever is out already, and before five takes up the
// lantern to lay a way. Everything here asks the sim's own hours, so it never offers what would be refused.
import { signal } from '@preact/signals';
import { WALK } from '@qoti/content';
import { calendar, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, type Walk } from '@qoti/sim';
import type { Session } from '../../app/session';
import { myWalk } from '../../app/stroll';
import type { CameraView } from '../../input/camera';
import { WAY_TOOL } from '../../input/stroll';

/** The lantern has been taken up on this screen: the way is being laid. */
export const layingWay = signal(false);

let before: CameraView | null = null;
let stopWatching: (() => void) | null = null;

const dayOf = (tick: number): number => Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

const minuteOfDay = (tick: number): number => {
  const { hour, minute } = calendar(tick);
  return hour * 60 + minute;
};

/** What of an evening it is: too early for a walk, time to lay a way, time to go, or too late. */
export type EveningHour = 'day' | 'lay' | 'go' | 'late';

export function eveningHour(tick: number): EveningHour {
  const m = minuteOfDay(tick);
  if (m < WALK.layHour * 60) return 'day';
  if (m < WALK.fromHour * 60) return 'lay';
  return m < WALK.lastOff[0] * 60 + WALK.lastOff[1] ? 'go' : 'late';
}

/** A storm is over the valley, or raiders are in it. */
export function badNightNow(session: Session): boolean {
  const m = session.mirror;
  return m.weather.value?.today === 'storm' || m.raid.value !== null;
}

/** The walk somebody else is out on, while this seat is at home. */
export function walkWithout(session: Session): Walk | null {
  const w = session.mirror.walk.value?.now ?? null;
  return w && w.stage !== 'way' && !myWalk(session) ? w : null;
}

/**
 * No card has ever lain on this table: the first days guide is still out. What the two of you noticed on a
 * walk is the next morning's card, and there would be no card to put it on.
 */
export function noCardYet(session: Session): boolean {
  return (session.mirror.table.value?.day ?? -1) < 0;
}

/**
 * There is a walk to go on, or to lay a way for: a standard valley with a card on its table, of an evening,
 * not yet walked tonight.
 */
export function walkTonight(session: Session): boolean {
  const m = session.mirror;
  if (m.settings.value.mode !== 'standard' || noCardYet(session)) return false;
  if (badNightNow(session) || myWalk(session)) return false;
  const hour = eveningHour(m.tick.value);
  if (hour !== 'lay' && hour !== 'go') return false;
  const last = m.walk.value?.last;
  return walkWithout(session) !== null || !last || last.day !== dayOf(m.tick.value);
}

/** Takes up the lantern: the view eases up to have the town in it, and a click puts the way by there. */
export function openWay(session: Session): void {
  if (layingWay.value) return;
  const r = session.renderer;
  const m = session.mirror;
  session.ui.panel.value = null;
  session.ui.selection.value = null;
  layingWay.value = true;
  if (r) {
    before = r.rig.saveView();
    const way = m.walk.value?.now?.way ?? m.walk.value?.last?.way ?? [];
    const mid = middleOf(way) ?? townMiddle(session);
    if (mid) r.rig.focus(mid.x, mid.z, Math.max(46, Math.min(84, mid.across * 1.5)), WAY_PITCH);
  }
  if (!m.walk.value?.now?.points.length) session.submit({ t: 'walk.usual' });
  session.tools?.select(WAY_TOOL);
  // Another tool in the hand puts the lantern down.
  stopWatching =
    session.tools?.active.subscribe((id) => {
      if (id !== WAY_TOOL && layingWay.peek()) closeWay(session, false);
    }) ?? null;
}

/** Radians of tilt the view takes to look at the town: from well up, as over a table. */
const WAY_PITCH = 0.92;

/** Puts the lantern down; `back` has the view go back to where it was. */
export function closeWay(session: Session, back = true): void {
  if (!layingWay.value) return;
  layingWay.value = false;
  stopWatching?.();
  stopWatching = null;
  if (session.tools?.active.value === WAY_TOOL) session.tools.select('inspect');
  const v = before;
  before = null;
  if (back && v) session.renderer?.rig.focus(v.x, v.z, v.distance, v.pitch);
}

function middleOf(way: readonly number[]): { x: number; z: number; across: number } | null {
  if (way.length === 0) return null;
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const t of way) {
    const x = t % 192;
    const z = Math.floor(t / 192);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  return { x: (x0 + x1 + 1) / 2, z: (z0 + z1 + 1) / 2, across: Math.max(x1 - x0, z1 - z0) };
}

function townMiddle(session: Session): { x: number; z: number; across: number } | null {
  const hall = [...session.mirror.buildings.values()].find((b) => b.def === 'town-hall');
  return hall ? { x: hall.x + 1, z: hall.z + 1, across: 40 } : null;
}

/** What the key does now, or null when it is no hour for it. */
export type WalkDeed = 'join' | 'off' | 'lay';

export function walkDeed(session: Session): WalkDeed | null {
  if (!walkTonight(session)) return null;
  if (walkWithout(session)) return 'join';
  return eveningHour(session.mirror.tick.value) === 'go' ? 'off' : 'lay';
}

function speedOf(session: Session): number {
  return session.mirror.seats.value.find((s) => s.seat === session.seat)?.desiredSpeed ?? 1;
}

/**
 * The walk's key, from the table: along with whoever is out, out by the way that is laid (the clock is
 * started if this seat had it stopped: one does not go for a walk in a stopped town), or up with the
 * lantern to lay one. False when it is no hour for it, so that the key is nobody's.
 */
export function walkKey(session: Session): boolean {
  const deed = walkDeed(session);
  if (!deed) return false;
  if (deed === 'lay') {
    if (layingWay.value) closeWay(session);
    else openWay(session);
    return true;
  }
  closeWay(session, false);
  if (speedOf(session) === 0) session.setSpeed(1);
  session.submit(deed === 'join' ? { t: 'walk.join' } : { t: 'walk.setOff' });
  return true;
}
