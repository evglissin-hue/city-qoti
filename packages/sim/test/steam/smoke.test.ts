// Smoke (docs/build/i4-wave-notes.md, Rulings 21 and 22): the morning's settling turns yesterday's
// burn into the day's smoke, which drifts downwind with the day's wind and enters charm as noise
// before the muffle. Nothing upwind; a hedge row beside a tile screens part of it; a place under the
// plume draws less, through its charm alone; and the charm the marks leave matches a full recompute.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import type { Building, WorldState } from '../../src/contracts';
import { deserialize, serialize } from '../../src/state/serialize';
import { recomputeDirty } from '../../src/systems/hearth/charm';
import { CHARM_LAYERS } from '../../src/systems/hearth/charm/compute';
import { markChunks } from '../../src/systems/hearth/charm/dirty';
import { placeIndex } from '../../src/systems/places';
import { settleSmoke } from '../../src/systems/steam';
import { smokeAt } from '../../src/systems/steam/api';
import { windOf } from '../../src/systems/weather/wind';
import { run, S } from '../helpers';
import { colRun, decor, rowRun, settle, standardWorld, tree } from '../hearth/helpers';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { raise, steamAge } from './fixture';

const DX = [0, 1, 1, 1, 0, -1, -1, -1];
const DZ = [-1, -1, 0, 1, 1, 1, 0, -1];

/** A flat Town with a windmill and, beside it, an engine house that burned its coal yesterday. */
function smoky(): { w: WorldState; engine: Building; cx: number; cz: number } {
  const w = standardWorld();
  steamAge(w);
  raise(w, 'windmill', 120, 125);
  const engine = raise(w, 'steam-mill', 124, 124);
  settle(w);
  engine.rt!.burned = 1;
  settleSmoke(w, null);
  // The footprint is 2 by 3: its middle lies at (125, 125.5); the tile (125, 125) holds it.
  return { w, engine, cx: 125, cz: 125 };
}

/** The tile `n` steps from the stack along the wind (negative: upwind). */
function along(cx: number, cz: number, dir: number, n: number): [number, number] {
  return [cx + DX[dir]! * n, cz + DZ[dir]! * n];
}

/** Grown trees two tiles off a tile, so it has charm to lose (too far off to muffle). */
function grove(w: WorldState, x: number, z: number): void {
  for (const [ox, oz] of [
    [-2, 0],
    [2, 0],
    [0, -2],
    [0, 2],
  ] as const)
    tree(w, x + ox, z + oz);
}

function charmLayers(w: WorldState): string {
  return CHARM_LAYERS.map((k) => Array.prototype.join.call(w.map[k], ',')).join('|');
}

describe('smoke', () => {
  it('drifts downwind by the day wind, fading, and never upwind', () => {
    const { w, cx, cz } = smoky();
    const { dir } = windOf(w);
    const near = smokeAt(w, ...along(cx, cz, dir, 3));
    const far = smokeAt(w, ...along(cx, cz, dir, 6));
    expect(near).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(0);
    expect(far).toBeLessThan(near);
    expect(near).toBeLessThanOrEqual(content.steam.noiseAtStack);
    for (let n = 3; n <= 12; n++) expect(smokeAt(w, ...along(cx, cz, dir, -n))).toBe(0);
    // Side on, well off the plume's line, nothing either.
    expect(smokeAt(w, ...along(cx, cz, (dir + 2) & 7, 8))).toBe(0);
  });

  it('lowers charm downwind, not upwind', () => {
    const { w, cx, cz } = smoky();
    const { dir } = windOf(w);
    for (const n of [4, -4]) {
      grove(w, ...along(cx, cz, dir, n));
      decor(w, 'bench', ...along(cx, cz, dir, n));
    }
    const before = deserialize(serialize(w));
    before.buildings.find((b) => b.def === 'steam-mill')!.smoke = undefined;
    settle(before);
    settle(w);
    const [dx, dz] = along(cx, cz, dir, 4);
    const [ux, uz] = along(cx, cz, dir, -4);
    expect(w.map.charmNoise[dz * S + dx]!).toBeGreaterThan(before.map.charmNoise[dz * S + dx]!);
    expect(w.map.charm[dz * S + dx]!).toBeLessThan(before.map.charm[dz * S + dx]!);
    expect(w.map.charm[uz * S + ux]).toBe(before.map.charm[uz * S + ux]);
  });

  it('is screened in part by a hedge row beside the tile', () => {
    const open = smoky();
    const hedged = smoky();
    const { dir } = windOf(open.w);
    const [x, z] = along(open.cx, open.cz, dir, 4);
    // Hedges on two sides of the tile, across the wind and along it.
    rowRun(hedged.w, 'hedge', x - 1, x + 1, z + 1);
    colRun(hedged.w, 'hedge', x + 1, z - 1, z);
    settle(open.w);
    settle(hedged.w);
    const smoke = Math.round(smokeAt(open.w, x, z));
    expect(smoke).toBeGreaterThan(2);
    expect(hedged.w.map.charmNoise[z * S + x]!).toBeLessThan(open.w.map.charmNoise[z * S + x]!);
    expect(hedged.w.map.charmNoise[z * S + x]!).toBeGreaterThan(0);
  });

  it('a place under the plume draws less than the same place upwind, through its charm', () => {
    const { w, cx, cz } = smoky();
    const { dir } = windOf(w);
    const spots = [along(cx, cz, dir, 4), along(cx, cz, dir, -4)];
    for (const [x, z] of spots) {
      grove(w, x, z);
      decor(w, 'bench', x, z);
    }
    bumpPlaceInputs(w);
    settle(w);
    w.tick += 1;
    const places = placeIndex(w).places;
    const at = ([x, z]: [number, number]) => places.find((p) => p.tiles.includes(z * S + x))!;
    const down = at(spots[0]!);
    const up = at(spots[1]!);
    expect(up.parts.charm).toBeGreaterThan(0);
    expect(up.parts.charm).toBeLessThan(content.places.charmCap);
    expect(down.parts.charm).toBeLessThan(up.parts.charm);
    expect(down.draw).toBeLessThan(up.draw);
    expect(down.draw - down.parts.charm).toBe(up.draw - up.parts.charm);
  });

  it('leaves charm as a full recompute would, day after day as the wind veers and the smoke goes', () => {
    const { w, engine } = smoky();
    recomputeDirty(w, null);
    const dirs = new Set<number>();
    for (let day = 0; day < 12; day++) {
      w.tick += TICKS_PER_DAY;
      // A day it burned, then one it did not, then two that it did.
      if (day % 4 !== 1) engine.rt!.burned = 1;
      settleSmoke(w, null);
      dirs.add(windOf(w).dir);
      recomputeDirty(w, null);
      const marked = charmLayers(w);
      markChunks(w, [0, 0, S - 1, S - 1]);
      recomputeDirty(w, null);
      expect(charmLayers(w)).toBe(marked);
    }
    expect(dirs.size).toBeGreaterThan(1);
  });

  it('marks the plume of a works taken down', () => {
    const { w, engine } = smoky();
    settle(w);
    run(w, { t: 'build.remove', ids: [engine.id] });
    recomputeDirty(w, null);
    const marked = charmLayers(w);
    settle(w);
    expect(charmLayers(w)).toBe(marked);
  });
});
