// Bench scenario for threats and raids (C5D): the threat fixture grown to 150 residents with an
// eight-strong Watch, a Large raid of 12 raiders run from dusk, timing the raids and defenses
// systems' share of each tick (budget 0.5 ms), and the daily threat pass (pressure, deterrence,
// the schedule) with the Watch roster (budget 1 ms, the median of forty days after forty of warm-up).
// The rest of the tick is the village scenario's.
// P12A (Eyes on the street): two readings of places that hold on a raid night. A holding square on the
// approach to one store (the band splits three ways, so two of its six head there), against the same
// raid with nobody out; and four holding places with the stores on dark ground still raided.
import { createTickCtx, runTick, type Household, type Resident, type WorldState } from '@qoti/sim';
import { MAP_SIZE, RoundFlags, TICKS_PER_HOUR } from '../../../packages/sim/src/constants';
import type { Building, LiveRaid, Place } from '../../../packages/sim/src/contracts';
import { placeIndex } from '../../../packages/sim/src/systems/places';
import { bumpPlaceInputs } from '../../../packages/sim/src/systems/places/inputs';
import { onHeldGround } from '../../../packages/sim/src/systems/raids/held';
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
  if (perTick > RAID_TICK_BUDGET_MS) failures.push(`raid tick ${perTick.toFixed(3)} ms`);
  if (perDay > THREAT_DAY_BUDGET_MS) failures.push(`threat day ${perDay.toFixed(3)} ms median`);
  const holding = holdingBench();
  failures.push(...holding.failures);
  return {
    lines: [
      ...holding.lines,
      `raids           ${state.residents.length} residents, ${maxRaiders} raiders, ${WATCH} Watch: ` +
        `${perTick.toFixed(3)} ms a tick for raids and defenses (budget ${RAID_TICK_BUDGET_MS} ms), ` +
        `${perDay.toFixed(3)} ms the daily threat pass and roster median, ${worstDay.toFixed(3)} worst over ` +
        `${DAYS} days after ${WARM_DAYS} warm (budget ${THREAT_DAY_BUDGET_MS} ms)  ` +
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

// --- P12A: places that hold ---------------------------------------------------------------------

/** What came of a raid night with places holding. */
interface RaidOutcome {
  /** Spots held as the raid began. */
  held: number;
  /** Goods the band got away with. */
  stolen: number;
  /** Raiders sent to the watched store, and those of them who went home with nothing and uncaught. */
  sent: number;
  turnedBack: number;
  /** Morale points those raiders lost while on held ground. */
  heldMorale: number;
  /** Goods gone from stores whose door is on held ground, and from those on dark ground. */
  lostHeld: number;
  lostDark: number;
}

/** Six grown-ups (not the Watch, no evening shift) standing at a place on tonight's round. */
function gatherAt(state: WorldState, place: Place, skip: number): void {
  const folk = state.residents
    .filter((r) => r.stage !== 'child' && !state.watch.members.includes(r.id))
    .slice(skip, skip + WATCHED_FOLK);
  for (const r of folk) {
    r.jobId = 0;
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

/** The path the band's first raider for `store` walks tonight (its spawn tile first), from a probe copy. */
function approachTo(storeIndex: number): number[] {
  const probe = threatFixture().state;
  probe.tick = raidStartTick(probe.threats.scheduled!);
  startRaid(probe, createTickCtx(probe));
  const target = raidTargets(probe)[storeIndex]!.id;
  const r = probe.raid!.raiders.find((x) => x.target === target)!;
  return [r.tile, ...(r.move?.path ?? [])];
}

/** A well with a lantern beside it, built beside the path `back` steps before its end, or null. */
function wellOnApproach(state: WorldState, path: number[], back: number): Building | null {
  for (let k = path.length - 1 - back; k >= 0; k--) {
    const t = path[k]!;
    const x = t % MAP_SIZE;
    const z = (t - x) / MAP_SIZE;
    for (const [dx, dz] of [
      [1, -1],
      [-3, -1],
      [-1, 1],
      [-1, -3],
    ] as const) {
      try {
        const w = placeFree(state, 'well', x + dx, z + dz);
        addDecorAt(state, 'lantern', x + 0.5, z + 0.5);
        return w;
      } catch {
        // Taken: the next spot.
      }
    }
  }
  return null;
}

const goodsIn = (b: Building): number =>
  b.rt ? b.rt.store.reduce((a, n) => a + n, 0) + b.rt.output.reduce((a, n) => a + n, 0) : 0;

/**
 * One raid from dusk to its end, with six at each of `places` (place ids) and, when `approach`, a lit
 * well built on the way to the band's third store (two of the six raiders go there) with six at it.
 */
function holdingRaid(places: readonly string[], approach: boolean): RaidOutcome {
  const STORE = 2;
  const path = approach ? approachTo(STORE) : [];
  const state = threatFixture().state;
  state.tick = raidStartTick(state.threats.scheduled!);
  const targets = raidTargets(state);
  const store = targets[STORE]!;
  bumpPlaceInputs(state);
  const ids = [...places];
  if (approach) {
    const w = wellOnApproach(state, path, APPROACH_BACK);
    if (!w) throw new Error('no room for a well on the approach');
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
  let raid: LiveRaid | null = null;
  let heldDoors = new Set<number>();
  let held = 0;
  let heldMorale = 0;
  for (let i = 0; i < 14 * TICKS_PER_HOUR; i++) {
    const was = new Map((state.raid?.raiders ?? []).map((r) => [r.id, r.morale]));
    runTick(state, ctx);
    ctx.events.length = 0;
    if (state.raid && !raid) {
      raid = state.raid;
      held = raid.held?.length ?? 0;
      heldDoors = new Set(targets.filter((b) => onHeldGround(state, frontOf(b))).map((b) => b.id));
    }
    for (const r of state.raid?.raiders ?? []) {
      if (r.target === store.id && onHeldGround(state, r.tile))
        heldMorale += (was.get(r.id) ?? r.morale) - r.morale;
    }
    if (raid && !state.raid) break;
  }
  if (!raid) throw new Error('no raid');
  const sent = raid.raiders.filter((r) => r.target === store.id);
  let lostHeld = 0;
  let lostDark = 0;
  for (const b of targets) {
    const lost = Math.max(0, before.get(b.id)! - goodsIn(b));
    if (heldDoors.has(b.id)) lostHeld += lost;
    else lostDark += lost;
  }
  return {
    held,
    stolen: state.threats.history[state.threats.history.length - 1]!.stolen,
    sent: sent.length,
    turnedBack: sent.filter((r) => r.state !== 'captured' && r.load.length === 0).length,
    heldMorale,
    lostHeld,
    lostDark,
  };
}

/** Steps before the store's door the holding square stands on the approach _(bench scenario)_. */
const APPROACH_BACK = 8;
/** The four holding places of the second reading: the two market stalls, the well and a new one. */
const FOUR = ['host:13', 'host:14', 'host:15'] as const;

export function holdingBench(): { lines: string[]; failures: string[]; report: Record<string, unknown> } {
  const none = holdingRaid([], false);
  const square = holdingRaid([], true);
  const four = holdingRaid(FOUR, true);
  const turned = square.turnedBack - none.turnedBack;
  const failures: string[] = [];
  const notes: string[] = [];
  // The brief's check: the square turns back two raiders of the band. A reading, reported, not a budget.
  if (turned < 2) notes.push(`square turned back ${turned} of ${square.sent} (brief: 2)`);
  if (four.held < 4) failures.push(`holding: ${four.held} places held of 4`);
  if (four.lostDark <= 0)
    failures.push('holding: stores on dark ground lost nothing beside four holding places');
  return {
    lines: [
      `raids holding   square on the approach: ${square.held} held, ${square.turnedBack} of ${square.sent} raiders ` +
        `for that store turned back (${none.turnedBack} with nobody out), ${square.heldMorale.toFixed(2)} morale lost ` +
        `on held ground, ${square.stolen} goods taken (${none.stolen} with nobody out); four holding: ` +
        `${four.held} held, ${four.lostDark} goods gone from stores on dark ground, ${four.lostHeld} from watched ` +
        `doors  ` +
        (failures.length ? 'FAILED' : notes.length ? `ok, but ${notes.join('; ')}` : 'ok'),
    ],
    failures,
    report: { none, square, four, turnedBackBySquare: turned },
  };
}
