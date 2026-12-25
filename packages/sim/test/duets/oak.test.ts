// Plant the green's oak (docs/spec/23-two-at-the-table.md, 8): one holds it and cannot see, one fills and can,
// and a spadeful is judged by how it leaned on the screen of whoever threw it.
import { content, DUETS, OAK } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, MAP_SIZE } from '../../src/constants';
import type { Duet, WorldState } from '../../src/contracts';
import { TREE_MATURE, TREE_SPECIES, treeStage, treeValue } from '../../src/map/layers';
import { greenOak } from '../../src/rules/duets';
import { hashState } from '../../src/state/hash';
import { countMatureTrees, treeToFell } from '../../src/systems/production/forestry';
import { trees } from '../../src/systems/trees';
import { createTickCtx } from '../../src/turn';
import {
  at,
  begun,
  does,
  greenVillage,
  leanAt,
  look,
  OAK_AT,
  OAK_NOW,
  OAK_WORD,
  planter,
  playOn,
  refused,
} from './kit';

const row = (s: WorldState) => s.duets.done[0]!;
const act = (s: WorldState): Duet => s.duets.now!;

/** Plays on with nobody doing anything until the act is at something. */
function until(s: WorldState, now: number): void {
  for (let k = 0; k < 200 && act(s) && act(s).data[OAK_AT.now] !== now; k++) playOn(s, [], 1);
}

describe('the hole on the green', () => {
  it('is dug on the nearest open ground to the hall, and waits for daylight', () => {
    const s = greenVillage();
    look(s);
    const [id, , tile, subject] = s.duets.ready[0]!;
    expect(id).toBe('oak');
    expect(s.buildings.find((b) => b.id === subject)!.def).toBe('town-hall');
    for (let j = -OAK.ground; j <= OAK.ground; j++)
      for (let i = -OAK.ground; i <= OAK.ground; i++) {
        const t = tile + j * 192 + i;
        expect(s.map.occupant[t]! + s.map.road[t]! + s.map.tree[t]! + s.map.water[t]!).toBe(0);
      }
    s.tick = at(4, 21);
    expect(does(s, { t: 'duet.begin', act: 'oak' })).toBe('NOT_YET');
  });

  it('is dug past the last houses when the town has built on all the ground by its hall', () => {
    const s = greenVillage();
    const hall = s.buildings.find((b) => b.def === 'town-hall')!;
    for (let z = hall.z - 26; z <= hall.z + 29; z++)
      for (let x = hall.x - 26; x <= hall.x + 29; x++) {
        const t = z * MAP_SIZE + x;
        if (x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE && !s.map.occupant[t]) s.map.lot[t] = 1;
      }
    look(s);
    const [id, , tile] = s.duets.ready[0]!;
    expect(id).toBe('oak');
    const off = Math.max(
      Math.abs((tile % MAP_SIZE) - hall.x),
      Math.abs(Math.floor(tile / MAP_SIZE) - hall.z),
    );
    expect(off).toBeGreaterThan(24);
    expect(off).toBeLessThanOrEqual(OAK.reach + 4);
  });

  it('is not dug in the snow', () => {
    const s = greenVillage();
    look(s);
    s.tick = at(3 * DAYS_PER_SEASON + 2, 10);
    expect(does(s, { t: 'duet.begin', act: 'oak' })).toBe('NOT_YET');
  });
});

describe('one holds and one fills', () => {
  it.each([
    [0, 0],
    [100, 100],
    [0, 250],
    [250, 250],
  ])('and it goes in, %i ms and %i ms from the relay', (a, b) => {
    const s = greenVillage();
    begun(s, 'oak');
    const events = playOn(s, [planter(0, a), planter(1, b)]);
    expect(refused(events).length).toBeLessThan(6);
    expect(row(s)).toMatchObject({ act: 'oak', seats: [0, 1], thing: 'the green' });
    // What the one with the spade saw is what was judged, however far off the relay is.
    expect(row(s).missed).toBe(0);
    expect(row(s).took).toBeLessThan(800);
  });

  it('and halfway they change places', () => {
    const s = greenVillage();
    begun(s, 'oak');
    until(s, OAK_NOW.fill);
    expect(act(s).data[OAK_AT.holds]).toBe(0);
    playOn(s, [planter(0, 0), planter(1, 0)], 1200, () => {
      if (act(s) && act(s).data[OAK_AT.now] === OAK_NOW.tread) expect(act(s).data[OAK_AT.holds]).toBe(1);
      return [];
    });
    expect(row(s).act).toBe('oak');
  });

  it('and a spadeful thrown while it leans comes out again', () => {
    const s = greenVillage();
    begun(s, 'oak');
    playOn(s, [planter(0, 100), planter(1, 100, (k) => k === 0)]);
    expect(row(s).missed).toBeGreaterThanOrEqual(1);
    expect(s.duets.over!.beat).toBe(OAK.spades + 1);
  });
});

describe('the lean', () => {
  it('goes on from where it was, and a push moves it at once', () => {
    const s = greenVillage();
    begun(s, 'oak');
    until(s, OAK_NOW.fill);
    playOn(s, [], 4);
    const before = leanAt(act(s), act(s).count);
    expect(Math.abs(before)).toBeGreaterThanOrEqual(OAK.knock[0] - 4);
    const way = before > 0 ? OAK_WORD.off : OAK_WORD.on;
    expect(does(s, { t: 'duet.act', n: way }, 0)).toBeNull();
    const after = leanAt(act(s), act(s).count);
    expect(Math.abs(before) - Math.abs(after)).toBeGreaterThanOrEqual(OAK.push - 2);
    // As it was a moment ago is still known: a wire is a moment long.
    expect(leanAt(act(s), act(s).count - 2)).toBeCloseTo(before, 0);
  });

  it('is moved by whoever has hold of it, and only talked about by whoever has the spade', () => {
    const s = greenVillage();
    begun(s, 'oak');
    until(s, OAK_NOW.fill);
    const had = act(s).data[OAK_AT.pushed];
    expect(does(s, { t: 'duet.act', n: OAK_WORD.on }, 1)).toBeNull();
    expect(act(s).data[OAK_AT.pushed]).toBe(had);
    expect(act(s).data[OAK_AT.call]).toBe(OAK_WORD.on);
    expect(does(s, { t: 'duet.act', n: OAK_WORD.spade }, 0)).toBe('NOT_READY');
    expect(does(s, { t: 'duet.act', n: OAK_WORD.tread }, 0)).toBe('NOT_READY');
    expect(does(s, { t: 'duet.act', n: 9 }, 1)).toBe('NOT_READY');
  });
});

describe('with a hand from the town', () => {
  it('is planted by a founder alone and a neighbor, whichever of them has the spade', () => {
    let missed = 0;
    for (let k = 0; k < 14; k++) {
      const s = greenVillage(['Ada']);
      s.seed += k * 7919;
      begun(s, 'oak');
      playOn(s, [planter(0, 0)]);
      expect(row(s)?.helper, `seed ${k}`).toBeTruthy();
      expect(row(s).took).toBeLessThan(1000);
      missed += row(s).missed;
    }
    // They are good at it, and human.
    expect(missed).toBeGreaterThan(0);
    expect(missed).toBeLessThan(16);
  }, 60_000);

  it('is steadied by feel when whoever has the spade says nothing at all', () => {
    const s = greenVillage(['Ada']);
    begun(s, 'oak');
    until(s, OAK_NOW.fill);
    // The founder has the spade after they have changed places; until then, a founder who only watches.
    act(s).data[OAK_AT.holds] = 1;
    playOn(s, [], 260);
    expect(Math.abs(leanAt(act(s), act(s).count))).toBeLessThan(OAK.knock[0]);
  });

  it('goes on when one of them drops in the middle of it', () => {
    const s = greenVillage();
    begun(s, 'oak');
    playOn(s, [planter(0, 0), planter(1, 0)], 90);
    s.time.connected = [1];
    playOn(s, [planter(1, 0)]);
    expect(row(s)).toMatchObject({ seats: [1] });
    expect(row(s).helper).toBeTruthy();
  });

  it('is put down when nobody does anything, and keeps', () => {
    const s = greenVillage();
    begun(s, 'oak');
    playOn(s, [], DUETS.settle + OAK.idle + 20);
    expect(s.duets.now).toBeNull();
    expect(s.duets.ready).toHaveLength(1);
  });

  it('comes out the same twice over', () => {
    const play = (): string => {
      const s = greenVillage(['Ada']);
      begun(s, 'oak');
      playOn(s, [planter(0, 0)]);
      return hashState(s);
    };
    expect(play()).toBe(play());
  });
});

describe('the tree everybody will know', () => {
  /** A green with the oak on it, planted in the first spring. */
  function planted(): { s: WorldState; tile: number } {
    const s = greenVillage();
    begun(s, 'oak');
    playOn(s, [planter(0, 0), planter(1, 0)]);
    return { s, tile: row(s).tile };
  }
  /** One turn of the trees' growing, on the morning of a day. */
  function grows(s: WorldState, day: number): void {
    s.tick = at(day, 7);
    trees.tick(s, createTickCtx(s));
  }

  it('is a sapling for a season, and a stage older with each one after', () => {
    const { s, tile } = planted();
    const other = tile + 9;
    const stage = (t: number): number => treeStage(s.map.tree[t]!);
    s.map.tree[other] = s.map.tree[tile]!;
    // The trees grow every other day.
    for (const day of [3, 5]) grows(s, day);
    expect([stage(tile), stage(other)]).toEqual([0, 2]);
    for (const day of [7, 9, 11]) grows(s, day);
    expect(stage(tile)).toBe(1);
    for (const day of [13, 15, 17]) grows(s, day);
    expect(stage(tile)).toBe(2);
    // Not in the snow; and it is a tree by its first spring.
    for (const day of [19, 21, 23]) grows(s, day);
    expect(stage(tile)).toBe(2);
    grows(s, 25);
    expect(stage(tile)).toBe(3);
  });

  it('is never felled for its timber, and nothing is built where it stands', () => {
    const { s, tile } = planted();
    s.map.tree[tile] = treeValue(TREE_SPECIES.oak, TREE_MATURE);
    expect(greenOak(s)).toBe(tile);
    const lodge = s.buildings[0]!;
    const def = content.buildingById.get(lodge.def)!;
    const near = countMatureTrees(s, lodge, def, 40);
    for (let k = 0; k <= near; k++) {
      const t = treeToFell(s, lodge, def, 40);
      expect(t).not.toBe(tile);
      if (t < 0) break;
      s.map.tree[t] = 0;
    }
    expect(countMatureTrees(s, lodge, def, 40)).toBe(0);
    expect(s.map.tree[tile]).toBeGreaterThan(0);
    const [x, z] = [tile % 192, Math.floor(tile / 192)];
    expect(s.decor.some((d) => d.def === 'oak-rail')).toBe(true);
    expect(does(s, { t: 'road.paint', kind: 'path', tiles: [[x, z]] })).toBeTruthy();
  });
});

describe('after', () => {
  it('there is a young oak on the green, a plate before it, and it is never offered again', () => {
    const s = greenVillage();
    begun(s, 'oak');
    playOn(s, [planter(0, 0), planter(1, 0)]);
    const { tile, plaque } = row(s);
    expect(s.map.tree[tile]).toBeGreaterThan(0);
    const plate = s.decor.find((d) => d.id === plaque)!;
    expect(plate.def).toBe('plaque-oak');
    expect(s.chronicle.at(-1)!.kind).toBe('duet-oak');
    look(s);
    expect(s.duets.ready).toEqual([]);
  });
});
