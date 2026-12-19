// P12C: the scout (docs/build/cycle-p12-one-valley.md). A stranger walks the raid's way at dusk on its
// eve, view only; at 20:30 the ground he crossed judges him: seen, a smaller band; unseen, footprints.
import { scoutWords } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { AGENT_STRIDE, AgentFlags, MAP_SIZE, TICKS_PER_HOUR, WATCHED } from '../../src/constants';
import type { SimEvent, WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { systems } from '../../src/systems';
import { firstRaiderPath, raidTargets, startRaid } from '../../src/systems/raids/run';
import { dayIndex, tickOfDay } from '../../src/systems/economy/time';
import { raidStartTick, valuables } from '../../src/systems/threats/api';
import {
  judgeScout,
  RAIDERS_MIN,
  scoutWatched,
  SIGN_IDS,
  threatDay,
} from '../../src/systems/threats/pressure';
import {
  SCOUT_DETERRED,
  SCOUT_JUDGED,
  SCOUT_SEEN_TILES,
  SCOUT_SETS_OFF,
  scoutAt,
  scoutNews,
  scoutWay,
} from '../../src/systems/threats/scout';
import { watchedTiles } from '../../src/systems/threats/watched';
import { createTickCtx, runTick } from '../../src/turn';
import { agentFrame } from '../../src/view/agents';
import { eveningView } from '../../src/view/evening';
import { SCOUT_ID_BASE } from '../../src/view/season/visitors';
import { threatView } from '../../src/view/seasons';
import { tickAt } from '../fixtures/seasonsPlace';
import { threatFixture } from '../fixtures/threat';

const S = MAP_SIZE;

/** The threat fixture on the raid's eve (Autumn day 3; the raid is day 4 at dusk), at `hour` plus `extra` ticks. */
function eve(hour = 20, extra = TICKS_PER_HOUR / 2): WorldState {
  const { state } = threatFixture();
  state.tick = tickAt(0, 2, 3, hour) + extra;
  return state;
}

/** Sets the watched flags of this tick by hand: exactly `n` tiles of his way watched (tests only). */
function watchN(state: WorldState, n: number): void {
  const flags = watchedTiles(state);
  flags.fill(0);
  for (const t of scoutWay(state, state.threats.scheduled!.side).slice(0, n)) flags[t] = WATCHED.lit;
}

function judge(state: WorldState): SimEvent[] {
  const ctx = createTickCtx(state);
  judgeScout(state, ctx);
  return ctx.events;
}

function scoutRow(frame: Float32Array): number[] | null {
  for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE)
    if (frame[o] === SCOUT_ID_BASE) return [...frame.subarray(o, o + AGENT_STRIDE)];
  return null;
}

describe('the scout: his way', () => {
  it('is the first raider’s planned path on the same state', () => {
    const state = eve();
    const way = [...scoutWay(state, 'n')];
    expect(way.length).toBeGreaterThan(10);
    expect(way).toEqual(firstRaiderPath(state, 'n'));
    // Starts in the northern strip and ends at the richest store's door.
    expect(Math.floor(way[0]! / S)).toBeLessThan(8);
    state.tick = raidStartTick(state.threats.scheduled!);
    startRaid(state, createTickCtx(state));
    const r = state.raid!.raiders[0]!;
    expect(r.target).toBe(raidTargets(state)[0]!.id);
    expect([r.tile, ...r.move!.path]).toEqual(way);
  });

  it('he is out from 19:00 to 20:30, out then back, on his way', () => {
    const state = eve(19, 0);
    const way = scoutWay(state, 'n');
    expect(tickOfDay(state.tick)).toBe(SCOUT_SETS_OFF);
    expect(scoutAt(state)!.tile).toBe(way[0]);
    state.tick += (SCOUT_JUDGED - SCOUT_SETS_OFF) / 2;
    expect(scoutAt(state)!.tile).toBe(way[way.length - 1]);
    for (let t = SCOUT_SETS_OFF; t < SCOUT_JUDGED; t += 7) {
      state.tick = tickAt(0, 2, 3, 0) + t;
      const at = scoutAt(state)!;
      // On a tile of his way or between two of them.
      const near = way.some(
        (w) => Math.abs((w % S) - at.x + 0.5) <= 1 && Math.abs(Math.floor(w / S) - at.z + 0.5) <= 1,
      );
      expect(near).toBe(true);
    }
    state.tick = tickAt(0, 2, 3, 18) + 199;
    expect(scoutAt(state)).toBeNull();
    state.tick = tickAt(0, 2, 3, 20) + TICKS_PER_HOUR / 2;
    expect(scoutAt(state)).toBeNull();
  });

  it('walks in the agent frame with a visitor’s look', () => {
    const state = eve(19, 150);
    const row = scoutRow(agentFrame(state));
    expect(row).not.toBeNull();
    expect(row![7]! & AgentFlags.visitor).toBeTruthy();
    expect(row![7]! & AgentFlags.raider).toBeFalsy();
    state.tick = tickAt(0, 2, 2, 19) + 150;
    expect(scoutRow(agentFrame(state))).toBeNull();
  });
});

describe('the scout: judged at 20:30', () => {
  it('seen: scout-seen once, the band 2 smaller, no footprints', () => {
    const state = eve();
    const r = state.threats.scheduled!;
    const before = r.strength;
    watchN(state, SCOUT_SEEN_TILES);
    expect(scoutWatched(state, scoutWay(state, 'n'))).toBe(SCOUT_SEEN_TILES);
    const events = judge(state);
    expect(r.signs.filter((s) => s === 'scout-seen')).toHaveLength(1);
    expect(r.signs).not.toContain('scout');
    expect(r.strength).toBe(before - SCOUT_DETERRED);
    expect(r.band).toBe('small');
    expect(events.some((e) => e.e === 'threat.updated')).toBe(true);
    expect(threatView(state).scoutPath).toBeUndefined();
    // Never twice.
    watchN(state, SCOUT_SEEN_TILES);
    expect(judge(state)).toEqual([]);
    expect(r.strength).toBe(before - SCOUT_DETERRED);
    expect(r.signs.filter((s) => s.startsWith('scout'))).toEqual(['scout-seen']);
  });

  it('seen never takes the band under RAIDERS_MIN', () => {
    for (const [from, to] of [
      [RAIDERS_MIN + 1, RAIDERS_MIN],
      [RAIDERS_MIN, RAIDERS_MIN],
    ] as const) {
      const state = eve();
      state.threats.scheduled!.strength = from;
      watchN(state, SCOUT_SEEN_TILES + 4);
      judge(state);
      expect(state.threats.scheduled!.strength).toBe(to);
    }
  });

  it('unseen: scout once, the band as it was, his footprints until the raid comes', () => {
    const state = eve();
    const r = state.threats.scheduled!;
    const before = r.strength;
    watchN(state, SCOUT_SEEN_TILES - 1);
    judge(state);
    expect(r.signs.filter((s) => s.startsWith('scout'))).toEqual(['scout']);
    expect(r.strength).toBe(before);
    const way = [...scoutWay(state, 'n')];
    expect(threatView(state).scoutPath).toEqual(way);
    judge(state);
    expect(r.signs.filter((s) => s.startsWith('scout'))).toEqual(['scout']);
    // The next day's sign still comes after his.
    state.tick = tickAt(0, 2, 4, 0) + 133;
    r.signs = ['crows', 'scout'];
    threatDay(state, createTickCtx(state));
    expect(r.signs).toEqual(['crows', 'scout', 'letter']);
    expect(threatView(state).scoutPath).toEqual(way);
    state.tick = raidStartTick(r);
    startRaid(state, createTickCtx(state));
    expect(threatView(state).scoutPath).toBeUndefined();
  });

  it('no store worth robbing: no scout and no sign', () => {
    const state = eve();
    for (const b of valuables(state)) {
      b.rt!.store.fill(0);
      b.rt!.output.fill(0);
    }
    expect(raidTargets(state)).toEqual([]);
    const signs = [...state.threats.scheduled!.signs];
    expect(judge(state)).toEqual([]);
    expect(state.threats.scheduled!.signs).toEqual(signs);
    state.tick = tickAt(0, 2, 3, 19) + 150;
    expect(scoutAt(state)).toBeNull();
  });

  it('Peaceful, or no raid tomorrow: none', () => {
    const peaceful = eve();
    peaceful.settings.threat = 'peaceful';
    expect(judge(peaceful)).toEqual([]);
    peaceful.tick = tickAt(0, 2, 3, 19) + 150;
    expect(scoutAt(peaceful)).toBeNull();
    const early = eve();
    early.tick = tickAt(0, 2, 2, 20) + TICKS_PER_HOUR / 2;
    const signs = [...early.threats.scheduled!.signs];
    expect(judge(early)).toEqual([]);
    expect(early.threats.scheduled!.signs).toEqual(signs);
    const none = eve();
    none.threats.scheduled = null;
    expect(judge(none)).toEqual([]);
  });

  it('the system judges him at 20:30 exactly, once, on the ground as it stands', () => {
    expect(systems.filter((s) => s.id === 'scout')).toHaveLength(1);
    const state = eve(20, TICKS_PER_HOUR / 2 - 3);
    const way = scoutWay(state, 'n');
    let judgedAt = -1;
    let count = -1;
    for (let i = 0; i < 6; i++) {
      const before = state.threats.scheduled!.signs.length;
      if (tickOfDay(state.tick) === SCOUT_JUDGED) count = scoutWatched(state, way);
      const at = state.tick;
      runTick(state, createTickCtx(state));
      if (state.threats.scheduled!.signs.length > before) judgedAt = at;
    }
    expect(tickOfDay(judgedAt)).toBe(SCOUT_JUDGED);
    const scoutSigns = state.threats.scheduled!.signs.filter((s) => s.startsWith('scout'));
    expect(scoutSigns).toEqual([count >= SCOUT_SEEN_TILES ? 'scout-seen' : 'scout']);
  });
});

describe('the scout: both seats', () => {
  it(
    'a seat that loads at 19:45 sees him where its partner does and hashes alike through 20:30',
    { tags: ['long'] },
    () => {
      const a = eve(19, (3 * TICKS_PER_HOUR) / 4);
      const b = deserialize(serialize(a));
      expect(scoutAt(b)!.tile).toBe(scoutAt(a)!.tile);
      expect(scoutRow(agentFrame(b))).toEqual(scoutRow(agentFrame(a)));
      while (tickOfDay(a.tick) <= SCOUT_JUDGED) {
        runTick(a, createTickCtx(a));
        runTick(b, createTickCtx(b));
        expect(hashState(b)).toBe(hashState(a));
        const sa = scoutAt(a);
        expect(scoutAt(b)?.tile).toBe(sa?.tile);
      }
      expect(b.threats.scheduled!.signs).toEqual(a.threats.scheduled!.signs);
      expect(a.threats.scheduled!.signs.some((s) => s.startsWith('scout'))).toBe(true);
    },
  );
});

describe('the scout: words', () => {
  it('the evening edition remarks on him, seen or not', () => {
    for (const [n, text] of [
      [SCOUT_SEEN_TILES, scoutWords.seen.replace('{side}', 'north')],
      [0, scoutWords.unseen.replace('{side}', 'north')],
    ] as const) {
      const state = eve();
      watchN(state, n);
      judge(state);
      const day = dayIndex(state.tick);
      const line = scoutNews(state, day)!;
      expect(line).toBeTruthy();
      expect(line).not.toMatch(/[{}\u2014]/);
      if (n > 0) expect(line).toBe(text.replace('{store}', line.match(/the way to the (.+?)\./)![1]!));
      else expect(line).toBe(text);
      expect(scoutNews(state, day - 1)).toBeNull();
      state.evenings.tonight.day = day;
      expect(eveningView(state)!.lines.map((l) => l.text)).toContain(line);
    }
  });

  it('every sign id is known: the daily signs and his two readings', () => {
    expect([...SIGN_IDS].sort()).toEqual([...SIGN_IDS]);
    expect(SIGN_IDS).toEqual(['crows', 'letter', 'scout', 'scout-seen', 'tracks']);
    expect(scoutWords.seen).toContain('{side}');
    expect(scoutWords.unseen).toContain('{side}');
  });
});
