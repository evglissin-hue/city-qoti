// The people in what the town has settled (docs/spec/23-two-at-the-table.md, 5): whoever has come to stand
// outside the hall while it is open, the fiddler by the tavern door until eleven and the walk home after,
// heads in the river on a warm afternoon, and the line at the stalls on the sixth morning. A pose provider
// (render/poses.ts, priority 17: under the festival, the moments and the musicians, over the doings by the
// hour). Everybody in it is a resident the sim has indoors, brought out for as long as the thing lasts;
// where they stand comes from the shared Mirror through seeded hashes, and the local clock only moves
// them. Nothing here writes sim state.
import { MOTION, STAND } from '@qoti/art';
import { AgentAnim, DAYS_PER_SEASON, TICKS_PER_HOUR, type MeetingView } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { customIn } from '../state/settled';
import { hash2 } from './coords';
import { bathingPlaces, boardSpot, stallsOf, stepsAt, type Bank, type CustomReads } from './customs';
import { along, dayOf, findPath, isBaby, seasonOf, tickAt, walkable, type Spot } from './moments';
import { standBy, type MusicReads } from './musicians';
import type { ExtraFigure, PoseFrame, PoseProvider, StagedPose } from './poses';
import { crowdSpots } from './proclamation';
import { groundY, WATER_Y, type SurfaceReader } from './surface';

const TAU = Math.PI * 2;
/** The agents layer's stride (tiles a walk cycle), and an easy pace home (tiles a tick). */
const STRIDE = 0.36;
const HOME_PACE = 0.05;
/** How far below the water's top a bather's feet are: the shoulders stay out. */
const WADE = 0.225;
/** Weather nobody stands about in. */
const FOUL: ReadonlySet<string> = new Set(['rain', 'storm', 'snow']);

/** One place in a scene, for somebody. */
export interface Part {
  key: string;
  scene: 'hall' | 'fiddle' | 'swim' | 'market';
  spot: Spot;
  /** Ticks. */
  from: number;
  to: number;
  /** Whose it is by right (a petitioner's own side of the board), when they are in. */
  who?: number;
  /** Their place in the scene, for turns and beats. */
  n: number;
  /** After `to`, the way home from here: where a path starts is where they stood. */
  home?: true;
}

/** Where a petitioner may stand by their end of the board, best first: how far along it, and out from it. */
const ENDS: readonly (readonly [along: number, out: number])[] = [
  [0.72, 0.22],
  [0.5, 0.4],
  [0.32, 0.55],
];

/** What each scene is, in the words of a resident's own card. */
const DOING: Readonly<Record<Part['scene'], string>> = {
  hall: 'Outside the hall, with an opinion',
  fiddle: 'By the tavern door, for one more song',
  swim: 'In the river',
  market: 'In the line at the stalls',
};

// --- The plan ------------------------------------------------------------------------------------------

function hallParts(m: CustomReads, view: MeetingView, day: number): Part[] {
  const { now } = view;
  if (!now || !view.open) return [];
  const b = boardSpot(m);
  if (!b) return [];
  const dx = Math.sin(b.heading);
  const dz = Math.cos(b.heading);
  const from = Math.max(tickAt(now.opens, 14), tickAt(day, 9));
  const to = tickAt(day, 20.5);
  const out: Part[] = [];
  // The two who brought it, one at each end of the board, facing whoever has come; or as near their end as
  // the wall beside it lets them.
  for (const i of [0, 1] as const) {
    const side = i === 0 ? -1 : 1;
    for (const [along, out1] of ENDS) {
      const x = b.x + dz * side * along + dx * out1;
      const z = b.z - dx * side * along + dz * out1;
      if (!walkable(m, x, z)) continue;
      out.push({
        key: `hall:by:${i}`,
        scene: 'hall',
        spot: { x, z, heading: b.heading - side * 0.35 },
        from,
        to,
        who: now.sides[i].by,
        n: i,
      });
      break;
    }
  }
  const front: Spot = { x: b.x + dx * 0.2, z: b.z + dz * 0.2, heading: b.heading };
  crowdSpots(m, front, dx, dz, 9).forEach((spot, i) =>
    out.push({ key: `hall:${i}`, scene: 'hall', spot, from: from + i * 9, to: to - i * 17, n: i + 2 }),
  );
  return out;
}

function fiddleParts(m: CustomReads, day: number): Part[] {
  if (!customIn(m, 'music-till-eleven')) return [];
  let tavern = null;
  for (const b of m.buildings.values())
    if (b.def === 'tavern' && b.stage === 'built' && (!tavern || b.id < tavern.id)) tavern = b;
  const at = tavern && standBy(m as unknown as MusicReads, tavern, 5, 1, 2);
  if (!at) return [];
  const from = tickAt(day, 19);
  const to = tickAt(day, 23);
  const out: Part[] = [{ key: 'fiddle:0', scene: 'fiddle', spot: at, from, to, n: 0, home: true }];
  crowdSpots(m, at, Math.sin(at.heading), Math.cos(at.heading), 4).forEach((spot, i) =>
    out.push({
      key: `fiddle:${i + 1}`,
      scene: 'fiddle',
      spot,
      from: from + 20 + i * 45,
      to: to - i * 6,
      n: i + 1,
      home: true,
    }),
  );
  return out;
}

function swimParts(m: CustomReads, day: number): Part[] {
  const banks: Bank[] = [];
  if (customIn(m, 'swim-anywhere')) banks.push(...bathingPlaces(m));
  if (customIn(m, 'bathing-steps')) {
    const s = stepsAt(m);
    if (s) banks.push(s, s, s);
  }
  const from = tickAt(day, 11);
  const to = tickAt(day, 18.5);
  return banks.map((b, i) => {
    // A body's length or two out from the bank, and to one side of the steps where there are three.
    const out = 1.15 + hash2(b.x + i, b.z, 101) * 0.55;
    const side = (hash2(b.x, b.z + i, 103) - 0.5) * 1.1;
    return {
      key: `swim:${i}`,
      scene: 'swim' as const,
      spot: {
        x: b.x + 0.5 + b.dx * out + b.dz * side,
        z: b.z + 0.5 + b.dz * out + b.dx * side,
        heading: hash2(b.x, i, 107) * TAU,
      },
      from: from + Math.round(hash2(i, day, 109) * 150),
      to: to - Math.round(hash2(i, day, 113) * 200),
      n: i,
    };
  });
}

function marketParts(m: CustomReads, day: number): Part[] {
  if (!customIn(m, 'market-on-the-sixth') || day % DAYS_PER_SEASON !== DAYS_PER_SEASON - 1) return [];
  const stall = stallsOf(m)[0];
  if (!stall) return [];
  const { x, z, dx, dz } = stall;
  // Along the front from the stall, whichever way has the more room, everybody facing the way it goes.
  let line: Spot[] = [];
  for (const s of [1, -1]) {
    const run: Spot[] = [];
    for (let i = 0; i < 7; i++) {
      const px = x + dx * 0.34 + dz * s * i * 0.33;
      const pz = z + dz * 0.34 - dx * s * i * 0.33;
      if (!walkable(m, px, pz)) break;
      const heading = i === 0 ? Math.atan2(-dx, -dz) : Math.atan2(-dz * s, dx * s);
      run.push({ x: px, z: pz, heading });
    }
    if (run.length > line.length) line = run;
  }
  return line.map((spot, i) => ({
    key: `market:${i}`,
    scene: 'market' as const,
    spot,
    from: tickAt(day, 8.6) + i * 14,
    to: tickAt(day, 13) - i * 40,
    n: i,
  }));
}

/** Everybody's places today. Pure: the same reads give the same places on both screens. */
export function planParts(m: CustomReads, tick: number): Part[] {
  const day = dayOf(tick);
  const view = m.meeting.value;
  if (!view) return [];
  const today = m.weather.value?.today ?? 'clear';
  const parts = today === 'storm' ? [] : hallParts(m, view, day);
  // After midnight nobody is still walking home from last night: they are quick about it.
  if (!FOUL.has(today)) parts.push(...fiddleParts(m, day), ...marketParts(m, day));
  if (!FOUL.has(today) && seasonOf(day) === 1) parts.push(...swimParts(m, day));
  return parts;
}

// --- How they stand -------------------------------------------------------------------------------------

/** Standing at ease, the weight going over from one leg to the other. */
function atEase(s: Spot, n: number, now: number, act: number = STAND.still): StagedPose {
  return {
    x: s.x,
    z: s.z,
    heading: s.heading + Math.sin(now * 0.23 + n * 2.1) * 0.12,
    motion: MOTION.stand,
    kind: act,
    phase: Math.sin(now * 0.37 + n * 1.7),
  };
}

const talking = (s: Spot, n: number, now: number): StagedPose => ({
  x: s.x,
  z: s.z,
  heading: s.heading,
  motion: MOTION.talk,
  phase: (now * 2.6 + n) % TAU,
});

export function partPose(p: Part, m: CustomReads, now: number, grown: boolean): StagedPose {
  const { spot, n } = p;
  switch (p.scene) {
    case 'hall': {
      // The two take turns, more or less; the rest listen, and one of them has a point as well.
      const turn = Math.floor(now / 5) % 3;
      if (n < 2) return turn === n ? talking(spot, n, now) : atEase(spot, n, now, STAND.hips);
      const beat = hash2(n, Math.floor(now / 6), 127);
      if (beat < 0.12)
        return {
          x: spot.x,
          z: spot.z,
          heading: spot.heading,
          motion: MOTION.clap,
          phase: (now * 5 + n) % TAU,
        };
      if (turn === 2 && beat > 0.72) return talking(spot, n, now);
      return atEase(spot, n, now, beat > 0.5 ? STAND.look : STAND.still);
    }
    case 'fiddle': {
      if (n === 0)
        return {
          x: spot.x,
          z: spot.z,
          heading: spot.heading,
          motion: MOTION.play,
          kind: 0,
          prop: 'fiddle',
          phase: (now * 2.8) % TAU,
        };
      if (hash2(n, Math.floor(now / 9), 131) < 0.4)
        return {
          x: spot.x,
          z: spot.z,
          heading: spot.heading,
          motion: MOTION.dance,
          phase: (now * 3 + n) % TAU,
        };
      return atEase(spot, n, now);
    }
    case 'swim': {
      // Round and about, slowly, with the current and against it.
      const a = now * 0.16 + n * 1.9;
      const x = spot.x + Math.sin(a) * 0.3;
      const z = spot.z + Math.cos(a * 0.8) * 0.3;
      const deep = WATER_Y - groundY(m as unknown as SurfaceReader, x, z);
      const wave = hash2(n, Math.floor(now / 7), 137) < 0.22;
      return {
        x,
        z,
        heading: Math.atan2(Math.cos(a), -Math.sin(a * 0.8)),
        motion: wave ? MOTION.wave : MOTION.stand,
        phase: wave ? (now * 4) % TAU : 0,
        lift: deep - WADE * (grown ? 1 : 0.72) + Math.sin(now * 1.3 + n) * 0.012,
      };
    }
    default: {
      const pose =
        n > 0 && hash2(n, Math.floor(now / 8), 139) < 0.25 ? talking(spot, n, now) : atEase(spot, n, now);
      return n % 2 === 0 ? { ...pose, prop: 'marketbasket' } : pose;
    }
  }
}

// --- Who -----------------------------------------------------------------------------------------------

/** Somebody's walk home at the end of an evening: the way, and its length so far at each point. */
interface Walk {
  path: [number, number][];
  cum: number[];
  from: number;
}

const cast = new Map<string, number>();
const partOf = new Map<number, Part>();
const walks = new Map<number, Walk | null>();
let parts: Part[] = [];
let key = '';
let tickF = 0;
let lastTick = -1;
let lastAt = 0;

function smoothTick(m: Mirror, now: number): number {
  const tick = m.tick.value;
  if (tick !== lastTick) {
    lastTick = tick;
    lastAt = now;
  }
  const { speed } = m.clock.value;
  return tick + Math.min(Math.max(0, now - lastAt) * 10 * speed, 1.5 * speed);
}

/** How long a walk home may take before they are in, whatever the way. */
const HOME_TICKS = 0.9 * TICKS_PER_HOUR;

const lasts = (p: Part): number => (p.home ? p.to + HOME_TICKS : p.to);

/** The next resident for a part: at home or at work indoors, those with nothing on first. */
function understudy(m: Mirror, p: Part, outdoors: ReadonlySet<number>): number | null {
  const today = dayOf(m.tick.value);
  let best: number | null = null;
  let bestK = Infinity;
  for (const r of m.residents.values()) {
    if (partOf.has(r.id) || outdoors.has(r.id) || isBaby(r, today)) continue;
    if (p.who === r.id) return r.id;
    if (p.scene === 'fiddle' && r.stage === 'child') continue;
    const k = hash2(r.id, today * 7 + p.n, p.scene.length * 11) + (r.jobId && p.scene !== 'fiddle' ? 1 : 0);
    if (k < bestK) {
      bestK = k;
      best = r.id;
    }
  }
  return best;
}

function walkHome(m: Mirror, id: number, p: Part): Walk | null {
  const known = walks.get(id);
  if (known !== undefined) return known;
  const r = m.residents.get(id);
  const home = r && m.buildings.get(r.homeId);
  const way = home
    ? findPath(
        m as unknown as CustomReads,
        [Math.floor(p.spot.x), Math.floor(p.spot.z)],
        [Math.floor(home.x + 0.5), Math.floor(home.z + 0.5)],
        3000,
      )
    : null;
  let walk: Walk | null = null;
  if (way && way.length > 1) {
    const path: [number, number][] = [[p.spot.x, p.spot.z], ...way.slice(1)];
    const cum = [0];
    for (let i = 1; i < path.length; i++)
      cum.push(cum[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]));
    walk = { path, cum, from: p.to };
  }
  walks.set(id, walk);
  return walk;
}

function poseOf(m: Mirror, id: number, p: Part, now: number): StagedPose | null {
  if (tickF < p.from || tickF >= lasts(p)) return null;
  const grown = m.residents.get(id)?.stage !== 'child';
  if (tickF < p.to) return partPose(p, m as unknown as CustomReads, now, grown);
  const w = walkHome(m, id, p);
  if (!w) return null;
  const d = (tickF - w.from) * HOME_PACE;
  if (d >= w.cum[w.cum.length - 1]!) return null;
  const s = along(w.path, w.cum, d);
  return {
    x: s.x,
    z: s.z,
    heading: s.heading,
    motion: AgentAnim.walk,
    phase: ((d / STRIDE) * TAU) % TAU,
    prop: p.n === 0 ? undefined : 'lantern',
  };
}

/** What somebody staged here is doing, for their own card, or null: the sim has them at home. */
export function stagedCustomDoing(id: number): string | null {
  const p = partOf.get(id);
  if (!p) return null;
  return tickF < p.to ? DOING[p.scene] : 'Walking home under the lamps';
}

export const customPoses: PoseProvider = {
  id: 'customs',
  priority: 17,
  frame(f: PoseFrame): boolean {
    const m = f.mirror;
    const view = m.meeting.value;
    if (!view) return false;
    tickF = smoothTick(m, f.now);
    const { now, settled, open } = view;
    const next = `${dayOf(m.tick.value)}:${now?.petition}:${open}:${settled.length}:${m.revision.value}:${m.weather.value?.today}`;
    if (next !== key) {
      key = next;
      parts = planParts(m as unknown as CustomReads, m.tick.value);
      // Whoever has a part that is still there keeps it.
      const there = new Map(parts.map((p) => [p.key, p]));
      partOf.clear();
      walks.clear();
      for (const [k, id] of cast) {
        const p = there.get(k);
        if (p) partOf.set(id, p);
        else cast.delete(k);
      }
    }
    return parts.some((p) => tickF >= p.from && tickF < lasts(p));
  },
  pose(id: number, _x: number, _z: number, f: PoseFrame): StagedPose | null {
    const p = partOf.get(id);
    return p ? poseOf(f.mirror, id, p, f.now) : null;
  },
  extras(f: PoseFrame, out: ExtraFigure[]): void {
    const m = f.mirror;
    for (const p of parts) {
      const on = tickF >= p.from && tickF < lasts(p);
      let id = cast.get(p.key);
      // Gone home, gone out on business of their own, or gone for good: somebody else may have the place.
      if (id !== undefined && (!on || f.outdoors.has(id) || !m.residents.has(id))) {
        cast.delete(p.key);
        partOf.delete(id);
        walks.delete(id);
        id = undefined;
      }
      if (!on) continue;
      if (id === undefined) {
        // Nobody joins a walk home half way.
        const found = tickF < p.to ? understudy(m, p, f.outdoors) : null;
        if (found === null) continue;
        id = found;
        cast.set(p.key, id);
        partOf.set(id, p);
      }
      const pose = poseOf(m, id, p, f.now);
      if (pose) out.push({ id, x: pose.x, z: pose.z, heading: pose.heading });
    }
  },
};

/** Tests: everybody goes home. */
export function resetCustomPoses(): void {
  cast.clear();
  partOf.clear();
  walks.clear();
  parts = [];
  key = '';
}
