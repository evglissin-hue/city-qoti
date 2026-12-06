// P5E: doings by the hour (render/doingPoses.ts). Who is out on a doorstep, doing what, and which
// game a group of children plays come from the shared Mirror alone, so both players see the same;
// nobody is posed into a building or the river; doorstep figures step out of their own door; the
// festival and the moments outrank the doings.
import { MOTION } from '@qoti/art';
import {
  AGENT_STRIDE,
  AgentAnim,
  AgentFlags,
  buildView,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type WeatherKind,
} from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { villageFixture } from '../../../../packages/sim/test/fixtures/village';
import { Mirror } from '../state/mirror';
import {
  chatPairs,
  DOINGS_PRIORITY,
  doingPoses,
  doingsState,
  homeDoors,
  hourOfTick,
  pickDoing,
  planDoorsteps,
  planGames,
  resetDoings,
  sinTravel,
  standable,
  type DoorPlan,
  type GamePlan,
} from './doingPoses';
import { POSE_ORDER } from './poseProviders';
import type { ExtraFigure, PoseFrame } from './poses';

const view = buildView(villageFixture().state);

function mirror(weather: WeatherKind = 'clear', season: 0 | 1 | 2 | 3 = 1): Mirror {
  const m = new Mirror();
  m.load(view);
  m.weather.value = { today: weather, forecast: [], events: [], frozen: false };
  m.clock.value = { ...m.clock.value, season };
  return m;
}

/** The tick at an hour of a day (day 10 of the valley). */
const at = (hour: number, day = 10): number =>
  day * TICKS_PER_DAY + Math.round((hour - START_HOUR) * TICKS_PER_HOUR);

/** Every doorstep plan over a stretch of hours, a slot's worth of ticks apart. */
function plansOver(m: Mirror, from: number, to: number, outdoors = new Set<number>()): DoorPlan[] {
  const all: DoorPlan[] = [];
  const out = new Map<number, DoorPlan>();
  for (let t = at(from); t < at(to); t += 37) {
    planDoorsteps(m, t, outdoors, out);
    all.push(...out.values());
  }
  return all;
}

afterEach(() => resetDoings());

describe('doorstep doings', () => {
  it('reads the hour from the tick as the sim does', () => {
    expect(hourOfTick(at(8))).toBeCloseTo(8);
    expect(hourOfTick(at(23.5))).toBeCloseTo(23.5);
    expect(hourOfTick(at(2, 11))).toBeCloseTo(2);
  });

  it('gives the same plans for the same Mirror and tick (both seats see the same)', () => {
    const a = plansOver(mirror(), 6, 22);
    const b = plansOver(mirror(), 6, 22);
    expect(a.length).toBeGreaterThan(20);
    expect(b.map((p) => [p.id, p.doing, p.x, p.z, p.heading, p.other])).toEqual(
      a.map((p) => [p.id, p.doing, p.x, p.z, p.heading, p.other]),
    );
  });

  it('keeps a handful out at a time, more on fine evenings, none at night or in the rain', () => {
    const m = mirror();
    const homes = homeDoors(m).length;
    const out = new Map<number, DoorPlan>();
    let most = 0;
    let sum = 0;
    let n = 0;
    for (let day = 10; day < 14; day++)
      for (let t = at(6, day); t < at(22, day); t += 50) {
        planDoorsteps(m, t, new Set(), out);
        most = Math.max(most, out.size);
        sum += out.size;
        n++;
      }
    expect(most).toBeGreaterThan(0);
    // A handful: about one home in eight on average, never most of the street at once.
    expect(sum / n / homes).toBeLessThan(0.2);
    expect(most).toBeLessThanOrEqual(Math.ceil(homes * 0.7));
    expect(plansOver(m, 22.5, 24).length).toBe(0);
    expect(plansOver(m, 0, 5.9).length).toBe(0);
    expect(plansOver(mirror('rain'), 6, 22).length).toBe(0);
    expect(plansOver(mirror('storm'), 6, 22).length).toBe(0);
    const evening = plansOver(mirror('clear'), 17, 20).length;
    const dull = plansOver(mirror('fog'), 17, 20).length;
    expect(evening).toBeGreaterThan(dull);
  });

  it('never poses anyone into a building or the river', () => {
    for (const p of [...plansOver(mirror(), 6, 22), ...plansOver(mirror('snow', 3), 6, 22)])
      expect(standable(mirror(), p.x, p.z), `${p.id} ${p.doing}`).toBe(true);
  });

  it('leaves residents the sim has out of doors to the sim', () => {
    const m = mirror();
    const everyone = new Set(m.residents.keys());
    expect(plansOver(m, 6, 22, everyone).length).toBe(0);
  });

  it('puts each resident on their own home step, chatting only with a neighbor', () => {
    const m = mirror();
    for (const p of plansOver(m, 6, 22)) {
      const r = m.residents.get(p.id)!;
      expect(p.home.household).toBe(r.householdId);
      expect(r.stage).not.toBe('child');
      expect(Math.hypot(p.x - p.home.x, p.z - p.home.z)).toBeLessThan(p.doing === 'chat' ? 3 : 1.2);
      if (p.doing === 'chat') {
        expect(p.other).not.toBe(p.id);
        expect(m.residents.get(p.other)!.householdId).not.toBe(r.householdId);
      }
    }
  });

  it('pegs out laundry on fine mornings only, smokes the pipe at dusk', () => {
    const r = [...mirror().residents.values()].find((x) => x.stage === 'adult')!;
    const kinds = (hour: number, season: number, w: WeatherKind) =>
      new Set(Array.from({ length: 40 }, (_, i) => pickDoing(r, hour, season, w, i / 40)));
    expect(kinds(8, 1, 'clear').has('laundry')).toBe(true);
    expect(kinds(8, 3, 'clear').has('laundry')).toBe(false);
    expect(kinds(8, 1, 'fog').has('laundry')).toBe(false);
    expect(kinds(18, 1, 'clear').has('laundry')).toBe(false);
    expect(kinds(21, 1, 'clear').has('pipe')).toBe(true);
  });

  it('pairs each home with at most one neighbor for a chat', () => {
    const pairs = chatPairs(homeDoors(mirror()));
    const seen = pairs.flat();
    expect(new Set(seen).size).toBe(seen.length);
  });
});

describe('the provider', () => {
  const frame = (m: Mirror, now: number, outdoors = new Set<number>()): PoseFrame => ({
    mirror: m,
    now,
    outdoors,
  });

  it('comes after the festival and the moments', () => {
    expect(doingPoses.priority).toBe(DOINGS_PRIORITY);
    expect(DOINGS_PRIORITY).toBeGreaterThan(10);
    const ids = POSE_ORDER.map((p) => p.id);
    expect(ids.indexOf('festival')).toBeLessThan(ids.indexOf('doings'));
  });

  it('steps doorstep figures out of their own door and back in, never popping into place', () => {
    const m = mirror();
    let tick = at(6.4);
    // A morning tick with someone on a step.
    const plans = new Map<number, DoorPlan>();
    while (tick < at(8)) {
      planDoorsteps(m, tick, new Set(), plans);
      if (plans.size) break;
      tick += 10;
    }
    expect(plans.size).toBeGreaterThan(0);
    m.tick.value = tick;
    const f = frame(m, 100);
    expect(doingPoses.frame(f)).toBe(true);
    const extras: ExtraFigure[] = [];
    doingPoses.extras!(f, extras);
    expect(extras.length).toBe(plans.size);
    for (const e of extras) {
      const p = plans.get(e.id)!;
      // They start just inside their own door...
      expect(Math.hypot(e.x - p.home.x, e.z - p.home.z)).toBeLessThan(0.3);
      const first = doingPoses.pose(e.id, e.x, e.z, f)!;
      expect(Math.hypot(first.x - e.x, first.z - e.z)).toBeLessThan(0.05);
      expect(first.motion).toBe(AgentAnim.walk);
      // ...and a few seconds later stand at their doing.
      const later = doingPoses.pose(e.id, e.x, e.z, frame(m, 104))!;
      expect(Math.hypot(later.x - p.x, later.z - p.z)).toBeLessThan(0.01);
      expect(later.motion).not.toBe(AgentAnim.walk);
    }
    // When the doing is over (night falls), they walk back in before they are gone.
    m.tick.value = at(23);
    const f2 = frame(m, 110);
    doingPoses.frame(f2);
    const back: ExtraFigure[] = [];
    doingPoses.extras!(f2, back);
    expect(back.length).toBe(extras.length);
    const going = doingPoses.pose(back[0]!.id, back[0]!.x, back[0]!.z, frame(m, 110.2))!;
    expect(going.motion).toBe(AgentAnim.walk);
    const f3 = frame(m, 130);
    doingPoses.frame(f3);
    const gone: ExtraFigure[] = [];
    doingPoses.extras!(f3, gone);
    expect(gone.length).toBe(0);
    expect(doingsState().outings).toBe(0);
  });
});

describe('children at play', () => {
  /** An agent frame with the fixture's children standing idle in two groups on open ground. */
  function kidsFrame(m: Mirror): Float32Array {
    const kids = [...m.residents.values()].filter((r) => r.stage === 'child').map((r) => r.id);
    // Open ground: a clear 6 by 3 patch near the homes.
    const h = homeDoors(m)[0]!;
    let ox = 0;
    let oz = 0;
    search: for (let r = 2; r < 30; r++)
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          let ok = true;
          for (let z = -2; z <= 4 && ok; z++)
            for (let x = -2; x <= 8 && ok; x++) ok = standable(m, h.x + dx + x, h.z + dz + z);
          if (ok) {
            ox = Math.floor(h.x + dx) + 0.5;
            oz = Math.floor(h.z + dz) + 0.5;
            break search;
          }
        }
    const rows: number[] = [];
    kids.slice(0, 5).forEach((id, i) => {
      const x = ox + (i < 3 ? i * 0.4 : 5 + (i - 3) * 0.4);
      rows.push(id, x, oz, 0, 0, AgentAnim.idle, 0, AgentFlags.child);
    });
    return Float32Array.from(rows);
  }

  it('groups idle children and gives each group a game, the same for the same Mirror', () => {
    const m = mirror();
    const sim = kidsFrame(m);
    expect(sim.length / AGENT_STRIDE).toBeGreaterThanOrEqual(4);
    const kinds = new Set<string>();
    for (let t = at(9); t < at(17); t += 100) {
      const a = new Map<number, GamePlan>();
      const b = new Map<number, GamePlan>();
      planGames(m, sim, t, a);
      planGames(mirror(), sim, t, b);
      expect([...b.values()]).toEqual([...a.values()]);
      for (const g of a.values()) {
        kinds.add(g.game);
        expect(g.index).toBeLessThan(g.n);
      }
    }
    expect(kinds.size).toBeGreaterThanOrEqual(3);
    for (const k of kinds) expect(['tag', 'ball', 'rope', 'skip', 'hopscotch']).toContain(k);
  });

  it('throws snowballs and builds snowmen in winter', () => {
    const m = mirror('snow', 3);
    const sim = kidsFrame(m);
    const kinds = new Set<string>();
    for (let t = at(9); t < at(17); t += 100) {
      const a = new Map<number, GamePlan>();
      planGames(m, sim, t, a);
      for (const g of a.values()) kinds.add(g.game);
    }
    expect([...kinds].sort()).toEqual(['snowballs', 'snowman']);
  });

  it('poses every child in a game on open ground', () => {
    const m = mirror();
    const sim = kidsFrame(m);
    m.agents.latest = sim;
    for (let t = at(9); t < at(17); t += 300) {
      m.tick.value = t;
      resetDoings();
      const f: PoseFrame = { mirror: m, now: 12.3, outdoors: new Set() };
      doingPoses.frame(f);
      for (let o = 0; o < sim.length; o += AGENT_STRIDE) {
        const p = doingPoses.pose(sim[o]!, sim[o + 1]!, sim[o + 2]!, f);
        if (!p) continue;
        expect(standable(m, p.x, p.z)).toBe(true);
        expect(Number.isFinite(p.heading) && Number.isFinite(p.phase)).toBe(true);
        expect(p.motion < 16 || Object.values(MOTION).includes(p.motion as never)).toBe(true);
      }
    }
  });

  it('runs a back-and-forth game of tag with the legs always stepping forward', () => {
    let last = -1;
    for (let x = 0; x < 30; x += 0.05) {
      const v = sinTravel(x);
      expect(v).toBeGreaterThanOrEqual(last - 1e-9);
      last = v;
    }
    expect(sinTravel(Math.PI * 2)).toBeCloseTo(4);
  });
});
