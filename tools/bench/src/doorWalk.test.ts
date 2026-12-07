// P7 merge, found by the dead-end hunt: findSpot never offers a spot whose door the walk grid shuts
// out. The sim's CUT_OFF check (townReachesDoor) ignores decor, so the beekeeper's second apiary
// (P7H's story) went down with its door in the cherry trees the story had set round Juniper's home
// on an earlier day, and stood at 0 of 600 work with two builders free (the audit's builders-idle
// on hazel/year and hazel/village).
import { content } from '@qoti/content';
import { doorTile, TICKS_PER_HOUR, TILE_FP, townReachesDoor, type Building, type Rot4 } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { command, doorShut, doorWalkable, findSpot, runTicks, startingTown } from './hamlet';

const DEF = 'apiary';
const S = 192;

describe('a spot for a building', { timeout: 60_000 }, () => {
  it('is never one whose every way to its door is in the trees', () => {
    const h = startingTown('door-walk-1', { standIn: false });
    const w = h.world;
    w.time.connected = [0, 1];
    runTicks(h, 2 * TICKS_PER_HOUR);
    const spot = findSpot(w, DEF);
    expect(spot).not.toBeNull();
    const [x, z] = spot!;
    const [fw, fd] = content.buildingById.get(DEF)!.size;
    expect(fw).toBe(fd);
    const inside = (t: number) => {
      const tx = t % S;
      const tz = Math.floor(t / S);
      return tx >= x && tx < x + fw && tz >= z && tz < z + fd;
    };
    // A cherry tree on the door of each of the footprint's four turns and on every way onto it (a
    // tile a building stands on is shut already).
    const trees = new Set<number>();
    for (let rot = 0; rot < 4; rot++) {
      const door = doorTile({ def: DEF, x, z, rot: rot as Rot4 } as Building);
      for (const t of [door, door + 1, door - 1, door + S, door - S])
        if (!inside(t) && !w.map.occupant[t]) trees.add(t);
    }
    expect([...trees].some((t) => w.map.road[t])).toBe(false);
    const planted = command(
      h,
      [...trees].map((t) => ({
        t: 'decor.place' as const,
        def: 'cherry-tree',
        fx: (t % S) * TILE_FP + TILE_FP / 2,
        fz: Math.floor(t / S) * TILE_FP + TILE_FP / 2,
        rot: 0,
      })),
    );
    expect(planted.every(Boolean)).toBe(true);
    // The sim's check still passes every turn; the walk grid shuts them all.
    for (let rot = 0; rot < 4; rot++) {
      expect(townReachesDoor(w, { def: DEF, x, z, rot: rot as Rot4 })).toBe(true);
      expect(doorShut(w, DEF, x, z, rot as Rot4)).toBe(true);
      expect(doorWalkable(w, DEF, x, z, rot as Rot4)).toBe(false);
    }
    expect(findSpot(w, DEF, 40, (x2, z2) => x2 === x && z2 === z)).toBeNull();
    // And elsewhere it still finds one, with a door a builder can walk to.
    const other = findSpot(w, DEF);
    expect(other).not.toBeNull();
    expect(doorShut(w, DEF, other![0], other![1], other![2])).toBe(false);
    expect(doorWalkable(w, DEF, other![0], other![1], other![2])).toBe(true);
  });
});
