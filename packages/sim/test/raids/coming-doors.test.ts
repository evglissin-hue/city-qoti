// The doors a player is told the gang will make for (`ThreatView.doors`). They were counted once, at the
// night's pass, and by dusk the stores had filled and emptied: on a third of a grown Town's days one of the
// three the gang then went for had not been named, and a Watch posted by the card lost goods at a fourth.
// They are the richest stores as they stand, told again each hour of the raid's own day, less the door a
// called turn-out's hands will keep; and a Watch with no guard points gathers at the first of them.
import { describe, expect, it } from 'vitest';
import { TICKS_PER_HOUR } from '../../src/constants';
import type { SimEvent, WorldState } from '../../src/contracts';
import { raids } from '../../src/systems/raids';
import { guardTile } from '../../src/systems/raids/run';
import { comingDoors, doorTheyKeep, doorToKeep } from '../../src/systems/projects/turnout';
import { frontOf, heldValue, raidStartTick, richestStores } from '../../src/systems/threats/api';
import { createTickCtx } from '../../src/turn';
import { threatView } from '../../src/view/seasons';
import { rejection, run } from '../helpers';
import { raidTown } from '../projects/forecasts';
import { good, place } from '../village/helpers';

/** The raid town with four stores worth robbing, each richer than the next. */
function fourStores() {
  const t = raidTown();
  const s = t.state;
  for (const b of s.buildings) if (b.rt) b.rt.store.fill(0);
  const stores = [0, 1, 2, 3].map((k) => {
    const b = place(s, 'storehouse', 110 + 6 * k, 30);
    b.rt!.store[good('cloth')] = 100 - 20 * k;
    return b;
  });
  expect(richestStores(s, 9).map((b) => b.id)).toEqual(stores.map((b) => b.id));
  return { ...t, s, stores, ids: stores.map((b) => b.id) };
}

/** What the raids system tells in the tick now. */
function told(s: WorldState): (number[] | undefined)[] {
  const ctx = createTickCtx(s);
  raids.tick(s, ctx);
  return ctx.events.flatMap((e: SimEvent) => (e.e === 'threat.updated' ? [e.t.doors] : []));
}

describe('the doors a coming gang would make for', () => {
  it('are the three richest as they stand, told again each hour of its own day', () => {
    const { s, stores, ids } = fourStores();
    expect(threatView(s).doors).toEqual(ids.slice(0, 3));
    const dusk = raidStartTick(s.threats.scheduled!);
    // The day before, the night's pass says it once.
    s.tick = dusk - 30 * TICKS_PER_HOUR;
    expect(told(s)).toEqual([]);
    s.tick = dusk - 8 * TICKS_PER_HOUR;
    expect(told(s)).toEqual([ids.slice(0, 3)]);
    // The cart comes, and the last of the four is the richest by noon.
    stores[3]!.rt!.store[good('cloth')] = 200;
    s.tick += 1;
    expect(told(s)).toEqual([]);
    s.tick += TICKS_PER_HOUR - 1;
    expect(told(s)).toEqual([[ids[3], ids[0], ids[1]]]);
  });

  it('leave out the one a called turn-out’s hands will keep, and name the next', () => {
    const { s, ids } = fourStores();
    expect(doorTheyKeep(s)).toBeNull();
    expect(rejection(run(s, { t: 'turnOut.call', kind: 'raid' }, 0))).toBeUndefined();
    expect(doorTheyKeep(s)?.id).toBe(ids[0]);
    expect(threatView(s).doors).toEqual(ids.slice(1));
    // With the Watch's guard point at the richest, the hands take the second.
    s.watch.posture = [frontOf(comingDoors(s)[0]!)];
    expect(doorToKeep(s)?.id).toBe(ids[0]);
    expect(heldValue(doorToKeep(s)!)).toBeGreaterThan(0);
    s.watch.posture = [frontOf(richestStores(s, 1)[0]!)];
    expect(doorTheyKeep(s)?.id).toBe(ids[1]);
    expect(threatView(s).doors).toEqual([ids[0], ids[2], ids[3]]);
  });

  it('are where a Watch with no guard points gathers, never at the hands’ own door', () => {
    const { s, stores } = fourStores();
    s.watch.posture = [];
    expect(guardTile(s, 0)).toBe(frontOf(stores[0]!));
    run(s, { t: 'turnOut.call', kind: 'raid' }, 0);
    expect(guardTile(s, 0)).toBe(frontOf(stores[1]!));
  });
});
