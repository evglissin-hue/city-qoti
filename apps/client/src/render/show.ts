// P7J: the County Show's judge (docs/build/cycle-p7j-county-show.md). On the show's day a visitor in a
// good coat comes in at the valley gate at 16:00 and walks to the village; from 17:00 the judge walks
// the busiest places (the evening places with the most visitors, a stall, a field, a garden), stopping
// at each to look and write, with residents gathering round; by 20:30 the judge is at the town hall,
// the crowd in front, for the results at 21:00, and goes in at 21:30. In a storm the walk goes under
// cover: a market, then the town hall. A pure read of the shared Mirror through seeded hashes (as
// P5G's moments, `moments.ts`), so both seats plan the same walk; nothing here writes sim state. The
// pose provider (`showPoses.ts`) stages the judge and the crowd from this plan.
import { content } from '@qoti/content';
import { entranceTiles, MAP_SIZE, TILE_FP, type BuildingView, type ResidentView, type Rot4 } from '@qoti/sim';
import { hash2 } from './coords';
import {
  along,
  dayOf,
  daySeason,
  findPath,
  isBaby,
  seasonOf,
  tickAt,
  walkable,
  type MomentReads,
  type Spot,
} from './moments';

/** What the plan reads: the moments' reads, and the valley's gate, places, decor, mode and weather. */
export interface ShowReads extends MomentReads {
  readonly valleyGate: readonly [number, number];
  readonly places: ReadonlyMap<string, { id: string; tile: number; visitors: readonly number[] }>;
  readonly decor: ReadonlyMap<number, { id: number; def: string; fx: number; fz: number }>;
  readonly settings: { readonly value: { mode: string } };
}

/**
 * The judge's id in the agents layer's frame: never a resident's (the sim counts ids up from 1), and
 * under 2^24, since the frame is a Float32Array and a larger id would not survive it.
 */
export const JUDGE_ID = 16_777_000;

/** The judge's pace between stops (tiles a tick: a tile a second at 1x, a purposeful walk). */
export const JUDGE_PACE = 0.12;
/** At most this far (tiles) of the County lane is walked from the gate; farther, the judge appears down the lane. */
const GATE_WALK = 36;
/** Stops on the walk before the town hall, and the shortest look at each (ticks). */
const MAX_STOPS = 5;
const MIN_LOOK = Math.round(0.25 * 200);
/** Residents who gather at a stop, and at the town hall for the results. */
const STOP_CROWD = 4;
const HALL_CROWD = 12;
/** Stops closer than this (tiles) to one already chosen are the same stop. */
const STOP_APART = 5;

export type StopKind = 'place' | 'stall' | 'field' | 'garden' | 'hall';

export interface JudgeStop {
  kind: StopKind;
  /** Where the judge stands, and what they look at. */
  at: Spot;
  look: [number, number];
  /** Distance along the walk's path where the stop is. */
  d: number;
  /** When the judge is there (ticks). */
  from: number;
  to: number;
  /** Residents gathered while the judge looks: where each stands, facing the judge. */
  crowd: (Spot & { id: number })[];
}

export interface JudgePlan {
  key: string;
  year: number;
  /** Absolute day of the show. */
  day: number;
  storm: boolean;
  /** The judge is out from `from` (16:00) to `to` (in at the hall, 21:30). */
  from: number;
  to: number;
  /** The whole walk, gate to hall door (tile middles), and its length so far at each point. */
  path: [number, number][];
  cum: number[];
  /** Where on the path the judge starts at `from` (beyond GATE_WALK, down the lane), and where the lane in ends. */
  start: number;
  lane: number;
  /** When the first stop's walk starts (17:00). */
  walkFrom: number;
  stops: JudgeStop[];
}

/** The show's day (the absolute day of the year's show), or -1 when there is no show. */
export function showDayOf(tick: number): number {
  const def = content.show;
  if (!def) return -1;
  const day = dayOf(tick);
  return seasonOf(day) === def.season && daySeason(day) === def.day ? day : -1;
}

interface Target {
  kind: Exclude<StopKind, 'hall'>;
  /** A walkable tile to stand on, and the point to look at. */
  stand: [number, number];
  look: [number, number];
  rank: number;
}

/** The tile in front of a building's door, and its door's middle, or null. */
function doorFront(b: BuildingView): { stand: [number, number]; look: [number, number] } | null {
  const def = content.buildingById.get(b.def);
  if (!def) return null;
  const { entrance, front } = entranceTiles(def, b.x, b.z, b.rot as Rot4);
  return { stand: [front[0], front[1]], look: [entrance[0] + 0.5, entrance[1] + 0.5] };
}

/** The nearest walkable tile to (x, z) within 2 tiles (rings out, ties by scan order), or null. */
function standNear(m: ShowReads, x: number, z: number): [number, number] | null {
  for (let r = 0; r <= 2; r++)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        if (walkable(m, x + dx + 0.5, z + dz + 0.5)) return [x + dx, z + dz];
      }
  return null;
}

const tagged = (b: BuildingView, tag: string): boolean =>
  b.stage === 'built' && !!content.buildingById.get(b.def)?.tags?.includes(tag);

/**
 * The places worth judging, best first (`rank`): the busiest evening place, a market stall, a field
 * and a garden, then the next busiest places; a kind offers a few, in case one stands too near
 * another stop.
 */
function targets(m: ShowReads, hall: [number, number], year: number, storm: boolean): Target[] {
  const out: Target[] = [];
  const dist = (x: number, z: number): number => Math.abs(x - hall[0]) + Math.abs(z - hall[1]);
  const buildings = [...m.buildings.values()].sort((a, b) => a.id - b.id);
  /** The `n` nearest the hall (ties broken by a hash of the year). */
  const nearest = (list: BuildingView[], salt: number, n: number): BuildingView[] =>
    list
      .map((b) => ({ b, s: dist(b.x, b.z) + hash2(b.id, year, salt) * 6 }))
      .sort((a, c) => a.s - c.s)
      .slice(0, n)
      .map((x) => x.b);
  for (const stall of nearest(
    buildings.filter((b) => tagged(b, 'market')),
    71,
    2,
  )) {
    const d = doorFront(stall);
    if (d) out.push({ kind: 'stall', ...d, rank: 1 });
  }
  if (storm) return out;
  // The busiest evening places (most visitors over the last evenings), ties by id.
  const places = [...m.places.values()]
    .map((p) => ({ p, v: p.visitors.reduce((n, x) => n + x, 0) }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v || (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0));
  places.slice(0, 3).forEach(({ p }, i) => {
    const x = p.tile % MAP_SIZE;
    const z = Math.floor(p.tile / MAP_SIZE);
    const s = standNear(m, x, z);
    if (s) out.push({ kind: 'place', stand: s, look: [x + 0.5, z + 0.5], rank: i === 0 ? 0 : 4 });
  });
  for (const field of nearest(
    buildings.filter((b) => tagged(b, 'farm')),
    73,
    2,
  )) {
    const d = doorFront(field);
    if (d) out.push({ kind: 'field', ...d, rank: 2 });
  }
  // A garden: the flower pieces nearest the hall (ties by a hash of the year).
  const gardens = [...m.decor.values()]
    .filter((d) => content.decorById.get(d.def)?.tags.includes('flower'))
    .map((d) => {
      const x = Math.floor(d.fx / TILE_FP);
      const z = Math.floor(d.fz / TILE_FP);
      return { x, z, s: dist(x, z) + hash2(d.id, year, 79) * 6, id: d.id };
    })
    .sort((a, b) => a.s - b.s || a.id - b.id)
    .slice(0, 4);
  for (const g of gardens) {
    const s = standNear(m, g.x, g.z);
    if (s) out.push({ kind: 'garden', stand: s, look: [g.x + 0.5, g.z + 0.5], rank: 3 });
  }
  return out;
}

/** Path length so far at each point. */
function cumulative(path: readonly [number, number][]): number[] {
  const cum = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    cum.push(cum[i - 1]! + Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]));
  }
  return cum;
}

/** Grown-ups (never a baby or a child), by id. */
function grownUps(m: ShowReads, today: number): ResidentView[] {
  return [...m.residents.values()]
    .filter((r) => r.stage !== 'child' && !isBaby(r, today))
    .sort((a, b) => a.id - b.id);
}

/** A crowd of up to `n` in an arc behind the judge, facing them; each resident in one crowd only. */
function crowdAt(
  m: ShowReads,
  folk: ResidentView[],
  used: Set<number>,
  judge: Spot,
  look: [number, number],
  n: number,
  salt: number,
): (Spot & { id: number })[] {
  const out: (Spot & { id: number })[] = [];
  // Behind the judge, away from what they look at.
  const bx = judge.x - look[0];
  const bz = judge.z - look[1];
  const len = Math.hypot(bx, bz) || 1;
  const ux = bx / len;
  const uz = bz / len;
  const order = folk
    .filter((r) => !used.has(r.id))
    .map((r) => ({ r, k: hash2(r.id, salt, 83) }))
    .sort((a, b) => a.k - b.k);
  let slot = 0;
  for (const { r } of order) {
    if (out.length >= n) break;
    // Up to three tries along the arc for an open spot.
    for (let t = 0; t < 3 && out.length < n; t++, slot++) {
      const row = 1 + Math.floor(slot / 5) * 0.8;
      const a = ((slot % 5) - 2) * 0.45;
      const x = judge.x + (ux * Math.cos(a) - uz * Math.sin(a)) * (1.1 * row);
      const z = judge.z + (uz * Math.cos(a) + ux * Math.sin(a)) * (1.1 * row);
      if (!walkable(m, x, z)) continue;
      out.push({ id: r.id, x, z, heading: Math.atan2(judge.x - x, judge.z - z) });
      used.add(r.id);
      slot++;
      break;
    }
  }
  return out;
}

/** Plans the judge's day, or null when there is no show today or no town hall to judge from. */
export function planJudge(m: ShowReads, tick: number, forceDay?: number): JudgePlan | null {
  const def = content.show;
  const day = forceDay ?? showDayOf(tick);
  if (!def || day < 0 || m.settings.value.mode !== 'standard') return null;
  const hallB = [...m.buildings.values()]
    .filter((b) => b.def === 'town-hall' && b.stage === 'built')
    .sort((a, b) => a.id - b.id)[0];
  const hallDoor = hallB && doorFront(hallB);
  if (!hallDoor || !walkable(m, hallDoor.stand[0] + 0.5, hallDoor.stand[1] + 0.5)) return null;
  const year = Math.floor(day / 24);
  const storm = m.weather.value?.today === 'storm';
  const gate = standNear(m, m.valleyGate[0], m.valleyGate[1]) ?? hallDoor.stand;
  const hall: [number, number] = [hallDoor.stand[0], hallDoor.stand[1]];

  // The stops in walking order: nearest first from the village end of the County lane, then each
  // nearest to the last, the same stop never twice; the hall closes the walk.
  const all = targets(m, hall, year, storm).sort((a, b) => a.rank - b.rank);
  const chosen: Target[] = [];
  for (const t of all) {
    if (chosen.length >= MAX_STOPS) break;
    const far = [...chosen.map((c) => c.stand), hall].every(
      (c) => Math.abs(c[0] - t.stand[0]) + Math.abs(c[1] - t.stand[1]) >= STOP_APART,
    );
    const again = t.kind !== 'place' && chosen.some((c) => c.kind === t.kind);
    if (far && !again && walkable(m, t.stand[0] + 0.5, t.stand[1] + 0.5)) chosen.push(t);
  }
  const lead = findPath(m, gate, chosen[0]?.stand ?? hall, 30000);
  if (!lead) return null;
  const laneEnd: [number, number] = [
    Math.floor(lead[lead.length - 1]![0]),
    Math.floor(lead[lead.length - 1]![1]),
  ];

  // The clock: in at the gate at `arrive`, at the first stop by `walk`; the stops share the time to
  // 20:30 after the walking; at the hall from 20:30 to 21:30.
  const t0 = tickAt(day, def.hours.arrive);
  const walkFrom = tickAt(day, def.hours.walk);
  const hallFrom = tickAt(day, def.hours.results - 0.5);
  const hallTo = tickAt(day, def.hours.results + 0.5);
  const budget = hallFrom - walkFrom;

  // The route, stop by stop, each the nearest left to the last: a stop joins while the walking
  // there, on to the hall, and a look at each still fit before 20:30; one no path reaches is left out.
  const legs: { t: Target; leg: [number, number][] }[] = [];
  let at = laneEnd;
  let walked = 0;
  let home = sameTile(at, hall) ? [] : findPath(m, at, hall, 12000);
  if (!home) return null;
  const left = [...chosen];
  while (left.length) {
    let k = 0;
    const gap = (t: Target): number => Math.abs(t.stand[0] - at[0]) + Math.abs(t.stand[1] - at[1]);
    for (let i = 1; i < left.length; i++) if (gap(left[i]!) < gap(left[k]!)) k = i;
    const next = left.splice(k, 1)[0]!;
    const leg = sameTile(at, next.stand)
      ? [at.map((v) => v + 0.5) as [number, number]]
      : findPath(m, at, next.stand, 12000);
    if (!leg) continue;
    const back = sameTile(next.stand, hall) ? [] : findPath(m, next.stand, hall, 12000);
    if (!back) continue;
    const len = (p: [number, number][]): number => (p.length ? cumulative(p)[p.length - 1]! : 0);
    const walk = walked + len(leg) + len(back);
    if (walk / JUDGE_PACE + (legs.length + 1) * MIN_LOOK > budget) continue;
    legs.push({ t: next, leg });
    walked += len(leg);
    home = back;
    at = next.stand;
  }

  // The path: the lane in, the stops, then the hall.
  const path: [number, number][] = [...lead];
  const marks: { t: Target; idx: number }[] = [];
  for (const { t, leg } of legs) {
    path.push(...leg.slice(1));
    marks.push({ t, idx: path.length - 1 });
  }
  path.push(...home.slice(1));
  const cum = cumulative(path);
  const total = cum[cum.length - 1]!;
  const leadLen = cum[lead.length - 1]!;
  const walkTicks = (total - leadLen) / JUDGE_PACE;
  const lookTicks = marks.length ? (budget - walkTicks) / marks.length : 0;
  const folk = grownUps(m, day);
  const used = new Set<number>();
  const stops: JudgeStop[] = [];
  let clock = walkFrom;
  let dPrev = leadLen;
  let k = 0;
  for (const { t, idx } of marks) {
    const d = cum[idx]!;
    clock += (d - dPrev) / JUDGE_PACE;
    const spot = along(path, cum, d);
    const heading = Math.atan2(t.look[0] - spot.x, t.look[1] - spot.z);
    const judge = { x: spot.x, z: spot.z, heading };
    stops.push({
      kind: t.kind,
      at: judge,
      look: t.look,
      d,
      from: Math.round(clock),
      to: Math.round(clock + lookTicks),
      crowd: crowdAt(m, folk, used, judge, t.look, STOP_CROWD, year * 31 + k++),
    });
    clock += lookTicks;
    dPrev = d;
  }
  // The hall: the judge on the step, facing out over the crowd.
  const end = along(path, cum, total);
  const door = hallDoor.look;
  const out = { x: end.x, z: end.z, heading: Math.atan2(end.x - door[0], end.z - door[1]) };
  const lookOut: [number, number] = [door[0], door[1]];
  stops.push({
    kind: 'hall',
    at: out,
    look: [end.x * 2 - door[0], end.z * 2 - door[1]],
    d: total,
    from: hallFrom,
    to: hallTo,
    crowd: crowdAt(m, folk, new Set(), out, lookOut, HALL_CROWD, year * 31 + 97),
  });
  return {
    key: `${day}:${storm ? 's' : ''}`,
    year,
    day,
    storm,
    from: t0,
    to: hallTo,
    path,
    cum,
    start: Math.max(0, leadLen - GATE_WALK),
    lane: leadLen,
    walkFrom,
    stops,
  };
}

function sameTile(a: readonly number[], b: readonly number[]): boolean {
  return Math.floor(a[0]!) === Math.floor(b[0]!) && Math.floor(a[1]!) === Math.floor(b[1]!);
}

/** Where the judge is at `t` (ticks, fractions for smooth motion): walking or at a stop, or null when not out. */
export function judgeAt(
  p: JudgePlan,
  t: number,
): { spot: Spot; walking: boolean; stop: JudgeStop | null } | null {
  if (t < p.from || t >= p.to) return null;
  if (t < p.walkFrom) {
    // The lane in: from `start` to the lane's end by the walk's hour.
    const f = (t - p.from) / (p.walkFrom - p.from);
    return { spot: along(p.path, p.cum, p.start + (p.lane - p.start) * f), walking: true, stop: null };
  }
  let d = p.lane;
  let clock = p.walkFrom;
  for (const s of p.stops) {
    if (t < s.from) {
      const f = Math.max(0, Math.min(1, (t - clock) / (s.from - clock || 1)));
      return { spot: along(p.path, p.cum, d + (s.d - d) * f), walking: true, stop: null };
    }
    if (t < s.to) return { spot: s.at, walking: false, stop: s };
    d = s.d;
    clock = s.to;
  }
  return null;
}
