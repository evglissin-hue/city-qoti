// P5G: the moments (render/moments.ts, momentPoses.ts, layers/moments.ts). Each starts from the
// Mirror's own record (a chronicle wedding, a baby's birth day, the calendar) at the right game hour
// and ends on time, plans the same for the same Mirror (both seats), stands nobody in a building and
// no prop off open ground, and ranks between the festival and a doing by the hour.
import { content } from '@qoti/content';
import {
  entranceTiles,
  footprintSize,
  MAP_SIZE,
  TICKS_PER_HOUR,
  type BuildingView,
  type ResidentView,
  type Rot4,
} from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { propsAt } from './layers/moments';
import { momentPoses, poseAt, rolesOf } from './momentPoses';
import {
  BABY_DAYS,
  dayOf,
  forceMoment,
  isBaby,
  momentPeople,
  momentsAt,
  propTile,
  resetMoments,
  SNOW_DAY,
  SUPPER_DAY,
  tickAt,
  walkable,
  type MomentPlan,
  type MomentReads,
} from './moments';
import { POSE_ORDER } from './poseProviders';

/** Year 2's day for a season (0 spring to 3 winter) and a day of it (1 to 6). */
const dayIn = (season: number, d: number): number => 24 + season * 6 + d - 1;

interface World extends MomentReads {
  buildings: Map<number, BuildingView>;
  residents: Map<number, ResidentView>;
  chronicle: { value: { id: number; tick: number; kind: string; refs: number[] }[] };
  weather: { value: { today: string } | null };
}

/** A small village: a road along z = 18, the hall north of it, three cottages and a farm with a field. */
function world(): World {
  const S = MAP_SIZE;
  const occ = new Int32Array(S * S);
  const road = new Uint8Array(S * S);
  const water = new Uint8Array(S * S);
  const field = new Int32Array(S * S);
  for (let x = 4; x <= 36; x++) road[18 * S + x] = 1;
  for (let z = 18; z <= 26; z++) road[z * S + 36] = 1;
  // A pond nobody walks into.
  for (let x = 14; x <= 16; x++) water[22 * S + x] = 1;
  const buildings = new Map<number, BuildingView>();
  const put = (id: number, def: string, x: number, z: number, rot: Rot4): void => {
    const b = {
      id,
      def,
      x,
      z,
      rot,
      builtBy: 0,
      handmade: false,
      stage: 'built',
      foundation: false,
    } as BuildingView;
    buildings.set(id, b);
    const [w, d] = footprintSize(content.buildingById.get(def)!, rot);
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) occ[(z + dz) * S + x + dx] = id;
    const { front } = entranceTiles(content.buildingById.get(def)!, x, z, rot);
    expect(road[front[1] * S + front[0]], `${def} ${id} faces the road`).toBe(1);
  };
  put(100, 'town-hall', 20, 14, 0);
  put(101, 'cottage', 6, 16, 0);
  put(102, 'cottage', 30, 16, 0);
  put(103, 'cottage', 12, 19, 2);
  put(104, 'cottage', 25, 19, 2);
  for (let z = 26; z <= 28; z++) for (let x = 22; x <= 28; x++) field[z * S + x] = 104;
  const today = dayIn(1, 3);
  const r = (
    id: number,
    stage: ResidentView['stage'],
    householdId: number,
    homeId: number,
    extra: Partial<ResidentView> = {},
  ): ResidentView =>
    ({
      id,
      given: `R${id}`,
      family: 'F',
      species: 'rabbit',
      stage,
      traits: [],
      householdId,
      homeId,
      jobId: 0,
      tier: 'basic',
      wishId: 0,
      moodBand: 'content',
      bond: 0,
      look: id * 7,
      flags: 0,
      ...extra,
    }) as ResidentView;
  const residents = new Map<number, ResidentView>();
  for (const v of [
    r(1, 'adult', 10, 101, { partner: 2 }),
    r(2, 'adult', 10, 101, { partner: 1 }),
    r(3, 'child', 11, 102, { bornDay: today - 200 }),
    r(4, 'child', 11, 102, { bornDay: today - 1 }),
    r(5, 'adult', 11, 102),
    r(6, 'adult', 11, 102),
    r(7, 'adult', 12, 103, { jobId: 104 }),
    r(8, 'adult', 12, 103),
    r(9, 'child', 12, 103, { bornDay: today - 300 }),
    r(11, 'elder', 13, 104),
  ])
    residents.set(v.id, v);
  return {
    buildings,
    residents,
    chronicle: { value: [] },
    weather: { value: { today: 'clear' } },
    patterns: new Map(),
    layers: { fieldOwner: field },
    occupant: (x, z) => occ[z * S + x] ?? 0,
    road: (x, z) => road[z * S + x] ?? 0,
    water: (x, z) => water[z * S + x] ?? 0,
    height: () => 0,
  };
}

/** Every staged spot in a plan over its hours, sampled every few ticks. */
function stagedSpots(
  plans: readonly MomentPlan[],
  t0: number,
  t1: number,
): { id: number; x: number; z: number; t: number }[] {
  const roles = rolesOf(plans);
  const out: { id: number; x: number; z: number; t: number }[] = [];
  for (let t = t0; t < t1; t += 7)
    for (const [id, list] of roles) {
      const p = poseAt(list, t, 0);
      if (p) out.push({ id, x: p.x, z: p.z, t });
    }
  return out;
}

afterEach(() => resetMoments());

describe('the wedding walk', () => {
  const T = tickAt(dayIn(1, 3), 18);
  const wed = (): World => {
    const w = world();
    w.chronicle.value = [{ id: 900, tick: T, kind: 'wedding', refs: [1, 2] }];
    return w;
  };

  it('starts at the chronicle entry, walks from the couple’s door to the hall and back, and ends on time', () => {
    const w = wed();
    expect(momentsAt(w, T - 1).filter((q) => q.kind === 'wedding')).toEqual([]);
    const p = momentsAt(w, T + 5).find((q) => q.kind === 'wedding');
    expect(p?.kind).toBe('wedding');
    if (p?.kind !== 'wedding') return;
    expect(p.path[0]).toEqual([7.5, 18.5]);
    expect(p.path[p.path.length - 1]).toEqual([22.5, 18.5]);
    expect(p.couple).toEqual([1, 2]);
    // Friends behind: no babies, no children.
    for (const id of p.guests) expect(w.residents.get(id)!.stage).not.toBe('child');
    const roles = rolesOf([p]);
    expect(poseAt(roles.get(1), p.from + 10, 0)).not.toBeNull();
    expect(poseAt(roles.get(1), p.to, 0)).toBeNull();
    // At the hall's door they pause, then they come home.
    const pause = poseAt(roles.get(1), p.from + p.outTicks + 5, 0)!;
    expect(Math.hypot(pause.x - p.door.x, pause.z - p.door.z)).toBeLessThan(1.2);
    const late = poseAt(roles.get(1), p.to - 1, 0)!;
    expect(Math.hypot(late.x - 7.5, late.z - 18.5)).toBeLessThan(0.5);
    // The arch stays up the rest of the day.
    expect(propsAt([p], p.to + 100)).toEqual([p.key]);
    expect(propsAt([p], p.dressedTo)).toEqual([]);
  });

  it('never stands anyone in a building or the pond', () => {
    const w = wed();
    const p = momentsAt(w, T + 5).find((q) => q.kind === 'wedding');
    const spots = stagedSpots([p!], p!.from, p!.to);
    expect(spots.length).toBeGreaterThan(50);
    for (const s of spots) expect(walkable(w, s.x, s.z), `${s.id} at ${s.x},${s.z} t${s.t}`).toBe(true);
  });

  it('plans the same for the same Mirror (both seats)', () => {
    const a = momentsAt(wed(), T + 5);
    resetMoments();
    const b = momentsAt(wed(), T + 5);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
});

describe('a new baby', () => {
  const day = dayIn(1, 3);

  it('dresses the house for three days from the birth, the cradle out by day in fine weather', () => {
    const w = world();
    const plans = momentsAt(w, tickAt(day, 11));
    const p = plans.find((q) => q.kind === 'baby');
    expect(p?.kind).toBe('baby');
    if (p?.kind !== 'baby') return;
    expect(p.home).toBe(102);
    expect(propsAt(plans, tickAt(day, 11))).toContain(`${p.key}:cradle`);
    expect(propsAt(plans, tickAt(day, 20))).toContain(p.key);
    expect(propsAt(plans, tickAt(day, 20))).not.toContain(`${p.key}:cradle`);
    expect(p.cradle, JSON.stringify(p.cradle)).not.toBeNull();
    expect(propTile(w, p.cradle!.x, p.cradle!.z), JSON.stringify(p.cradle)).toBe(true);
    // Born yesterday: the bunting comes down at midnight tomorrow (three days in all).
    resetMoments();
    expect(momentsAt(w, tickAt(day + 1, 23)).some((q) => q.kind === 'baby')).toBe(true);
    resetMoments();
    expect(momentsAt(w, tickAt(day + 1, 23) + 2 * TICKS_PER_HOUR).some((q) => q.kind === 'baby')).toBe(false);
  });

  it('keeps the cradle in when it rains, and the callers come by in their hour', () => {
    const w = world();
    w.weather = { value: { today: 'rain' } };
    const p = momentsAt(w, tickAt(day, 11)).find((q) => q.kind === 'baby');
    if (p?.kind !== 'baby') throw new Error('no baby');
    expect(p.cradle).toBeNull();
    expect(p.calls.length).toBeGreaterThan(0);
    const c = p.calls[0]!;
    const roles = rolesOf([p]);
    expect(poseAt(roles.get(c.id), c.from + 1, 0)).not.toBeNull();
    expect(poseAt(roles.get(c.id), c.to, 0)).toBeNull();
    for (const s of stagedSpots([p], p.from, p.to)) expect(walkable(w, s.x, s.z)).toBe(true);
  });
});

describe('the harvest supper', () => {
  it('lays long tables on open ground by the farm on its evening only, the farm’s family seated', () => {
    const w = world();
    expect(momentsAt(w, tickAt(dayIn(2, SUPPER_DAY - 1), 19)).some((q) => q.kind === 'supper')).toBe(false);
    resetMoments();
    const at = tickAt(dayIn(2, SUPPER_DAY), 19);
    const p = momentsAt(w, at).find((q) => q.kind === 'supper');
    if (p?.kind !== 'supper') throw new Error('no supper');
    const ids = p.seats.map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining([7, 8, 9]));
    for (const t of p.tables)
      for (let x = t.x - t.len / 2 - 0.1; x <= t.x + t.len / 2 + 0.1; x += 0.25)
        for (const z of [t.z - 0.3, t.z, t.z + 0.3]) expect(propTile(w, x, z), `${x},${z}`).toBe(true);
    const roles = rolesOf([p]);
    expect(poseAt(roles.get(7), p.seatFrom - 1, 0)).toBeNull();
    expect(poseAt(roles.get(7), at, 0)).not.toBeNull();
    expect(poseAt(roles.get(7), p.seatTo, 0)).toBeNull();
    expect(propsAt([p], tickAt(dayIn(2, SUPPER_DAY) + 1, 7))).toEqual([]);
  });
});

describe('the first snow', () => {
  it('brings the children out round a snowman on the first snow morning only', () => {
    const w = world();
    const day = dayIn(3, SNOW_DAY);
    const p = momentsAt(w, tickAt(day, 9)).find((q) => q.kind === 'snow');
    if (p?.kind !== 'snow') throw new Error('no snow');
    expect(p.snowmen.length).toBeGreaterThan(0);
    for (const s of p.snowmen) expect(propTile(w, s.x, s.z)).toBe(true);
    const kids = p.kids.map((k) => k.id);
    expect(kids).toEqual(expect.arrayContaining([3, 9]));
    expect(kids).not.toContain(4);
    const roles = rolesOf([p]);
    expect(poseAt(roles.get(3), tickAt(day, 9), 0)).not.toBeNull();
    expect(poseAt(roles.get(3), tickAt(day, 12), 0)).toBeNull();
    for (const s of stagedSpots([p], p.from, p.to)) expect(walkable(w, s.x, s.z)).toBe(true);
    // Two days later the snowmen still stand and the children are about their day.
    resetMoments();
    const later = momentsAt(w, tickAt(day + 2, 9));
    expect(propsAt(later, tickAt(day + 2, 9))).toHaveLength(1);
    expect(stagedSpots(later, tickAt(day + 2, 7), tickAt(day + 2, 12))).toEqual([]);
    // No snowmen in autumn.
    resetMoments();
    expect(momentsAt(w, tickAt(dayIn(2, 6), 9)).some((q) => q.kind === 'snow')).toBe(false);
  });
});

describe('the moments provider', () => {
  it('sits between the festival and the doings by the hour', () => {
    expect(momentPoses.priority).toBe(10);
    const ids = POSE_ORDER.map((p) => p.id);
    expect(ids.indexOf('festival')).toBeLessThan(ids.indexOf('moments'));
  });

  it('never stages a baby, and the debug hook starts each moment now', () => {
    const w = world();
    const t = tickAt(dayIn(0, 4), 13);
    for (const kind of ['wedding', 'baby', 'supper', 'snow'] as const) {
      forceMoment(kind, t);
      const plans = momentsAt(w, t + 1);
      const p = plans.find((q) => q.kind === kind);
      expect(p, kind).toBeDefined();
      for (const id of momentPeople(p!)) expect(isBaby(w.residents.get(id)!, dayOf(t))).toBe(false);
      expect(stagedSpots([p!], t + 1, t + 8).length, kind).toBeGreaterThan(0);
    }
    expect(BABY_DAYS).toBeGreaterThan(3);
  });
});
