// P7B: the proclamation (render/proclamation.ts, layers/proclamation.ts). The gathering comes from the
// Chronicle's `rank-up` entry, plans the same on both seats, stands everyone in sight of the crier on
// open ground, clears by the evening round, and the bunting stays up through the next day.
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
import type { Mirror } from '../state/mirror';
import { lineClear } from './festivalGround';
import { dayOf, tickAt, walkable, type MomentReads } from './moments';
import { POSE_ORDER } from './poseProviders';
import {
  forceProclamation,
  GATHER_TICKS,
  gatherWindow,
  MAX_SPANS,
  planFor,
  proclamationAt,
  proclamationPoses,
  resetProclamation,
} from './proclamation';
import type { ExtraFigure, PoseFrame } from './poses';

interface World extends MomentReads {
  buildings: Map<number, BuildingView>;
  residents: Map<number, ResidentView>;
  chronicle: { value: { id: number; tick: number; kind: string; refs: number[] }[] };
  weather: { value: { today: string } | null };
}

/** A small village: a road along z = 18 and one up x = 36, the hall north of it, four cottages. */
function world(order: 'up' | 'down' = 'up'): World {
  const S = MAP_SIZE;
  const occ = new Int32Array(S * S);
  const road = new Uint8Array(S * S);
  const water = new Uint8Array(S * S);
  for (let x = 4; x <= 36; x++) road[18 * S + x] = 1;
  for (let z = 18; z <= 30; z++) road[z * S + 36] = 1;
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
  const r = (id: number, stage: ResidentView['stage'], homeId: number, extra: Partial<ResidentView> = {}) =>
    ({
      id,
      given: `R${id}`,
      family: 'F',
      species: 'rabbit',
      stage,
      traits: [],
      householdId: homeId,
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
  const list = [
    r(1, 'adult', 101),
    r(2, 'adult', 101),
    r(3, 'child', 102, { bornDay: 0 }),
    r(5, 'adult', 102),
    r(6, 'adult', 102),
    r(7, 'adult', 103),
    r(8, 'adult', 103),
    r(9, 'child', 103, { bornDay: 0 }),
    r(11, 'elder', 104),
    r(12, 'adult', 104),
  ];
  if (order === 'down') list.reverse();
  const residents = new Map<number, ResidentView>(list.map((v) => [v.id, v]));
  return {
    buildings,
    residents,
    chronicle: { value: [] },
    weather: { value: { today: 'clear' } },
    patterns: new Map(),
    layers: {},
    occupant: (x, z) => occ[z * S + x] ?? 0,
    road: (x, z) => road[z * S + x] ?? 0,
    water: (x, z) => water[z * S + x] ?? 0,
    height: () => 0,
  };
}

/** A claim at 10:00 on day 30. */
const CLAIM = tickAt(30, 10);

function claimed(w: World, tick = CLAIM, id = 77): World {
  w.chronicle.value = [
    { id: 70, tick: tick - 5000, kind: 'wedding', refs: [] },
    { id, tick, kind: 'rank-up', refs: [] },
  ];
  return w;
}

/** A Mirror slice for the pose provider at a tick. */
function frameAt(w: World, tick: number, now = 0): PoseFrame {
  const mirror = {
    ...w,
    tick: { value: tick },
    clock: { value: { speed: 0 } },
    revision: { value: 0 },
    hamletRevision: { value: 0 },
  } as unknown as Mirror;
  return { mirror, now, outdoors: new Set<number>() };
}

afterEach(() => resetProclamation());

describe('the gathering window', () => {
  it('starts at the claim and lasts its hours', () => {
    const w = gatherWindow(CLAIM);
    expect(w.from).toBe(CLAIM);
    expect(w.to).toBe(CLAIM + GATHER_TICKS);
    // The bunting stays through the next day.
    expect(w.bunting).toBe(tickAt(32, 0));
  });

  it('clears by the evening round', () => {
    const late = tickAt(30, 20);
    const w = gatherWindow(late);
    expect(w.from).toBe(late);
    expect(w.to).toBe(tickAt(30, 21));
  });

  it('reads a night claim out the next morning', () => {
    expect(gatherWindow(tickAt(30, 22.5)).from).toBe(tickAt(31, 8));
    // After midnight (still the night of day 30 by the clock's day, which turns at 06:00).
    const small = tickAt(30, 2);
    expect(dayOf(small)).toBe(30);
    expect(gatherWindow(small).from).toBe(tickAt(30, 8));
  });
});

describe('the plan', () => {
  it('is the same on both seats, whatever order the residents arrived in', () => {
    const a = planFor(world('up'), { id: 77, tick: CLAIM })!;
    const b = planFor(world('down'), { id: 77, tick: CLAIM })!;
    expect(a.folk.length).toBeGreaterThan(5);
    expect(b).toEqual(a);
  });

  it('puts the eldest on the step and everyone else in sight of them on open ground', () => {
    const w = world();
    const p = planFor(w, { id: 77, tick: CLAIM })!;
    expect(p.crier).toBe(11);
    const spots = new Set<string>();
    for (const f of p.folk) {
      expect(walkable(w, f.spot.x, f.spot.z), `${f.id} stands on open ground`).toBe(true);
      expect(lineClear(w, p.crierSpot.x, p.crierSpot.z, f.spot.x, f.spot.z)).toBe(true);
      spots.add(`${f.spot.x.toFixed(2)},${f.spot.z.toFixed(2)}`);
    }
    expect(spots.size).toBe(p.folk.length);
  });

  it('strings the bunting on the roads that meet the hall, within its cap', () => {
    const w = world();
    const p = planFor(w, { id: 77, tick: CLAIM })!;
    expect(p.spans.length).toBeGreaterThan(4);
    expect(p.spans.length).toBeLessThanOrEqual(MAX_SPANS);
    for (const span of p.spans)
      for (const [x, z] of span) {
        expect(w.road(Math.floor(x), Math.floor(z)), `a pole at ${x},${z} stands on the road`).toBe(1);
        expect(w.occupant(Math.floor(x), Math.floor(z))).toBe(0);
      }
  });

  it('comes from the Chronicle and stays up through the next day', () => {
    const w = claimed(world());
    expect(proclamationAt(w, CLAIM - 1)).toBeNull();
    const p = proclamationAt(w, CLAIM);
    expect(p?.claim).toBe(CLAIM);
    expect(proclamationAt(w, CLAIM + 30 * TICKS_PER_HOUR)?.key).toBe(p?.key);
    expect(proclamationAt(w, tickAt(32, 0))).toBeNull();
  });

  it('a forced claim (debug) comes and goes', () => {
    const w = world();
    forceProclamation(CLAIM);
    expect(proclamationAt(w, CLAIM + 10)?.entry).toBe(-1);
    forceProclamation(null);
    expect(proclamationAt(w, CLAIM + 10)).toBeNull();
  });

  it('needs a town hall', () => {
    const w = world();
    w.buildings.delete(100);
    expect(planFor(w, { id: 77, tick: CLAIM })).toBeNull();
  });
});

describe('the pose provider', () => {
  it('ranks under the festival and over the moments', () => {
    const ids = POSE_ORDER.map((p) => p.id);
    expect(ids.indexOf('festival')).toBeLessThan(ids.indexOf('proclamation'));
    expect(ids.indexOf('proclamation')).toBeLessThan(ids.indexOf('moments'));
  });

  it('walks folk out of their doors, stands them in the crowd and sends them home by the end', () => {
    const w = claimed(world());
    const p = planFor(w, { id: 77, tick: CLAIM })!;
    const crowd = (t: number): Map<number, { x: number; z: number }> => {
      const f = frameAt(w, t);
      const out = new Map<number, { x: number; z: number }>();
      if (!proclamationPoses.frame(f)) return out;
      // Routes are made a few a frame: ask a few frames.
      for (let i = 0; i < 4; i++) {
        proclamationPoses.frame(f);
        const extras: ExtraFigure[] = [];
        proclamationPoses.extras!(f, extras);
        for (const e of extras) out.set(e.id, { x: e.x, z: e.z });
      }
      return out;
    };
    // Everyone is in within 220 ticks (a 60-tick stagger, then 160 at most on the way).
    const mid = crowd(CLAIM + 240);
    expect(mid.size).toBe(p.folk.length);
    for (const f of p.folk) {
      const at = mid.get(f.id)!;
      expect(Math.hypot(at.x - f.spot.x, at.z - f.spot.z)).toBeLessThan(1e-6);
    }
    // Gone by the end: home and indoors.
    expect(crowd(p.to - 1).size).toBeLessThan(p.folk.length);
    expect(crowd(p.to).size).toBe(0);
    expect(proclamationPoses.frame(frameAt(w, p.to))).toBe(false);
  });
});
