// P12A: a turn-out's kept door (P12D's `keptDoor`, stubbed here until P12D lands) holds through the
// raid as a held place does, and all night: its store is never a target, its hands are not sent in by
// the bell and take no fright, and the result card names it.
import { describe, expect, it, vi } from 'vitest';
import { MAP_SIZE, TICKS_PER_HOUR } from '../../src/constants';
import type { SimEvent } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { keptDoor } from '../../src/systems/projects/turnout';
import { holding, holdingNow, HOLD_UNTIL_HOUR } from '../../src/systems/raids/held';
import { raidTargets, startRaid } from '../../src/systems/raids/run';
import { frontOf, raidStartTick } from '../../src/systems/threats/api';
import { bellIndoors } from '../../src/systems/watch/overrides';
import { createTickCtx, runTick } from '../../src/turn';
import { raidView } from '../../src/view/seasons';
import { placeFree } from '../fixtures/seasonsPlace';
import { threatFixture } from '../fixtures/threat';

// Every export of the turn-out module becomes a spy that still calls through; the test answers for
// keptDoor once, as P12D will.
vi.mock('../../src/systems/projects/turnout', { spy: true });

const S = MAP_SIZE;

describe("a turn-out's kept door", () => {
  it('holds from the raid start to its end: no target, hands out and unafraid, named on the card', () => {
    const s = threatFixture().state;
    s.tick = raidStartTick(s.threats.scheduled!);
    placeFree(s, 'bell-tower', 120, 40);
    const store = raidTargets(s)[0]!;
    const door = frontOf(store);
    const hands = s.residents
      .filter((r) => r.stage !== 'child' && !s.watch.members.includes(r.id))
      .slice(0, 3);
    for (const r of hands) {
      r.inside = 0;
      r.move = null;
      r.tile = door;
      r.activity = { kind: 'leisure', tile: door };
    }
    const ids = hands.map((r) => r.id).sort((a, b) => a - b);
    vi.mocked(keptDoor).mockReturnValueOnce({
      id: `door:${store.id}`,
      tiles: [door, door + 1, door - 1],
      folk: ids,
    });
    const ctx = createTickCtx(s);
    startRaid(s, ctx);
    expect(keptDoor).toHaveBeenCalled();

    expect(s.raid!.held!.map((h) => h.id)).toEqual([`door:${store.id}`]);
    expect(s.raid!.held![0]!.folk).toEqual(ids);
    expect(s.raid!.raiders.every((r) => r.target !== store.id)).toBe(true);
    expect(raidTargets(s).map((b) => b.id)).not.toContain(store.id);
    expect(raidView(s)!.held![0]!.name).toBe('the storehouse door');
    expect(s.raid!.bell).toBe(true);
    for (const r of hands) {
      expect(holding(s, r.id)).toBe(true);
      expect(bellIndoors(s, r, 18)).toBeNull();
    }
    const other = s.residents.find(
      (r) => r.stage !== 'child' && !s.watch.members.includes(r.id) && !ids.includes(r.id),
    )!;
    expect(bellIndoors(s, other, 18)).toEqual({ kind: 'home' });

    // After 23:00 a place would have let go; a kept door holds on.
    const raid = s.raid!;
    const dusk18 = raid.startTick - (raid.startTick % TICKS_PER_HOUR);
    s.tick = dusk18 + (HOLD_UNTIL_HOUR - 18 + 1) * TICKS_PER_HOUR;
    expect(holdingNow(s).map((h) => h.id)).toEqual([`door:${store.id}`]);
    expect(raidTargets(s).map((b) => b.id)).not.toContain(store.id);
    for (const r of hands) expect(bellIndoors(s, r, 0)).toBeNull();

    // A raider beside the hands frightens nobody holding.
    const x = raid.raiders[0]!;
    x.tile = door + 2 * S;
    x.state = 'loot';
    x.move = null;
    while (s.tick % 20 !== 19) s.tick += 1;
    runTick(s, ctx);
    for (const r of hands) {
      const res = findById(s.residents, r.id)!;
      expect(res.modifiers.some((m) => m.kind === 'fright')).toBe(false);
    }

    // The result card names it.
    for (const r of raid.raiders) r.state = 'gone';
    ctx.events.length = 0;
    runTick(s, ctx);
    expect(s.raid).toBeNull();
    const ended = ctx.events.find((e: SimEvent) => e.e === 'raid.ended') as Extract<
      SimEvent,
      { e: 'raid.ended' }
    >;
    expect(ended.r.held).toEqual([
      { id: `door:${store.id}`, name: 'the storehouse door', tiles: [door - 1, door, door + 1], folk: 3 },
    ]);
  });
});
