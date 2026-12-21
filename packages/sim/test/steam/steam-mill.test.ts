// The steam mill (docs/build/i4-wave-notes.md, Ruling 19): it drives the nearest windmill or sawmill
// within its reach, one mill an engine; while it ran yesterday the mill has room for two more hands,
// and a sawmill it drives keeps its whole count through the freeze. It burns a coal a day of work
// and rests without one, and the mill falls back to its own count.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_HOUR } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { canPlaceBuilding } from '../../src/rules/building';
import { production } from '../../src/systems/production';
import { capacityOf } from '../../src/systems/specialized/api';
import { settleSmoke } from '../../src/systems/steam';
import { engineTarget, millDriver, steamRoom, worksWants } from '../../src/systems/steam/api';
import { buildingDetail } from '../../src/view/inspect';
import { createTickCtx } from '../../src/turn';
import { reader, S } from '../helpers';
import { COAL, raise, steamAge, steamFixture } from './fixture';
import { standardWorld } from '../hearth/helpers';

const STEAM = content.steam;

/** Runs production alone for `hours` from now. */
function work(state: WorldState, hours: number): void {
  const ctx = createTickCtx(state);
  for (let i = 0; i < hours * TICKS_PER_HOUR; i++) {
    state.tick += 1;
    production.tick(state, ctx);
  }
}

describe('the steam mill', () => {
  it('stands only within reach of a windmill or sawmill', () => {
    const w = standardWorld();
    steamAge(w);
    const def = content.buildingById.get('steam-mill')!;
    for (let x = 58; x <= 70; x++) w.map.road[63 * S + x] = 1;
    expect(canPlaceBuilding(reader(w), def, 60, 60, 0).reason).toBe('NEEDS_MILL');
    raise(w, 'windmill', 52, 60);
    // The windmill's footprint ends at x 53: the engine at x 59 is six tiles off, at 60 seven.
    expect(canPlaceBuilding(reader(w), def, 60, 60, 0).reason).toBe('NEEDS_MILL');
    expect(canPlaceBuilding(reader(w), def, 59, 60, 0).ok).toBe(true);
  });

  it('drives the nearest mill within six tiles, ties by id, one mill an engine', () => {
    const w = standardWorld();
    steamAge(w);
    const far = raise(w, 'windmill', 40, 60);
    const a = raise(w, 'windmill', 60, 53);
    const b = raise(w, 'windmill', 60, 64);
    // The engine's footprint runs z 58 to 60: four tiles from a (z 54) and from b (z 64), and a
    // has the lower id.
    const e1 = raise(w, 'steam-mill', 60, 58);
    expect(engineTarget(w, e1)?.id).toBe(a.id);
    // A second engine as near both takes the mill left over, never the first engine's.
    const e2 = raise(w, 'steam-mill', 62, 58);
    expect(engineTarget(w, e2)?.id).toBe(b.id);
    // A third has none left within reach (the far mill is fifteen tiles off).
    const e3 = raise(w, 'steam-mill', 64, 58);
    expect(engineTarget(w, e3)).toBeUndefined();
    expect(millDriver(w, far)).toBeUndefined();
    expect(millDriver(w, a)?.id).toBe(e1.id);
  });

  it('gives its mill room for two more hands while it ran yesterday, and none before', () => {
    const { state, windmill, engine } = steamFixture();
    const base = capacityOf(state, windmill);
    expect(steamRoom(state, windmill)).toBe(0);
    engine.rt!.burned = 1;
    settleSmoke(state, null);
    expect(engine.smoke).toBe(100);
    expect(engine.rt!.burned).toBeUndefined();
    expect(steamRoom(state, windmill)).toBe(STEAM.room);
    expect(capacityOf(state, windmill)).toBe(base + STEAM.room);
    // A day without coal: the next settling finds nothing burned and the mill falls back.
    settleSmoke(state, null);
    expect(engine.smoke).toBeUndefined();
    expect(capacityOf(state, windmill)).toBe(base);
  });

  it('burns one coal a day of work and no more, with its hands in', () => {
    const { state, engine } = steamFixture();
    work(state, 8);
    expect(engine.rt!.burned).toBe(STEAM.coalPerDay);
    expect(engine.rt!.input[COAL]).toBe(2 - STEAM.coalPerDay);
    settleSmoke(state, null);
    expect(engine.smoke).toBe(100);
  });

  it('rests without coal, says so, and its mill falls back to its own count', () => {
    const { state, engine, windmill } = steamFixture();
    engine.rt!.input[COAL] = 0;
    const base = capacityOf(state, windmill);
    work(state, 8);
    expect(engine.rt!.burned ?? 0).toBe(0);
    expect(buildingDetail(state, engine.id)?.steam?.resting).toBe('no-coal');
    settleSmoke(state, null);
    expect(capacityOf(state, windmill)).toBe(base);
  });

  it('burns nothing with no mill to drive', () => {
    const { state, engine, windmill } = steamFixture();
    // The windmill goes; the engine stands alone.
    state.buildings.splice(state.buildings.indexOf(windmill), 1);
    state.networkVersion++;
    work(state, 8);
    expect(engine.rt!.burned ?? 0).toBe(0);
    expect(buildingDetail(state, engine.id)?.steam?.resting).toBe('no-mill');
    expect(worksWants(state)).toEqual([]);
  });

  it('keeps a sawmill it drives whole through the freeze', () => {
    const w = standardWorld();
    steamAge(w);
    // The flat world's river runs down x 100 and 101: the sawmill's door on the bank.
    const saw = raise(w, 'sawmill', 98, 60);
    const engine = raise(w, 'steam-mill', 94, 60);
    const open = capacityOf(w, saw);
    w.weather.river.frozen = true;
    expect(capacityOf(w, saw)).toBe(open - 1);
    engine.rt!.burned = 1;
    settleSmoke(w, null);
    expect(capacityOf(w, saw)).toBe(open + STEAM.room);
    expect(buildingDetail(w, saw.id)?.drivenBy).toEqual({ id: engine.id, room: STEAM.room });
  });

  it('asks the carrier for coal enough for the next days, less what its bunker holds', () => {
    const { state, engine } = steamFixture();
    expect(worksWants(state)).toEqual([[COAL, STEAM.coalDays * STEAM.coalPerDay - 2]]);
    engine.rt!.paused = true;
    expect(worksWants(state)).toEqual([]);
  });

  it('shows its coal, smoke and mill in the inspector', () => {
    const { state, engine, windmill } = steamFixture();
    engine.rt!.burned = 1;
    settleSmoke(state, null);
    const d = buildingDetail(state, engine.id)!.steam!;
    expect(d.drives).toEqual({ id: windmill.id, def: 'windmill', room: STEAM.room });
    expect(d.coal).toBe(2);
    expect(d.inStore).toBe(6);
    expect(d.smoke).toBe(100);
    expect(d.resting).toBeUndefined();
  });
});
