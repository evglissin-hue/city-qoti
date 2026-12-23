// Who else is about on an evening walk (docs/spec/23-two-at-the-table.md, 3): children who come out as you
// pass their gate and run along for a while, a dog that does the same, and on a lap of honor a whole street
// at its doors with a light. For the eye alone: they are real people of the town, but only ones the sim has
// indoors just then, and it never hears of it. Where they are comes of the way, the day and the step the
// walk is at, so both screens see the same children.
import type { Walk } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { hash2 } from './coords';
import { homeDoors, standable, type HomeDoor } from './doingPoses';
import { dogOf } from './layers/pets';
import { BABY_DAYS } from './moments';
import type { OnPath, StrollPath } from './strollPath';

/** Somebody to be drawn this frame. */
export interface Company {
  /** A resident. */
  id: number;
  x: number;
  z: number;
  heading: number;
  walking: boolean;
  running: boolean;
  /** 0 to 1 through a wave, or -1. */
  wave: number;
  /** How much of them is there. */
  shown: number;
  /** Holding a light. */
  lit: boolean;
}

interface Child {
  id: number;
  door: { x: number; z: number };
  /** The steps of the walk they come out at and are left behind at. */
  from: number;
  to: number;
  /**
   * They have seen you coming, and run down the street from this step of it (their own gate) to meet you,
   * and are home when you come to it. Else they come out as you go by, and go some of the way with you.
   */
  gate?: number;
  /** Where they keep to: off the middle of the way and ahead of the two of you (tiles). */
  side: number;
  lead: number;
}

export interface CompanyPlan {
  children: Child[];
  dog: { household: number; from: number; to: number; side: number } | null;
  /** On a lap of honor: who stands at which door, and the step that is nearest to it. */
  doors: { id: number; at: number; x: number; z: number; heading: number }[];
}

export const NOBODY: CompanyPlan = { children: [], dog: null, doors: [] };

/** How near the way a door is for its children to hear you, and for its people to come out to you (tiles). */
const GATE = 6.5;
const DOORWAY = 5.5;
/** Steps that children run along for at the most and the least, and a dog. */
const ALONG = 15;
const LEAST = 8;
const TROT = 24;
/** Nobody joins you near the end: that is for the two of you. */
const LAST = 3;
/** Steps before you are at their gate that children see you coming, and how many they run to your one. */
const SIGHT = 15;
const RUN = 2.3;
/** Children are called in at this hour. */
const BEDTIME = 20;
/** Steps it takes them to catch you up from the gate. */
const CATCH_UP = 3;
/** People in a street at the most. */
const DOORS = 40;

const spot: OnPath = { x: 0, z: 0, heading: 0 };

/** The step of a way that is nearest to a door, and how far off it is. */
function nearest(path: StrollPath, x: number, z: number): { at: number; off: number } {
  let at = 0;
  let off = Infinity;
  for (let i = 0; i <= path.end; i++) {
    const p = path.at(i, spot);
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < off) {
      off = d;
      at = i;
    }
  }
  return { at, off };
}

/** Whether somebody could go along `side` tiles off the middle for a stretch without walking through a wall. */
function clear(m: Mirror, path: StrollPath, from: number, to: number, side: number): boolean {
  for (let s = from; s <= to; s += 0.5) {
    const p = path.beside(s, side, spot);
    if (!standable(m, p.x, p.z)) return false;
  }
  return true;
}

/**
 * Who will be about on a walk. `outdoors` are the residents the sim has out of doors; `hourAt` gives the hour
 * the walk is at a step.
 */
export function planCompany(
  m: Mirror,
  w: Pick<Walk, 'day' | 'lap'>,
  path: StrollPath,
  outdoors: ReadonlySet<number>,
  hourAt: (step: number) => number,
): CompanyPlan {
  const plan: CompanyPlan = { children: [], dog: null, doors: [] };
  const homes = homeDoors(m)
    .map((h) => ({ h, ...nearest(path, h.x, h.z) }))
    .filter((h) => h.off <= DOORWAY);
  const wet = m.weather.value?.today === 'rain' || m.weather.value?.today === 'storm';
  const members = (h: HomeDoor) =>
    [...(m.households.get(h.household)?.members ?? [])]
      .sort((a, b) => a - b)
      .flatMap((id) => m.residents.get(id) ?? [])
      .filter((r) => !outdoors.has(r.id));

  // One lot of children, from one door: the first in the evening's own order that has any.
  const gates = homes
    .filter((h) => h.off <= GATE && hourAt(h.at) < BEDTIME)
    .sort((a, b) => hash2(a.h.household, w.day, 91) - hash2(b.h.household, w.day, 91));
  for (const g of gates) {
    const kids = members(g.h).filter(
      (r) => r.stage === 'child' && (r.bornDay === undefined || w.day - r.bornDay >= BABY_DAYS),
    );
    if (kids.length === 0) continue;
    // Out as you go by, where there is street enough left; else down the street to meet you.
    const off = Math.max(0, g.at - 2);
    const along = Math.min(off + ALONG, path.end - LAST);
    const meets = along - off < LEAST || (g.at >= SIGHT && hash2(g.h.household, w.day, 7) < 0.5);
    if (meets && g.at < LEAST) continue;
    const from = meets ? Math.max(0, g.at - SIGHT) : off;
    const to = meets ? g.at - 1 : along;
    const own = hash2(g.h.household, w.day, 17) < 0.5 ? -1 : 1;
    const first = meets ? from + 4 : from + CATCH_UP;
    const last = meets ? g.at : to + 2;
    const side = [own * 0.58, own * -0.58, own * 0.3].find((x) => clear(m, path, first, last, x));
    if (side === undefined) continue;
    const door = { x: g.h.x + g.h.fx * 0.35, z: g.h.z + g.h.fz * 0.35 };
    for (const [i, r] of kids.slice(0, 2).entries())
      plan.children.push({
        id: r.id,
        door: { x: door.x + i * 0.22 * g.h.fz, z: door.z - i * 0.22 * g.h.fx },
        from: from + i * 0.5,
        to: to + i * 0.4,
        ...(meets && { gate: g.at }),
        side: i === 0 ? side : side * 0.42,
        lead: i === 0 ? 0.7 : 1.3,
      });
    break;
  }

  // A dog, which does not care for the rain.
  if (!wet) {
    const kept = homes
      .filter((h) => h.off <= GATE && h.at + LEAST <= path.end && dogOf(h.h.household) !== null)
      .sort((a, b) => hash2(a.h.household, w.day, 37) - hash2(b.h.household, w.day, 37))[0];
    if (kept) {
      const from = Math.max(0, kept.at - 1.5);
      plan.dog = {
        household: kept.h.household,
        from,
        to: Math.min(path.end - 2, from + TROT),
        side: hash2(kept.h.household, w.day, 5) < 0.5 ? -1 : 1,
      };
    }
  }

  if (w.lap)
    for (const h of homes.slice(0, DOORS)) {
      const who = members(h.h).find((r) => r.stage !== 'child');
      if (!who) continue;
      // A step out from the door, towards where you will pass.
      const x = h.h.x + h.h.fx * 0.42 + h.h.fz * 0.16;
      const z = h.h.z + h.h.fz * 0.42 - h.h.fx * 0.16;
      if (!standable(m, x, z)) continue;
      const p = path.at(h.at, spot);
      plan.doors.push({ id: who.id, at: h.at, x, z, heading: Math.atan2(p.x - x, p.z - z) });
    }
  return plan;
}

const ease = (u: number): number => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};

/** Steps ahead at which people on their doorsteps can be seen, and after which nobody looks back. */
const SEEN = 15;
const GONE = 5;
/** Steps a wave takes. */
const WAVE = 1.7;

/** Where a child is while they keep you company: ahead of you and to one side, never for long in one place. */
function beside(c: Child, path: StrollPath, step: number, ahead?: number): OnPath {
  return path.beside(
    ahead ?? step + c.lead + 0.2 * Math.sin(step * 0.8 + c.id),
    c.side + 0.06 * Math.sin(step * 1.25 + c.id * 2),
    { x: 0, z: 0, heading: 0 },
  );
}

function childAt(c: Child, path: StrollPath, step: number, going: boolean): Company {
  const near = beside(c, path, Math.min(step, c.to));
  const since = step - c.from;
  const over = step - c.to;
  let { x, z, heading } = near;
  let running = false;
  let walking = going && over <= 0;
  // Down the street to meet you: they are where they have run to, till that is where you are.
  const run = c.gate === undefined ? -Infinity : c.gate - RUN * since;
  if (run > step + c.lead + 0.2 * Math.sin(step * 0.8 + c.id)) {
    const on = beside(c, path, step, run);
    const k = ease(since / 1.4);
    x = c.door.x + (on.x - c.door.x) * k;
    z = c.door.z + (on.z - c.door.z) * k;
    heading = k < 0.6 ? Math.atan2(on.x - c.door.x, on.z - c.door.z) : on.heading + Math.PI;
    running = true;
  } else if (c.gate === undefined && since < CATCH_UP) {
    const k = ease(since / CATCH_UP);
    x = c.door.x + (near.x - c.door.x) * k;
    z = c.door.z + (near.z - c.door.z) * k;
    if (going) heading = Math.atan2(near.x - c.door.x, near.z - c.door.z);
    running = true;
  } else if (over > 0) {
    // As far as they are let: they turn round, on their own step if it is by, and see you off.
    if (c.gate !== undefined) {
      const k = ease(over / 1.6);
      x += (c.door.x - x) * k;
      z += (c.door.z - z) * k;
      walking = going && k < 1;
      if (walking) heading = Math.atan2(c.door.x - near.x, c.door.z - near.z);
    }
    if (!walking) {
      const you = path.at(step, spot);
      heading = Math.atan2(you.x - x, you.z - z);
    }
  }
  const t = over - (c.gate === undefined ? 0.2 : 1.7);
  return {
    id: c.id,
    x,
    z,
    heading,
    walking,
    running,
    wave: t > 0 && t < WAVE ? t / WAVE : -1,
    shown: Math.min(1, since * 3 + 0.2, (c.to + GONE - step) * 2),
    lit: false,
  };
}

/** Everybody of a plan, where they are at a step of the walk. `going` is false while it stands still. */
export function placeCompany(
  plan: CompanyPlan,
  path: StrollPath,
  step: number,
  going: boolean,
  out: Company[] = [],
): Company[] {
  out.length = 0;
  for (const c of plan.children)
    if (step >= c.from && step <= c.to + GONE) out.push(childAt(c, path, step, going));
  for (const d of plan.doors) {
    const off = d.at - step;
    if (off > SEEN || off < -GONE) continue;
    // A wave as you come up and another as you go by, each house in its own time.
    const t = step - d.at + 3.4 + hash2(d.id, 3, 7) * 1.2;
    const again = t - WAVE - 1.1;
    out.push({
      id: d.id,
      x: d.x,
      z: d.z,
      heading: d.heading,
      walking: false,
      running: false,
      wave: t > 0 && t < WAVE ? t / WAVE : again > 0 && again < WAVE ? again / WAVE : -1,
      shown: Math.min(1, (SEEN - off) * 1.5, (GONE + off) * 1.5),
      lit: true,
    });
  }
  return out;
}

/** Where a dog that has fallen in is to keep: by your knee and a little ahead, or null when it is at home. */
export function dogWith(plan: CompanyPlan, path: StrollPath, step: number, household: number): OnPath | null {
  const d = plan.dog;
  if (!d || d.household !== household || step < d.from || step > d.to) return null;
  return path.beside(step + 0.95, d.side * 0.5, { x: 0, z: 0, heading: 0 });
}

/** The residents out of doors in a frame of the sim's (`AGENT_STRIDE` numbers a row, the id first). */
export function outOfDoors(rows: Float32Array, stride: number): Set<number> {
  const out = new Set<number>();
  for (let o = 0; o + stride <= rows.length; o += stride) out.add(rows[o]!);
  return out;
}

/** A plan without somebody who has gone out by themselves since. */
export function without(plan: CompanyPlan, outdoors: ReadonlySet<number>): CompanyPlan {
  const children = plan.children.filter((c) => !outdoors.has(c.id));
  const doors = plan.doors.filter((d) => !outdoors.has(d.id));
  return children.length === plan.children.length && doors.length === plan.doors.length
    ? plan
    : { ...plan, children, doors };
}
