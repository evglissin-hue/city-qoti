// P7J: the County Show's judge (render/show.ts, showPoses.ts). The walk is planned only on the show's
// day, the same for the same Mirror (both seats), over walkable tiles only (nobody walks through a
// wall), in at the gate at 16:00, at the hall for the results at 21:00, and under cover in a storm.
import { content } from '@qoti/content';
import {
  entranceTiles,
  footprintSize,
  MAP_SIZE,
  TILE_FP,
  type BuildingView,
  type ResidentView,
  type Rot4,
} from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { tickAt, walkable } from './moments';
import { JUDGE_ID, judgeAt, planJudge, showDayOf, type ShowReads } from './show';
import { forceJudge, resetJudge, showPoses } from './showPoses';
import type { Mirror } from '../state/mirror';

const def = content.show!;
/** Year 2's show day. */
const SHOW_DAY = 24 + def.season * 6 + def.day - 1;

/** A small village on a road along z = 18: the hall, a market stall, a farm, cottages, a place and flowers. */
function world(storm = false): ShowReads {
  const S = MAP_SIZE;
  const occ = new Int32Array(S * S);
  const road = new Uint8Array(S * S);
  const water = new Uint8Array(S * S);
  for (let x = 2; x <= 40; x++) road[18 * S + x] = 1;
  const buildings = new Map<number, BuildingView>();
  const put = (id: number, d: string, x: number, z: number, rot: Rot4): void => {
    buildings.set(id, {
      id,
      def: d,
      x,
      z,
      rot,
      builtBy: 0,
      handmade: false,
      stage: 'built',
      foundation: false,
    } as BuildingView);
    const [w, h] = footprintSize(content.buildingById.get(d)!, rot);
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) occ[(z + dz) * S + x + dx] = id;
    const { front } = entranceTiles(content.buildingById.get(d)!, x, z, rot);
    expect(road[front[1] * S + front[0]], `${d} ${id} faces the road`).toBe(1);
  };
  put(100, 'town-hall', 20, 14, 0);
  put(101, 'market-stall', 8, 16, 0);
  put(102, 'farmstead', 30, 15, 0);
  put(103, 'cottage', 12, 19, 2);
  put(104, 'cottage', 24, 19, 2);
  const residents = new Map<number, ResidentView>();
  for (let id = 1; id <= 20; id++)
    residents.set(id, {
      id,
      species: 'rabbit',
      stage: id % 5 === 0 ? 'child' : 'adult',
      householdId: 1,
      homeId: 103,
      flags: 0,
    } as ResidentView);
  return {
    buildings,
    residents,
    chronicle: { value: [] },
    weather: { value: { today: storm ? 'storm' : 'clear' } },
    patterns: new Map(),
    layers: {},
    occupant: (x, z) => occ[z * S + x] ?? 0,
    road: (x, z) => road[z * S + x] ?? 0,
    water: (x, z) => water[z * S + x] ?? 0,
    height: () => 0,
    valleyGate: [2, 18],
    places: new Map([['bench:1', { id: 'bench:1', tile: 21 * S + 16, visitors: [4, 6, 5] }]]),
    decor: new Map([[500, { id: 500, def: 'flower-bed', fx: 34.5 * TILE_FP, fz: 21.5 * TILE_FP }]]),
    settings: { value: { mode: 'standard' } },
  };
}

afterEach(() => resetJudge());

describe('the judge', () => {
  it('comes only on the show day', () => {
    expect(showDayOf(tickAt(SHOW_DAY, 12))).toBe(SHOW_DAY);
    expect(showDayOf(tickAt(SHOW_DAY + 1, 12))).toBe(-1);
    expect(planJudge(world(), tickAt(SHOW_DAY - 1, 12))).toBeNull();
    const sandbox = { ...world(), settings: { value: { mode: 'sandbox' } } };
    expect(planJudge(sandbox, tickAt(SHOW_DAY, 12))).toBeNull();
  });

  it('walks the same on both seats, over walkable tiles, from the gate at 16:00 to the hall at 21:00', () => {
    const a = planJudge(world(), tickAt(SHOW_DAY, 16))!;
    const b = planJudge(world(), tickAt(SHOW_DAY, 19.5))!;
    expect(a).not.toBeNull();
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    const m = world();
    // Nobody walks through walls: every point is walkable and each step is to a neighboring tile.
    a.path.forEach((p, i) => {
      expect(walkable(m, p[0], p[1]), `point ${i}`).toBe(true);
      if (i > 0) {
        const q = a.path[i - 1]!;
        expect(Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])).toBeLessThanOrEqual(1);
      }
    });
    expect(a.from).toBe(tickAt(SHOW_DAY, def.hours.arrive));
    expect(judgeAt(a, a.from - 1)).toBeNull();
    // Sampled through the day: always on open ground, never in a building.
    for (let t = a.from; t < a.to; t += 7) {
      const at = judgeAt(a, t)!;
      expect(at, `tick ${t}`).not.toBeNull();
      expect(walkable(m, at.spot.x, at.spot.z), `tick ${t}`).toBe(true);
    }
    const kinds = a.stops.map((s) => s.kind);
    expect(kinds[kinds.length - 1]).toBe('hall');
    expect(kinds.length).toBeGreaterThanOrEqual(3);
    const hall = a.stops[a.stops.length - 1]!;
    const results = tickAt(SHOW_DAY, def.hours.results);
    expect(hall.from).toBeLessThanOrEqual(results);
    expect(hall.to).toBeGreaterThan(results);
    expect(judgeAt(a, results)!.stop).toBe(hall);
    // The stops come one after another, inside the walk's hours.
    for (let i = 1; i < a.stops.length; i++)
      expect(a.stops[i]!.from).toBeGreaterThanOrEqual(a.stops[i - 1]!.to);
    expect(a.stops[0]!.from).toBeGreaterThanOrEqual(tickAt(SHOW_DAY, def.hours.walk));
  });

  it('gathers grown-ups where the judge stops, each in one crowd, on open ground', () => {
    const a = planJudge(world(), tickAt(SHOW_DAY, 16))!;
    const m = world();
    const seen = new Set<number>();
    for (const s of a.stops.slice(0, -1))
      for (const c of s.crowd) {
        expect(seen.has(c.id)).toBe(false);
        seen.add(c.id);
        expect(m.residents.get(c.id)!.stage).not.toBe('child');
        expect(walkable(m, c.x, c.z)).toBe(true);
      }
    expect(a.stops[a.stops.length - 1]!.crowd.length).toBeGreaterThan(0);
  });

  it('goes under cover in a storm: the market, then the hall', () => {
    const a = planJudge(world(true), tickAt(SHOW_DAY, 16))!;
    expect(a.storm).toBe(true);
    for (const s of a.stops) expect(['stall', 'hall']).toContain(s.kind);
  });

  it('stages the judge as a figure of its own through the pose provider', () => {
    const m = world() as unknown as Mirror & ShowReads;
    const fake = Object.assign(m, {
      tick: { value: tickAt(SHOW_DAY - 3, 12) },
      clock: { value: { speed: 1 } },
    }) as unknown as Mirror;
    const p = forceJudge(fake, 18)!;
    expect(p).not.toBeNull();
    const f = { mirror: fake, now: 0, outdoors: new Set<number>() };
    expect(showPoses.frame(f)).toBe(true);
    const out: { id: number; x: number; z: number; heading: number }[] = [];
    showPoses.extras!(f, out);
    const judge = out.find((e) => e.id === JUDGE_ID)!;
    expect(judge).toBeTruthy();
    // The agents layer's frame is a Float32Array: the id must survive it.
    expect(Math.fround(JUDGE_ID)).toBe(JUDGE_ID);
    const pose = showPoses.pose(JUDGE_ID, judge.x, judge.z, f)!;
    expect(pose.wear).toContain('hat:top');
  });
});
