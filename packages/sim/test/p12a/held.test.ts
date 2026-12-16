// P12A, Eyes on the street: places that hold on a raid night (systems/raids/held.ts), the raiders'
// plans round them (grid.ts), the drain on held ground (systems/defenses), the bell and the fright
// (systems/watch/overrides, run.ts), and both seats reading the same night.
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, RoundFlags, TICKS_PER_HOUR, WATCHED } from '../../src/constants';
import type { Place, RaidHeld, Resident, SimEvent, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { defenseTick, HELD_DRAIN } from '../../src/systems/defenses';
import { placeIndex } from '../../src/systems/places';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { HELD_STEP_COST, raiderGrid } from '../../src/systems/raids/grid';
import { grownTiles, HOLD_UNTIL_HOUR, judgeHeld } from '../../src/systems/raids/held';
import {
  firstRaiderPath,
  FRIGHT_RANGE,
  raidTargets,
  raidTick,
  startRaid,
  UNIT,
} from '../../src/systems/raids/run';
import { findPath } from '../../src/systems/movement/astar';
import { dayIndex } from '../../src/systems/residents/time';
import { frontOf, raidStartTick } from '../../src/systems/threats/api';
import { WATCHED_FOLK, WATCHED_PLACE_REACH, watchedTiles } from '../../src/systems/threats/watched';
import { createTickCtx, runTick } from '../../src/turn';
import { bellIndoors } from '../../src/systems/watch/overrides';
import { raidView } from '../../src/view/seasons';
import { placeFree } from '../fixtures/seasonsPlace';
import { raidAtDusk, threatFixture } from '../fixtures/threat';

const S = MAP_SIZE;

/** A place by id (the threat fixture's well, `host:15`, stands in lantern light; `host:25` in the dark). */
function placeOf(s: WorldState, id: string): Place {
  bumpPlaceInputs(s);
  const p = placeIndex(s).places.find((x) => x.id === id);
  expect(p, id).toBeDefined();
  return p!;
}

/** Grown-ups who are not in the Watch, `n` of them, standing at a place on tonight's round. */
function gather(s: WorldState, place: Place, n: number, skip = 0): Resident[] {
  const folk = s.residents
    .filter((r) => r.stage !== 'child' && !s.watch.members.includes(r.id))
    .slice(skip, skip + n);
  expect(folk).toHaveLength(n);
  for (const r of folk) {
    const tile = place.tile;
    r.inside = 0;
    r.move = null;
    r.tile = tile;
    r.activity = { kind: 'leisure', tile };
    r.roundDay = dayIndex(s.tick);
    r.roundEvening = 0;
    r.round = [
      {
        place: place.id,
        kind: place.kinds[0]!,
        tile,
        draw: 0,
        flags: RoundFlags.arrived | RoundFlags.standing,
        arrived: s.tick,
      },
    ];
  }
  return folk;
}

/** The threat fixture at the raid's start, with `n` folk at a place. */
function dusk(id: string, n: number): { s: WorldState; place: Place; folk: Resident[] } {
  const s = threatFixture().state;
  s.tick = raidStartTick(s.threats.scheduled!);
  const place = placeOf(s, id);
  const folk = gather(s, place, n);
  return { s, place, folk };
}

describe('judged as the raid starts', () => {
  it('a place with six there and a lit tile holds; its ground and its folk are on the live raid', () => {
    const { s, place, folk } = dusk('host:15', WATCHED_FOLK);
    const flags = watchedTiles(s);
    expect(grownTiles(place.tiles, WATCHED_PLACE_REACH).some((t) => flags[t]! & WATCHED.lit)).toBe(true);
    const ctx = createTickCtx(s);
    startRaid(s, ctx);
    const held = s.raid!.held!;
    expect(held.map((h) => h.id)).toEqual(['host:15']);
    expect(held[0]!.folk).toEqual(folk.map((r) => r.id).sort((a, b) => a - b));
    expect(held[0]!.tiles).toEqual(grownTiles(place.tiles, WATCHED_PLACE_REACH));
    // Grown by the reach: a square two tiles out from each of its own.
    const x = place.tile % S;
    const z = Math.floor(place.tile / S);
    expect(held[0]!.tiles).toContain((z + WATCHED_PLACE_REACH) * S + x + WATCHED_PLACE_REACH);
    // The card says so, by name.
    const started = ctx.events.find((e: SimEvent) => e.e === 'raid.started') as Extract<
      SimEvent,
      { e: 'raid.started' }
    >;
    expect(started.r.held).toHaveLength(1);
    expect(started.r.held![0]!.folk).toBe(WATCHED_FOLK);
    expect(started.r.held![0]!.name.length).toBeGreaterThan(0);
    expect(started.r.held![0]!.name).not.toBe('a corner of the town');
  });

  it('five there is not enough, and six in the dark is not either', () => {
    const five = dusk('host:15', WATCHED_FOLK - 1);
    startRaid(five.s, createTickCtx(five.s));
    expect(five.s.raid!.held).toEqual([]);
    const dark = dusk('host:25', WATCHED_FOLK);
    const flags = watchedTiles(dark.s);
    expect(grownTiles(dark.place.tiles, WATCHED_PLACE_REACH).some((t) => flags[t]! & WATCHED.lit)).toBe(
      false,
    );
    startRaid(dark.s, createTickCtx(dark.s));
    expect(dark.s.raid!.held).toEqual([]);
    expect(raidView(dark.s)!.held).toEqual([]);
  });

  it('the Watch is never counted among the folk (they go to their posts)', () => {
    const { s, place } = dusk('host:15', WATCHED_FOLK - 1);
    const member = findById(s.residents, s.watch.members[0]!)!;
    member.tile = place.tile;
    member.inside = 0;
    member.move = null;
    member.activity = { kind: 'leisure', tile: place.tile };
    member.roundDay = dayIndex(s.tick);
    member.round = [
      {
        place: place.id,
        kind: place.kinds[0]!,
        tile: place.tile,
        draw: 0,
        flags: RoundFlags.arrived | RoundFlags.standing,
        arrived: s.tick,
      },
    ];
    expect(judgeHeld(s).flatMap((h) => h.folk)).not.toContain(member.id);
  });

  it('nothing holds outside the holding hours', () => {
    const { s } = dusk('host:15', WATCHED_FOLK);
    expect(judgeHeld(s)).toHaveLength(1);
    s.tick += (HOLD_UNTIL_HOUR - 18) * TICKS_PER_HOUR;
    expect(judgeHeld(s)).toEqual([]);
  });

  it('a held place is never a raid target itself', () => {
    const s = threatFixture().state;
    const first = raidTargets(s)[0]!;
    const held: RaidHeld[] = [{ id: `host:${first.id}`, tiles: [frontOf(first)], folk: [] }];
    expect(raidTargets(s, held).map((b) => b.id)).not.toContain(first.id);
    const door: RaidHeld[] = [{ id: `door:${first.id}`, tiles: [frontOf(first)], folk: [] }];
    expect(raidTargets(s, door).map((b) => b.id)).not.toContain(first.id);
  });
});

describe('the folk hold the spot', () => {
  it('the bell sends everyone else indoors; the folk at a holding place stay out, then walk home at 23:00', () => {
    const { s, folk } = dusk('host:15', WATCHED_FOLK);
    placeFree(s, 'bell-tower', 120, 40);
    // Someone else out on a stroll in the lane.
    const other = s.residents.find(
      (r) => r.stage !== 'child' && !s.watch.members.includes(r.id) && !folk.includes(r),
    )!;
    other.inside = 0;
    other.move = null;
    other.tile = 52 * S + 70;
    other.activity = { kind: 'stroll', tile: other.tile };
    const ctx = createTickCtx(s);
    runTick(s, ctx);
    expect(s.raid?.bell).toBe(true);
    expect(s.raid!.held!.map((h) => h.id)).toEqual(['host:15']);
    const spots = new Map(folk.map((r) => [r.id, r.tile]));
    for (let i = 0; i < TICKS_PER_HOUR; i++) runTick(s, ctx);
    for (const r of folk) {
      expect(r.inside, `${r.id}`).toBe(0);
      expect(r.tile).toBe(spots.get(r.id));
      expect(r.activity.kind).toBe('leisure');
    }
    expect(['home', 'goHome']).toContain(other.activity.kind);
    // Their evening counts: the stop they were at is still theirs, arrived.
    for (const r of folk) expect(r.round![0]!.flags & RoundFlags.arrived).toBeTruthy();
    // Still holding at 22:59; at 23:00 the spot lets go (the card hears of it), and they head home.
    expect(s.raid, 'the raid is still on').not.toBeNull();
    s.tick = s.raid!.startTick + (HOLD_UNTIL_HOUR - 18) * TICKS_PER_HOUR - 1;
    expect(s.raid!.held).toHaveLength(1);
    ctx.events.length = 0;
    runTick(s, ctx);
    expect(s.raid!.held).toEqual([]);
    expect(ctx.events.some((e: SimEvent) => e.e === 'raid.updated' && (e.r.held ?? []).length === 0)).toBe(
      true,
    );
    for (let i = 0; i < 40; i++) runTick(s, ctx);
    for (const r of folk) expect(['home', 'goHome']).toContain(r.activity.kind);
  }, 120000);

  it('when the raid ends before 23:00, the hold ends with it and the evening carries on as any other', () => {
    const { s, folk } = dusk('host:15', WATCHED_FOLK);
    const ctx = createTickCtx(s);
    runTick(s, ctx);
    expect(s.raid!.held).toHaveLength(1);
    for (const r of folk) expect(bellIndoors(s, r, 18)).toEqual({ kind: 'leisure', tile: r.tile });
    for (const r of s.raid!.raiders) r.state = 'gone';
    runTick(s, ctx);
    expect(s.raid).toBeNull();
    for (const r of folk) expect(bellIndoors(s, r, 18)).toBeNull();
  });

  it('held folk take no fright with a raider beside them; a neighbor on dark ground does', () => {
    const { s, folk } = dusk('host:15', WATCHED_FOLK);
    const ctx = createTickCtx(s);
    startRaid(s, ctx);
    const near = folk[0]!.tile;
    const r = s.raid!.raiders[0]!;
    r.tile = near + 1;
    r.move = null;
    r.state = 'loot';
    const other = s.residents.find(
      (x) => x.stage !== 'child' && !s.watch.members.includes(x.id) && !folk.includes(x),
    )!;
    other.inside = 0;
    other.move = null;
    other.tile = near + 2;
    expect(Math.abs((other.tile % S) - (r.tile % S))).toBeLessThanOrEqual(FRIGHT_RANGE);
    while (s.tick % 20 !== 0) s.tick += 1;
    raidTick(s, ctx);
    const fright = (x: Resident) => x.modifiers.some((m) => m.kind === 'fright');
    for (const f of folk) expect(fright(f)).toBe(false);
    expect(fright(other)).toBe(true);
  });
});

describe('the raiders', () => {
  it('plan round held ground when another way is as short, and pay its step cost on it', () => {
    const d = raidAtDusk();
    const s = d.state;
    s.raid!.held = [];
    // Open ground: a walk two tiles right and six down with many shortest ways (the first found).
    let from = -1;
    let to = -1;
    let before: number[] = [];
    for (let z = 10; z < S - 10 && from < 0; z += 3) {
      for (let x = 10; x < S - 10; x += 3) {
        const a = z * S + x;
        const b = (z + 6) * S + x + 2;
        const p = findPath(raiderGrid(s), s.map.height, a, b);
        const plain = p && p.every((t) => raiderGrid(s).cost[t] === raiderGrid(s).cost[a]);
        if (p && p.length === 8 && plain) {
          from = a;
          to = b;
          before = p;
          break;
        }
      }
    }
    expect(from).toBeGreaterThanOrEqual(0);
    const mid = before.slice(0, -1);
    const base = raiderGrid(s).cost[mid[2]!]!;
    s.raid!.held = [{ id: 'host:99999', tiles: [...mid].sort((a, b) => a - b), folk: [] }];
    expect(raiderGrid(s).cost[mid[2]!]).toBe(base + HELD_STEP_COST);
    const after = findPath(raiderGrid(s), s.map.height, from, to)!;
    expect(after).toHaveLength(before.length);
    for (const t of after.slice(0, -1)) expect(mid).not.toContain(t);
    // With no way round (a band of held ground right across the map), they cross it.
    const band: number[] = [];
    const z0 = Math.floor(from / S) + 2;
    for (let z = z0; z <= z0 + 2; z++) for (let x = 0; x < S; x++) band.push(z * S + x);
    s.raid!.held = [{ id: 'host:99999', tiles: band, folk: [] }];
    const across = findPath(raiderGrid(s), s.map.height, from, to)!;
    expect(across).not.toBeNull();
    expect(across.some((t) => band.includes(t))).toBe(true);
    // The raid over, the ground is plain again.
    s.raid!.held = [];
    expect(raiderGrid(s).cost[mid[2]!]).toBe(base);
  });

  it('a raider on held ground loses heart at the lantern rate, on top of any light', () => {
    const run = (held: boolean): number => {
      const d = raidAtDusk();
      const s = d.state;
      for (const r of s.raid!.raiders.slice(1)) r.state = 'gone';
      for (const w of s.raid!.watch) w.state = 'home';
      const r = s.raid!.raiders[0]!;
      r.tile = 30 * S + 100;
      r.move = null;
      r.state = 'approach';
      s.raid!.held = held ? [{ id: 'host:99999', tiles: [r.tile], folk: [] }] : [];
      defenseTick(s, createTickCtx(s));
      return r.morale;
    };
    expect(run(false) - run(true)).toBeCloseTo(HELD_DRAIN / UNIT, 10);
  });

  it('a raid loaded from before save 13 has no held list and plays as raids did', () => {
    const d = raidAtDusk();
    const s = d.state;
    expect(s.raid!.held).toBeUndefined();
    expect(raidView(s)!.held).toEqual([]);
    const ctx = createTickCtx(s);
    for (let i = 0; i < 40; i++) runTick(s, ctx);
    expect(s.raid!.held).toBeUndefined();
  });

  it("the first raider's planned path runs from its side to its target's door, and reading it changes nothing", () => {
    const s = threatFixture().state;
    s.tick = raidStartTick(s.threats.scheduled!) - TICKS_PER_HOUR;
    const hash = hashState(s);
    const path = firstRaiderPath(s)!;
    expect(path).not.toBeNull();
    expect(Math.floor(path[0]! / S)).toBeLessThan(8);
    expect(path[path.length - 1]).toBe(frontOf(raidTargets(s)[0]!));
    expect(hashState(s)).toBe(hash);
    // The same as the first raider of the band walks once the raid begins.
    s.tick = raidStartTick(s.threats.scheduled!);
    startRaid(s, createTickCtx(s));
    const r = s.raid!.raiders[0]!;
    expect(r.tile).toBe(path[0]);
    expect(r.move!.path).toEqual(path.slice(1));
  });
});

describe('both seats', () => {
  function night(): { s: WorldState; ctx: ReturnType<typeof createTickCtx> } {
    const { s } = dusk('host:15', WATCHED_FOLK + 1);
    const ctx = createTickCtx(s);
    runTick(s, ctx);
    expect(s.raid!.held!.length).toBe(1);
    return { s, ctx };
  }

  it('a seat that loads mid-raid reads the same held list and hashes alike to the end', () => {
    const { s, ctx } = night();
    for (let i = 0; i < 2 * TICKS_PER_HOUR; i++) runTick(s, ctx);
    const partner = deserialize(serialize(s));
    expect(partner.raid!.held).toEqual(s.raid!.held);
    expect(raidView(partner)).toEqual(raidView(s));
    const ctx2 = createTickCtx(partner);
    for (let i = 0; i < 14 * TICKS_PER_HOUR && s.raid; i++) {
      runTick(s, ctx);
      runTick(partner, ctx2);
      if (i % TICKS_PER_HOUR === 0) expect(hashState(partner)).toBe(hashState(s));
    }
    expect(s.raid).toBeNull();
    expect(partner.raid).toBeNull();
    expect(hashState(partner)).toBe(hashState(s));
  }, 240000);

  it('the whole raid replays to the same hash twice', () => {
    const play = (): string => {
      const { s, ctx } = night();
      for (let i = 0; i < 14 * TICKS_PER_HOUR && s.raid; i++) runTick(s, ctx);
      expect(s.raid).toBeNull();
      return hashState(s);
    };
    expect(play()).toBe(play());
  }, 240000);
});
