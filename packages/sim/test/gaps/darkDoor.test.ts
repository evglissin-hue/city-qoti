// The fifth gap, a dark door (systems/gaps/darkDoor.ts and rules.ts, view/health.ts). In the
// threat fixture the pressure is high (1150 of 1000); storehouse A's door is a tile short of lane A's
// light, and storehouse B (85, 70) and the granary (67, 70) keep their goods eighteen tiles from it.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { GAP_KINDS, MAP_SIZE } from '../../src/constants';
import type { Gap, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { emptyTally } from '../../src/state/evenings';
import { GAPS_OFFSET, gaps } from '../../src/systems/gaps';
import { gapAchievable } from '../../src/systems/gaps/achievable';
import { findGap } from '../../src/systems/gaps/api';
import { darkDoorFront, doorWatched } from '../../src/systems/gaps/darkDoor';
import { richestStores } from '../../src/systems/threats/api';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { invalidateWatched } from '../../src/systems/threats/watched';
import { createTickCtx } from '../../src/turn';
import { pressureBand } from '../../src/view/season/threat';
import { gapView } from '../../src/view/gaps';
import { gapClosable } from '../../src/view/health';
import { TICKS_PER_DAY } from '../../src/constants';
import { addDecorAt } from '../fixtures/seasonsPlace';
import { threatFixture } from '../fixtures/threat';

const S = MAP_SIZE;
const KIND = 'darkDoor';

/** One fair evening's gaps pass on day `day` (days since the valley began), as gaps/index runs it. */
function evening(state: WorldState, day: number, weather: 'fair' | 'rain' = 'fair'): void {
  const t = emptyTally(day);
  t.weather = weather;
  t.grownups = 10;
  t.out = 6;
  state.evenings.tonight = t;
  state.tick = day * TICKS_PER_DAY + GAPS_OFFSET;
  invalidateWatched(state);
  gaps.tick(state, createTickCtx(state));
}

function subjectOf(state: WorldState, id: number): string {
  return `building:${findById(state.buildings, id)!.id}`;
}

/** The fixture's second storehouse, the richest store with a dark door. */
function darkStore(state: WorldState) {
  return richestStores(state, 3).find((b) => !doorWatched(state, darkDoorFront(b)))!;
}

describe('the dark door', () => {
  it('is the fifth kind, appended, with words and a P12 row', () => {
    expect(GAP_KINDS[4]).toBe(KIND);
    const def = content.gapByKind.get(KIND)!;
    expect(def.from).toBe('P12');
    expect(content.gaps[4]).toBe(def);
    for (const s of [...def.text, def.closes, def.closed!, def.closedQuiet!]) {
      expect(s).not.toMatch(/\u2014|\u2013|!|partner|both of you/);
    }
  });

  it('opens after two evenings on a rich store dark door under a high band, and names the store', () => {
    const { state } = threatFixture();
    expect(pressureBand(state)).toBe('high');
    const rich = richestStores(state, 3);
    expect(rich.length).toBe(3);
    const store = darkStore(state);
    const subject = subjectOf(state, store.id);
    expect(gapAchievable(state, KIND)).toBe(true);
    expect(
      gapClosable(state, { id: 0, kind: KIND, subject, tile: darkDoorFront(store), openedDay: 0, n: 0 }),
    ).toBe(true);
    evening(state, 13);
    expect(findGap(state, KIND, subject)).toBeUndefined();
    evening(state, 14);
    const gap = findGap(state, KIND, subject)!;
    expect(gap).toBeDefined();
    expect(gap.tile).toBe(darkDoorFront(store));
    const v = gapView(state, gap);
    expect(v.lane).toBe('hearth');
    expect(v.text).toMatch(/storehouse/i);
    expect(v.closes).toMatch(/lantern/);
    // Only the richest three, and only dark doors.
    const ids = new Set(rich.map((b) => `building:${b.id}`));
    for (const g of state.gaps.open.filter((x) => x.kind === KIND)) {
      expect(ids.has(g.subject)).toBe(true);
      expect(doorWatched(state, g.tile)).toBe(false);
    }
  });

  it('closes once a lit lantern stands by the door, crediting whoever laid it', () => {
    const { state } = threatFixture();
    const store = darkStore(state);
    const subject = subjectOf(state, store.id);
    evening(state, 13);
    evening(state, 14);
    expect(findGap(state, KIND, subject)).toBeDefined();
    const front = darkDoorFront(store);
    const id = addDecorAt(state, 'lantern', (front % S) + 1.5, Math.floor(front / S) + 0.5);
    findById(state.decor, id)!.builtBy = 1;
    bumpPlaceInputs(state);
    invalidateWatched(state);
    expect(doorWatched(state, front)).toBe(true);
    evening(state, 15);
    expect(findGap(state, KIND, subject)).toBeUndefined();
    const closed = state.gaps.closed.find((g: Gap) => g.kind === KIND && g.subject === subject)!;
    expect(closed.closers).toEqual([1]);
  });

  it('holds on a rainy evening and never opens under a calm band or on Peaceful', () => {
    const a = threatFixture().state;
    evening(a, 13);
    evening(a, 14, 'rain');
    expect(a.gaps.open.filter((g) => g.kind === KIND)).toEqual([]);
    evening(a, 15);
    expect(a.gaps.open.filter((g) => g.kind === KIND).length).toBeGreaterThan(0);

    const calm = threatFixture().state;
    calm.threats.pressure = 100;
    expect(pressureBand(calm)).toBe('calm');
    for (let d = 13; d < 17; d++) evening(calm, d);
    expect(calm.gaps.open.filter((g) => g.kind === KIND)).toEqual([]);

    const peaceful = threatFixture().state;
    peaceful.settings.threat = 'peaceful';
    for (let d = 13; d < 17; d++) evening(peaceful, d);
    expect(peaceful.gaps.open.filter((g) => g.kind === KIND)).toEqual([]);
  });

  it('drops an open gap when the band falls calm again, unclosed and uncredited', () => {
    const { state } = threatFixture();
    evening(state, 13);
    evening(state, 14);
    const open = state.gaps.open.filter((g) => g.kind === KIND).length;
    expect(open).toBeGreaterThan(0);
    const count = state.gaps.closedCount;
    state.threats.pressure = 0;
    evening(state, 15);
    expect(state.gaps.open.filter((g) => g.kind === KIND)).toEqual([]);
    expect(state.gaps.closedCount).toBe(count);
  });

  it('a door no lantern could light is never opened (no dead end for the audit)', () => {
    const { state } = threatFixture();
    const store = darkStore(state);
    const front = darkDoorFront(store);
    const subject = subjectOf(state, store.id);
    // Every tile that could light the door taken: nothing could stand there.
    const fx = front % S;
    const fz = Math.floor(front / S);
    for (let z = fz - 1; z <= fz + 1; z++)
      for (let x = fx - 1; x <= fx + 1; x++) state.map.occupant[z * S + x] = store.id;
    const gap: Gap = { id: 0, kind: KIND, subject, tile: front, openedDay: 0, n: 0 };
    expect(gapClosable(state, gap)).toBe(false);
    for (let d = 13; d < 17; d++) evening(state, d);
    expect(findGap(state, KIND, subject)).toBeUndefined();
  });
});
