// A steam Town's year (docs/build/cycle-i4b-steam-works.md, Tests). The golden year (the autoplayer's
// own, packages/sim/test/golden/r1-year.json) is replayed; once it is a Village the valley is turned to
// the Age of Steam at Town rank and an engine house is raised beside its windmill (one is raised first
// when the pair has built none: what the autoplayer grows in a year moves with the farms' rules), two
// hands moving to it from businesses (the Village has no one idle, and a new
// workplace's first hand ranks behind food and the circulation), then the rest of the year plays out
// with the coal the carrier brings. After every hour's charm pass the
// charm layers, with the marks still pending worked out, match a full recompute of a copy loaded from
// a save (what a seat joining then would read). The engine burns, smokes and gives its mill room; and
// the whole year hashes the same played twice.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Building, Turn, ValleySettings, WorldState } from '../../src/contracts';
import { canPlaceBuilding } from '../../src/rules/building';
import { createWorld } from '../../src/state/create';
import { hashState } from '../../src/state/hash';
import { insertBuilding } from '../../src/state/place';
import { deserialize, serialize } from '../../src/state/serialize';
import { worldIndex } from '../../src/state/worldIndex';
import { recomputeDirty } from '../../src/systems/hearth/charm';
import { CHARM_OFFSET } from '../../src/systems/hearth/charm';
import { CHARM_LAYERS } from '../../src/systems/hearth/charm/compute';
import { markChunks } from '../../src/systems/hearth/charm/dirty';
import { capacityOf, servedIds } from '../../src/systems/specialized/api';
import { smokeAt } from '../../src/systems/steam/api';
import { hire, release } from '../../src/systems/residents/jobs';
import { applyTurn, createTickCtx } from '../../src/turn';
import yearScript from '../golden/r1-year.json';
import { S } from '../helpers';
import { COAL, steamAge } from './fixture';

interface GoldenScript {
  seed: string;
  settings: ValleySettings;
  lastTurn: number;
  turns: Turn[];
}

/** The day (0-based) from which the valley may turn to the Age of Steam, once a Village. */
const STEAM_FROM_DAY = 6;

function layers(w: WorldState): string[] {
  return CHARM_LAYERS.map((k) => Array.prototype.join.call(w.map[k], ','));
}

/** The first chunk-sized region where two sets of layers differ, for the failure message. */
function firstDiff(a: WorldState, b: WorldState): string {
  for (const k of CHARM_LAYERS) {
    for (let i = 0; i < S * S; i++) {
      if (a.map[k][i] !== b.map[k][i])
        return `${k} at (${i % S}, ${Math.floor(i / S)}): ${a.map[k][i]} vs ${b.map[k][i]}`;
    }
  }
  return 'none';
}

/** A free spot for the engine house within reach of the windmill, by the site rules where one passes. */
function engineSpot(w: WorldState, mill: Building): [number, number] {
  const def = content.buildingById.get('steam-mill')!;
  const r = worldIndex(w).reader;
  let loose: [number, number] | null = null;
  for (let d = 2; d <= 6; d++) {
    for (let z = mill.z - d - 2; z <= mill.z + d + 1; z++) {
      for (let x = mill.x - d - 1; x <= mill.x + d + 1; x++) {
        const p = canPlaceBuilding(r, def, x, z, 0);
        if (p.ok) return [x, z];
        if (!loose && p.reason === 'NEEDS_ROAD') loose = [x, z];
      }
    }
  }
  if (!loose) throw new Error('no room for an engine house by the windmill');
  return loose;
}

/** The valley's windmill: the pair's own, else one raised on the nearest ground to the Town Hall that takes it. */
function windmill(w: WorldState): Building {
  const own = w.buildings.find((b) => b.def === 'windmill' && b.stage === 'built');
  if (own) return own;
  const def = content.buildingById.get('windmill')!;
  const hall = w.buildings.find((b) => b.def === 'town-hall')!;
  const r = worldIndex(w).reader;
  for (let d = 4; d <= 24; d++)
    for (let dz = -d; dz <= d; dz++)
      for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
        const [x, z] = [hall.x + dx, hall.z + dz];
        if (canPlaceBuilding(r, def, x, z, 0).ok)
          return insertBuilding(w, null, def, x, z, 0, 1, { site: false });
      }
  throw new Error('no ground for a windmill near the Town Hall');
}

interface YearRun {
  hash: string;
  checks: number;
  smokyDays: number;
  roomHours: number;
  overBase: number;
  coalBought: number;
  plumeTiles: number;
}

function playSteamYear(check: boolean): YearRun {
  const golden = yearScript as unknown as GoldenScript;
  const world = createWorld(golden.seed, golden.settings);
  const ctx = createTickCtx(world);
  const byTurn = new Map<number, Turn>(golden.turns.map((t) => [t.t, t]));
  const out: YearRun = {
    hash: '',
    checks: 0,
    smokyDays: 0,
    roomHours: 0,
    overBase: 0,
    coalBought: 0,
    plumeTiles: 0,
  };
  let engine: Building | null = null;
  let mill: Building | null = null;
  let lastPass = -1;
  let lastDay = -1;
  let visit: readonly number[] | undefined;
  while (world.lastTurn < golden.lastTurn) {
    const t = world.lastTurn + 1;
    const before = world.tick;
    applyTurn(world, byTurn.get(t) ?? { t, cmds: [] }, ctx);
    ctx.events.length = 0;
    // The year's coal, visit by visit: the carrier keeps a row for each of its last few visits only.
    const row = world.carrier.bought[world.carrier.bought.length - 1];
    if (row && row !== visit) {
      visit = row;
      out.coalBought += row[COAL] ?? 0;
    }
    const day = Math.floor(world.tick / TICKS_PER_DAY);
    if (!engine && day >= STEAM_FROM_DAY && world.charter.rank === 'village') {
      mill = windmill(world);
      steamAge(world);
      const [x, z] = engineSpot(world, mill);
      engine = insertBuilding(world, null, content.buildingById.get('steam-mill')!, x, z, 0, 1, {
        site: false,
      });
      // Its first coal in the bunker (an engine with none reads stuck and hires last), and two
      // hands from businesses, the newest first.
      engine.rt!.input[COAL] = 2;
      const movers = world.residents
        .filter((r) => r.jobId && !!world.buildings.find((b) => b.id === r.jobId)?.trade)
        .slice(-2);
      for (const r of movers) {
        release(world, r, false, ctx);
        hire(world, r, engine, ctx);
      }
    }
    if (engine && mill) {
      if (day !== lastDay) {
        lastDay = day;
        if ((engine.smoke ?? 0) > 0) {
          out.smokyDays++;
          // The tiles under its plume today (it reaches at most 13 tiles past the stack).
          let n = 0;
          for (let z = Math.max(0, engine.z - 16); z < Math.min(S, engine.z + 17); z++)
            for (let x = Math.max(0, engine.x - 16); x < Math.min(S, engine.x + 17); x++)
              if (smokeAt(world, x, z) > 0) n++;
          out.plumeTiles = Math.max(out.plumeTiles, n);
        }
      }
      // The hour's charm pass ran in this turn (at CHARM_OFFSET past the hour).
      const pass = Math.floor((world.tick - 1 - CHARM_OFFSET) / TICKS_PER_HOUR);
      if (pass !== Math.floor((before - 1 - CHARM_OFFSET) / TICKS_PER_HOUR) && pass !== lastPass) {
        lastPass = pass;
        const room = capacityOf(world, mill);
        if ((engine.smoke ?? 0) > 0) {
          out.roomHours++;
          const served = servedIds(world, mill).length;
          if (served > room - content.steam.room) out.overBase = Math.max(out.overBase, served);
        }
        if (check) {
          const pending = deserialize(serialize(world));
          recomputeDirty(pending, null);
          const full = deserialize(serialize(world));
          markChunks(full, [0, 0, S - 1, S - 1]);
          recomputeDirty(full, null);
          expect(layers(pending), `charm at tick ${world.tick}: ${firstDiff(pending, full)}`).toEqual(
            layers(full),
          );
          out.checks++;
        }
      }
    }
  }
  out.hash = hashState(world);
  return out;
}

describe('a steam Town year', () => {
  it(
    'keeps charm as a full recompute would after every hour, burns the coal the carrier brings and smokes, and hashes the same twice',
    { timeout: 1_800_000 },
    () => {
      const first = playSteamYear(true);
      expect(first.checks).toBeGreaterThan(250);
      expect(first.smokyDays).toBeGreaterThanOrEqual(3);
      expect(first.roomHours).toBeGreaterThan(0);
      expect(first.plumeTiles).toBeGreaterThan(0);
      expect(first.coalBought).toBeGreaterThan(0);
      const second = playSteamYear(false);
      expect(second.hash).toBe(first.hash);
    },
  );
});
