// The master's chair: a festival on a built-up site (the grown village's lantern walk ran its stage
// over cobbles beside a cottage and its strings across a roof) dresses only its open ground, and no
// dancer is posed into a building. The class check: every piece and every pose on open ground.
import { TILE_FP, type FestivalView } from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import {
  bandSpots,
  festivalPose,
  hasStage,
  resetFestivalDance,
  ringCentre,
  setFestivalGround,
  stageAt,
} from './festivalDance';
import {
  danceMiddle,
  freeSpot,
  lineClear,
  nearestOpen,
  openRadius,
  openTile,
  roomAt,
  standsAbout,
  wayClear,
  type GroundReads,
  type StandingReads,
} from './festivalGround';
import { festivalSite } from './festivalSite';

/** A 192-wide map with a few buildings, a road row and a strip of river. */
function ground(opts: { buildings?: [number, number][]; road?: number; water?: number } = {}): GroundReads {
  const b = new Set((opts.buildings ?? []).map(([x, z]) => z * 192 + x));
  return {
    occupant: (x, z) => (b.has(z * 192 + x) ? 7 : 0),
    road: (_x, z) => (z === opts.road ? 3 : 0),
    water: (_x, z) => (z === opts.water ? 1 : 0),
  };
}

const RECT: [number, number, number, number] = [100, 100, 109, 109];

afterEach(() => {
  setFestivalGround(null);
  resetFestivalDance();
});

describe('open ground', () => {
  it('a tile with a building or water is never open; a road is open for posts but not the stage', () => {
    const m = ground({ buildings: [[101, 101]], road: 103, water: 105 });
    expect(openTile(m, 101.5, 101.5)).toBe(false);
    expect(openTile(m, 102.5, 105.2)).toBe(false);
    expect(openTile(m, 102.5, 103.5)).toBe(true);
    expect(openTile(m, 102.5, 103.5, false)).toBe(false);
    expect(openTile(m, 102.5, 102.5, false)).toBe(true);
    // Nobody stands in the corn.
    const fieldOwner = new Int32Array(192 * 192);
    fieldOwner[102 * 192 + 102] = 9;
    expect(openTile({ ...m, layers: { fieldOwner } }, 102.5, 102.5)).toBe(false);
    expect(openTile({ ...m, layers: { fieldOwner } }, 101.5, 102.5)).toBe(true);
  });

  it('a string over a roof is not clear', () => {
    const m = ground({ buildings: [[105, 105]] });
    expect(lineClear(m, 103.5, 103.5, 107.5, 107.5)).toBe(false);
    expect(lineClear(m, 103.5, 101.5, 108.5, 101.5)).toBe(true);
  });

  it('a way through a river or a house is no way, and one along a road is', () => {
    const m = ground({ buildings: [[105, 105]], road: 102, water: 108 });
    expect(wayClear(m, 101.5, 102.5, 108.5, 102.5)).toBe(true);
    expect(wayClear(m, 105.5, 103.5, 105.5, 107.5)).toBe(false);
    expect(wayClear(m, 102.5, 106.5, 102.5, 109.5)).toBe(false);
    // One can see across the water all the same.
    expect(lineClear(m, 102.5, 106.5, 102.5, 109.5)).toBe(true);
  });

  it('the stage takes a free three by one spot off the roads, nearest the asked place, or none', () => {
    const blocked: [number, number][] = [];
    for (let x = 100; x <= 109; x++) blocked.push([x, 100]);
    const m = ground({ buildings: blocked, road: 101 });
    const s = freeSpot(m, RECT, 3, 1, { x: 105, z: 100 });
    expect(s).not.toBeNull();
    // Rows 100 (buildings) and 101 (road) are not open: the stage lands on row 102.
    expect(s!.z).toBe(102.5);
    for (let dx = -1; dx <= 1; dx++) expect(openTile(m, s!.x + dx, s!.z, false)).toBe(true);
    const full: [number, number][] = [];
    for (let z = 100; z <= 109; z++) for (let x = 100; x <= 109; x += 2) full.push([x, z]);
    expect(freeSpot(ground({ buildings: full }), RECT, 3, 1, { x: 105, z: 100 })).toBeNull();
  });

  it('the ring stops where the ground does', () => {
    const m = ground({ buildings: [[106, 104]] });
    const r = openRadius(m, 104.5, 104.5, 5);
    expect(r).toBeGreaterThan(0.5);
    expect(r).toBeLessThan(2);
    expect(openRadius(ground(), 104.5, 104.5, 4)).toBe(4);
    expect(nearestOpen(m, 106.5, 104.5, RECT)).not.toEqual({ x: 106.5, z: 104.5 });
  });
});

describe('room to dance', () => {
  const middle = { x: 105, z: 105.6 };
  const at = (def: string, x: number, z: number, rot = 0) => ({ def, fx: x * TILE_FP, fz: z * TILE_FP, rot });
  const dressed = (decor: ReturnType<typeof at>[], trees: [number, number][] = []): StandingReads => ({
    ...ground(),
    tree: (x, z) => (trees.some(([tx, tz]) => tx === x && tz === z) ? 1 : 0),
    decor: { values: () => decor },
  });

  it('is kept clear of what stands about, and flowers are danced over', () => {
    const m = dressed(
      [at('bench', 104, 104), at('wildflowers', 105, 105), at('bench', 130, 104)],
      [[108, 103]],
    );
    const round = standsAbout(m, RECT);
    expect(round).toHaveLength(2);
    expect(round[0]).toMatchObject({ x: 104, z: 104 });
    expect(round[1]).toMatchObject({ x: 108.5, z: 103.5 });
    const r = roomAt(m, round, middle.x, middle.z, 4);
    expect(r).toBeLessThan(Math.hypot(1, 1.6));
    expect(r).toBeGreaterThan(0.8);
    expect(roomAt(m, [], middle.x, middle.z, 4)).toBe(4);
    // A length of fence is a row of posts across its tile, whichever way it runs.
    const rail = standsAbout(dressed([at('fence', 104, 104)]), RECT);
    expect(rail.length).toBeGreaterThan(2);
    expect(Math.max(...rail.map((o) => o.x)) - Math.min(...rail.map((o) => o.x))).toBeGreaterThan(0.7);
  });

  it('is in the middle of the site, unless there is a good deal more of it elsewhere', () => {
    const open = danceMiddle(ground(), RECT, middle, [], 4)!;
    expect(open).toMatchObject({ x: 105, z: 105.6, street: false });
    expect(open.radius).toBeGreaterThan(3);
    // A workshop on the green: the dance is beside it, with room about it.
    const shed: [number, number][] = [];
    for (let x = 103; x <= 106; x++) for (let z = 103; z <= 106; z++) shed.push([x, z]);
    const m = ground({ buildings: shed });
    const beside = danceMiddle(m, [100, 100, 115, 109], middle, [], 4)!;
    expect(openTile(m, beside.x, beside.z)).toBe(true);
    expect(beside.radius).toBeGreaterThan(3);
    // In a street there is dancing in the road, and nothing to put a pole in.
    const row: [number, number][] = [];
    for (let x = 98; x <= 112; x++)
      for (const z of [100, 101, 102, 103, 105, 106, 107, 108, 109]) row.push([x, z]);
    const street = danceMiddle(ground({ buildings: row, road: 104 }), RECT, middle, [], 4)!;
    expect(street.street).toBe(true);
    const full: [number, number][] = [];
    for (let x = 100; x <= 109; x++) for (let z = 100; z <= 109; z++) full.push([x, z]);
    expect(danceMiddle(ground({ buildings: full }), RECT, middle, [], 4)).toBeNull();
  });
});

describe('the dance keeps to open ground', () => {
  const festival = { live: true, plan: { site: { rect: RECT } } } as unknown as FestivalView;

  it('no pose lands on a building, over many residents and moments', () => {
    const m = ground({
      buildings: [
        [103, 103],
        [104, 103],
        [107, 106],
        [101, 108],
      ],
    });
    const site = festivalSite(festival)!;
    const centre = { x: 105.5, z: 105.5 };
    setFestivalGround({
      stage: freeSpot(m, RECT, 3, 1, { x: centre.x, z: 101 }),
      centre,
      radius: openRadius(m, centre.x, centre.z, site.radius),
      open: (x, z) => openTile(m, x, z),
    });
    let posed = 0;
    for (let t = 0; t < 20; t += 0.37)
      for (let id = 1; id <= 60; id++) {
        const p = festivalPose(id, 104.5, 104.5, t, festival);
        if (!p) continue;
        posed++;
        expect(openTile(m, p.x, p.z), `resident ${id} at ${p.x}, ${p.z}`).toBe(true);
      }
    expect(posed).toBeGreaterThan(100);
  });

  it('with no room for a stage the band stands by the ring, facing in', () => {
    const site = festivalSite(festival)!;
    setFestivalGround({ stage: null, centre: { x: 105, z: 105 }, radius: 3, open: () => true });
    expect(hasStage()).toBe(false);
    const spots = bandSpots(site);
    expect(spots).toHaveLength(3);
    for (const s of spots) expect(Math.hypot(s.x - 105, s.z - 105)).toBeLessThan(1.6);
    expect(ringCentre(site)).toEqual({ x: 105, z: 105 });
  });

  it('a stage found on open ground is where the band plays', () => {
    const site = festivalSite(festival)!;
    setFestivalGround({
      stage: { x: 102.5, z: 101.5 },
      centre: { x: 105, z: 105 },
      radius: 3,
      open: () => true,
    });
    expect(stageAt(site)).toEqual({ x: 102.5, z: 101.5 });
    expect(bandSpots(site).every((s) => s.z === 101.5)).toBe(true);
  });
});
