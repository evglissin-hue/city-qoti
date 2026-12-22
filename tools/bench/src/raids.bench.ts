// Bench scenario for threats and raids: the threat fixture grown to 150 residents with an
// eight-strong Watch, a Large raid of 12 raiders run from dusk, timing the raids and defenses
// systems' share of each tick (budget 0.5 ms), and the daily threat pass (pressure, deterrence,
// the schedule) with the Watch roster (budget 1 ms, the median of forty days after forty of warm-up).
// The rest of the tick is the village scenario's.
// Eyes on the street: two readings of places that hold on a raid night. A holding square on the
// approach to one store (the band splits three ways, so two of its six head there), against the same
// raid with nobody out; and four holding places with the stores on dark ground still raided.
import { held } from './budget';
import { createTickCtx, runTick, type Household, type Resident, type WorldState } from '@qoti/sim';
import { MAP_SIZE, RoundFlags, TICKS_PER_HOUR } from '../../../packages/sim/src/constants';
import type { Building, Place, Raider } from '../../../packages/sim/src/contracts';
import { placeIndex } from '../../../packages/sim/src/systems/places';
import { bumpPlaceInputs } from '../../../packages/sim/src/systems/places/inputs';
import { HELD_NERVE, onHeldGround } from '../../../packages/sim/src/systems/raids/held';
import { raidTargets, startRaid } from '../../../packages/sim/src/systems/raids/run';
import { dayIndex } from '../../../packages/sim/src/systems/residents/time';
import { frontOf, raidStartTick } from '../../../packages/sim/src/systems/threats/api';
import { WATCHED_FOLK } from '../../../packages/sim/src/systems/threats/watched';
import { addDecorAt, placeFree } from '../../../packages/sim/test/fixtures/seasonsPlace';
import { threatFixture } from '../../../packages/sim/test/fixtures/threat';
import { withoutSystems } from '../../../packages/sim/src/systems';
import { defenses } from '../../../packages/sim/src/systems/defenses';
import { raids } from '../../../packages/sim/src/systems/raids';
import { threatDay } from '../../../packages/sim/src/systems/threats/pressure';
import { rosterDay } from '../../../packages/sim/src/systems/watch';

export const RAID_TICK_BUDGET_MS = 0.5;
export const THREAT_DAY_BUDGET_MS = 1;
const RESIDENTS = 150;
const RAIDERS = 12;
const WATCH = 8;
/** Ticks of the raid timed (three in-game hours from dusk, the busy part). */
const TICKS = 600;
/** Threat days timed, after days of warm-up (the pass runs once a day, so the JIT needs a few). */
const DAYS = 40;
const WARM_DAYS = 40;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

/** Grows a town to `n` residents with households of three copied from its own. */
function grow(state: WorldState, n: number): void {
  let k = 0;
  const base = state.households.length;
  while (state.residents.length < n) {
    const src = state.households[k++ % base]!;
    const h: Household = {
      ...src,
      id: state.nextId++,
      members: [],
      pantry: [...src.pantry],
      recentFoods: [],
    };
    for (let i = 0; i < 3 && state.residents.length < n; i++) {
      const proto = state.residents.find((r) => r.householdId === src.id) ?? state.residents[0]!;
      const r: Resident = {
        ...proto,
        id: state.nextId++,
        householdId: h.id,
        jobId: 0,
        inside: proto.inside,
        move: null,
        needs: [...proto.needs],
        modifiers: [],
        friends: [],
        traits: [...proto.traits],
        history: [],
      };
      delete r.watch;
      delete r.partner;
      state.residents.push(r);
      h.members.push(r.id);
    }
    state.households.push(h);
  }
}

export function raidsBench(): { lines: string[]; failures: string[]; report: Record<string, unknown> } {
  const f = threatFixture();
  const state = f.state;
  grow(state, RESIDENTS);
  const adults = state.residents.filter((r) => r.stage === 'adult').slice(0, WATCH);
  state.watch.members = adults.map((r) => r.id).sort((a, b) => a - b);
  for (const r of adults) r.watch = { dutyDay: 0, shakenUntil: 0 };
  const s = state.threats.scheduled!;
  s.strength = RAIDERS;
  s.band = 'large';

  // The daily threat pass and the roster, timed a day at a time; the median is held to the budget, as
  // the other benches' are. The worst case every day: the network changed, so the raiders' reach is
  // flooded afresh, and the pressure rose, so the threat view goes out (left to rise, it tops out
  // within thirty days and the view stops going). Days of warm-up come first, untimed, so the timing
  // is not the JIT's: one day was too few, the twenty after it ran at up to eight times the warm
  // cost, and their average was the reading.
  const dctx = createTickCtx(state);
  const pressure = state.threats.pressure;
  const dayMs: number[] = [];
  for (let i = 0; i < WARM_DAYS + DAYS; i++) {
    state.networkVersion += 1;
    state.threats.pressure = pressure;
    const t0 = performance.now();
    threatDay(state, dctx);
    rosterDay(state, dctx);
    if (i >= WARM_DAYS) dayMs.push(performance.now() - t0);
    dctx.events.length = 0;
  }
  const perDay = median(dayMs);
  const worstDay = Math.max(...dayMs);
  state.threats.scheduled = s;
  state.threats.pressure = 2000;
  state.watch.members = adults.map((r) => r.id).sort((a, b) => a - b);

  // The raid, from dusk.
  state.tick = raidStartTick(s);
  const ctx = createTickCtx(state);
  let raidMs = 0;
  let ticks = 0;
  let maxRaiders = 0;
  withoutSystems(['raids', 'defenses'], () => {
    for (let i = 0; i < TICKS; i++) {
      runTick(state, ctx);
      state.tick -= 1;
      const t0 = performance.now();
      raids.tick(state, ctx);
      defenses.tick(state, ctx);
      raidMs += performance.now() - t0;
      state.tick += 1;
      ticks++;
      maxRaiders = Math.max(maxRaiders, state.raid?.raiders.length ?? 0);
      ctx.events.length = 0;
      if (i > 10 && !state.raid) break;
    }
  });
  const perTick = raidMs / ticks;
  const failures: string[] = [];
  const tickHeld = held('raids, a tick', perTick, RAID_TICK_BUDGET_MS);
  const dayHeld = held('raids, the daily threat pass', perDay, THREAT_DAY_BUDGET_MS);
  if (!tickHeld.pass) failures.push(`raid tick ${perTick.toFixed(3)} ms${tickHeld.at}`);
  if (!dayHeld.pass) failures.push(`threat day ${perDay.toFixed(3)} ms median${dayHeld.at}`);
  const holding = holdingBench();
  failures.push(...holding.failures);
  return {
    lines: [
      ...holding.lines,
      `raids           ${state.residents.length} residents, ${maxRaiders} raiders, ${WATCH} Watch: ` +
        `${perTick.toFixed(3)} ms a tick for raids and defenses (budget ${RAID_TICK_BUDGET_MS} ms)${tickHeld.at}, ` +
        `${perDay.toFixed(3)} ms the daily threat pass and roster median, ${worstDay.toFixed(3)} worst over ` +
        `${DAYS} days after ${WARM_DAYS} warm (budget ${THREAT_DAY_BUDGET_MS} ms)${dayHeld.at}  ` +
        (failures.length ? 'OVER BUDGET' : 'ok'),
    ],
    failures,
    report: {
      residents: state.residents.length,
      raiders: maxRaiders,
      msPerRaidTick: perTick,
      msPerThreatDay: perDay,
      worstMsPerThreatDay: worstDay,
      holding: holding.report,
    },
  };
}

// --- Places that hold ---------------------------------------------------------------------

/** What came of a raid night with places holding. */
interface RaidOutcome {
  /** Spots held as the raid began. */
  held: number;
  /** Goods the band got away with. */
  stolen: number;
  /** Raiders sent to the watched store, and those of them who went home with nothing and uncaught. */
  sent: number;
  turnedBack: number;
  /** Those of them caught: a posted Watch member keeps the store's door (Ruling 49). */
  captured: number;
  /**
   * The morale each raider for the watched store had as his next step was onto holding ground (the
   * moment the nerve rule reads it), in the order they got there; with nobody out, as he reached the
   * store's door.
   */
  arrived: number[];
  /** Goods gone from stores whose door is on holding ground, and from those on dark ground. */
  lostHeld: number;
  lostDark: number;
}

/** Six grown-ups (not the Watch) standing at a place on tonight's round, jobs and all. */
function gatherAt(state: WorldState, place: Place, skip: number): void {
  const folk = state.residents
    .filter((r) => r.stage !== 'child' && !state.watch.members.includes(r.id))
    .slice(skip, skip + WATCHED_FOLK);
  for (const r of folk) {
    r.inside = 0;
    r.move = null;
    r.tile = place.tile;
    r.activity = { kind: 'leisure', tile: place.tile };
    r.roundDay = dayIndex(state.tick);
    r.roundEvening = 0;
    r.round = [
      {
        place: place.id,
        kind: place.kinds[0]!,
        tile: place.tile,
        draw: 0,
        flags: RoundFlags.arrived | RoundFlags.standing,
        arrived: state.tick,
      },
    ];
  }
}

/** A well with a lantern beside it, built so its ground covers `door` (a store's door), or null. */
function wellAtDoor(state: WorldState, door: number): Building | null {
  const x = door % MAP_SIZE;
  const z = (door - x) / MAP_SIZE;
  // Nearest spots first: the well's ground (two tiles round it) must take in the door.
  for (let d = 1; d <= 3; d++) {
    for (let dz = -d - 2; dz <= d; dz++) {
      for (let dx = -d - 2; dx <= d; dx++) {
        try {
          const w = placeFree(state, 'well', x + dx, z + dz);
          addDecorAt(state, 'lantern', x + 0.5, z + 0.5);
          return w;
        } catch {
          // Taken: the next spot.
        }
      }
    }
  }
  return null;
}

const goodsIn = (b: Building): number =>
  b.rt ? b.rt.store.reduce((a, n) => a + n, 0) + b.rt.output.reduce((a, n) => a + n, 0) : 0;

/** True when the raider's next step is from ordinary ground onto holding ground (run.ts's nerve test). */
function stepsOntoHeld(state: WorldState, r: Raider): boolean {
  const m = r.move;
  if (!m || m.step >= m.path.length) return false;
  return onHeldGround(state, m.path[m.step]!) && !onHeldGround(state, r.tile);
}

/**
 * One raid from dusk to its end with the fixture's defenses (the palisade and gate, the lantern line,
 * the watchtower, five of the Watch), six at each of `places` (place ids) and, when `square`, a lit
 * well at the door of the band's first store (two of the six raiders go there) with six at it. The
 * raid is judged as it starts, before anyone thinks that tick: the six are there at 18:00.
 */
function holdingRaid(places: readonly string[], square: boolean): RaidOutcome {
  const state = threatFixture().state;
  state.tick = raidStartTick(state.threats.scheduled!);
  // Signed on, as the 05:30 roster leaves a played town's Watch, so the turn-out holds them to
  // their guard points instead of the day table sending them home.
  for (const id of state.watch.members) {
    const r = state.residents.find((x) => x.id === id);
    if (r) r.watch = { dutyDay: 0, shakenUntil: 0 };
  }
  const targets = raidTargets(state);
  const store = targets[0]!;
  bumpPlaceInputs(state);
  const ids = [...places];
  if (square) {
    const w = wellAtDoor(state, frontOf(store));
    if (!w) throw new Error('no room for a well at the door');
    state.networkVersion += 1;
    bumpPlaceInputs(state);
    ids.unshift(`host:${w.id}`);
  }
  let skip = 0;
  for (const id of ids) {
    const place = placeIndex(state).places.find((p) => p.id === id);
    if (!place) throw new Error(`no place ${id}`);
    gatherAt(state, place, skip);
    skip += WATCHED_FOLK;
  }
  const before = new Map(targets.map((b) => [b.id, goodsIn(b)]));
  const ctx = createTickCtx(state);
  startRaid(state, ctx);
  const raid = state.raid!;
  const heldDoors = new Set(targets.filter((b) => onHeldGround(state, frontOf(b))).map((b) => b.id));
  const sent = raid.raiders.filter((r) => r.target === store.id);
  const arrived = new Map<number, number>();
  const door = frontOf(store);
  for (let i = 0; i < 14 * TICKS_PER_HOUR && state.raid; i++) {
    for (const r of sent) {
      if (arrived.has(r.id) || r.state !== 'approach') continue;
      const next = r.move && r.move.step < r.move.path.length ? r.move.path[r.move.step] : -1;
      if (square ? stepsOntoHeld(state, r) : next === door) arrived.set(r.id, r.morale);
    }
    runTick(state, ctx);
    ctx.events.length = 0;
  }
  let lostHeld = 0;
  let lostDark = 0;
  for (const b of targets) {
    const lost = Math.max(0, before.get(b.id)! - goodsIn(b));
    if (heldDoors.has(b.id)) lostHeld += lost;
    else lostDark += lost;
  }
  return {
    held: raid.held?.length ?? 0,
    stolen: state.threats.history[state.threats.history.length - 1]!.stolen,
    sent: sent.length,
    turnedBack: sent.filter((r) => r.state !== 'captured' && r.load.length === 0).length,
    captured: sent.filter((r) => r.state === 'captured').length,
    arrived: [...arrived.values()],
    lostHeld,
    lostDark,
  };
}

/** The four holding places of the second reading: the square at the door, the two stalls and the well. */
const FOUR = ['host:13', 'host:14', 'host:15'] as const;

export function holdingBench(): { lines: string[]; failures: string[]; report: Record<string, unknown> } {
  const none = holdingRaid([], false);
  const square = holdingRaid([], true);
  const four = holdingRaid(FOUR, true);
  // Nerve against raiders turned back at the square, from the morale they reached it with.
  const table = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9].map(
    (n) => [n, square.arrived.filter((m) => m < n).length] as const,
  );
  const failures: string[] = [];
  if (square.held < 1) failures.push('holding: the square at the door did not hold');
  // A posted member keeps its door (Ruling 49), so the raiders sent for the square's store are
  // captured at the door when the square has not already turned them back: either way they leave
  // with nothing, and nothing is lost from a holding door.
  const empty = square.turnedBack + square.captured;
  if (empty !== square.sent)
    failures.push(
      `holding: ${square.sent - empty} of ${square.sent} raiders for the square's store got away with goods`,
    );
  if (square.lostHeld > 0 || four.lostHeld > 0)
    failures.push(`holding: ${square.lostHeld} and ${four.lostHeld} goods gone from holding doors`);
  if (none.turnedBack !== 0) failures.push(`holding: ${none.turnedBack} turned back with nobody out`);
  if (four.held < 4) failures.push(`holding: ${four.held} places held of 4`);
  if (four.lostDark <= 0)
    failures.push('holding: stores on dark ground lost nothing beside four holding places');
  const m = (xs: number[]) => (xs.length ? xs.map((x) => x.toFixed(2)).join(' and ') : 'none');
  return {
    lines: [
      `raids holding   square at the first store's door (nerve ${HELD_NERVE}): ${square.turnedBack} of ` +
        `${square.sent} raiders for it turned back and ${square.captured} captured at the door ` +
        `(${none.turnedBack} turned back with nobody out), arriving with morale ` +
        `${m(square.arrived)} (${m(none.arrived)} at the door with nobody out); ${square.stolen} goods taken ` +
        `(${none.stolen} with nobody out); nerve 5 to 9 turns back ${table.map(([n, k]) => `${n}:${k}`).join(' ')}; ` +
        `four holding: ${four.held} held, ${four.lostDark} goods gone from stores on dark ground, ` +
        `${four.lostHeld} from holding doors  ` +
        (failures.length ? 'FAILED' : 'ok'),
    ],
    failures,
    report: { none, square, four, nerve: HELD_NERVE, table },
  };
}
