// P7 merge, found by the dead-end hunt: findSpot never offers a spot whose door the walk grid shuts
// out, and the planner sets none down whichever advisor chose it. The sim's CUT_OFF check
// (townReachesDoor) ignored decor then, so the beekeeper's second apiary (P7H's story) went down with
// its door in the cherry trees the story had set round Juniper's home on an earlier day, and stood at
// 0 of 600 work with two builders free (the audit's builders-idle on hazel/year and hazel/village).
// Since P7's door rule the sim refuses such a site too (the town's reach counts decor that blocks
// walking, and build.place closes the building's own footprint first); the planner's guard stays.
import { content } from '@qoti/content';
import {
  applyTurn,
  createTickCtx,
  doorTile,
  TICKS_PER_HOUR,
  TILE_FP,
  townReachesDoor,
  type Building,
  type Command,
  type Rot4,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { command, doorShut, doorWalkable, findSpot, runTicks, startingTown, type Hamlet } from './hamlet';
import { Planner } from './planner';

const DEF = 'apiary';
const S = 192;

function town(): Hamlet {
  const h = startingTown('door-walk-1', { standIn: false });
  h.world.time.connected = [0, 1];
  runTicks(h, 2 * TICKS_PER_HOUR);
  return h;
}

/** Whether tile `t` lies under a `def` set down at x, z (any turn of a square footprint). */
function under(def: string, x: number, z: number): (t: number) => boolean {
  const [fw, fd] = content.buildingById.get(def)!.size;
  expect(fw).toBe(fd);
  return (t) => {
    const tx = t % S;
    const tz = Math.floor(t / S);
    return tx >= x && tx < x + fw && tz >= z && tz < z + fd;
  };
}

/** A cherry tree, which blocks walking, on each tile; true when every one went in. */
function plant(h: Hamlet, tiles: Iterable<number>): boolean {
  const all = [...tiles];
  expect(all.some((t) => h.world.map.road[t])).toBe(false);
  const cmds = all.map((t) => ({
    t: 'decor.place' as const,
    def: 'cherry-tree',
    fx: (t % S) * TILE_FP + TILE_FP / 2,
    fz: Math.floor(t / S) * TILE_FP + TILE_FP / 2,
    rot: 0,
  }));
  return command(h, cmds).every(Boolean);
}

/** The sim's answer to one command: its reject reason, or null when it is taken. */
function answer(h: Hamlet, cmd: Command): string | null {
  const ctx = createTickCtx(h.world);
  applyTurn(h.world, { t: h.world.lastTurn + 1, cmds: [{ seat: 0, seq: 1, cmd }] }, ctx);
  const e = ctx.events.find((ev) => ev.e === 'command.rejected');
  return e && e.e === 'command.rejected' ? e.reason : null;
}

describe('a spot for a building', { timeout: 60_000 }, () => {
  it('is never one whose every way to its door is in the trees', () => {
    const h = town();
    const w = h.world;
    const spot = findSpot(w, DEF);
    expect(spot).not.toBeNull();
    const [x, z] = spot!;
    const inside = under(DEF, x, z);
    // A cherry tree on the door of each of the footprint's four turns and on every way onto it (a
    // tile a building stands on is shut already).
    const trees = new Set<number>();
    for (let rot = 0; rot < 4; rot++) {
      const door = doorTile({ def: DEF, x, z, rot: rot as Rot4 } as Building);
      for (const t of [door, door + 1, door - 1, door + S, door - S])
        if (!inside(t) && !w.map.occupant[t]) trees.add(t);
    }
    expect(plant(h, trees)).toBe(true);
    // The sim's check refuses every turn (the town's reach counts the trees), as the walk grid does.
    for (let rot = 0; rot < 4; rot++) {
      expect(townReachesDoor(w, { def: DEF, x, z, rot: rot as Rot4 })).toBe(false);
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

  it('is never taken by the planner with its door shut in, whichever advisor chose it', () => {
    // Hazel's shape: the door's own tile free and every way onto it in the trees. A garden bed, as
    // a starting town may not raise an apiary yet.
    const h = town();
    const w = h.world;
    const bed = 'garden-bed';
    const [x, z, rot] = findSpot(w, bed)!;
    const inside = under(bed, x, z);
    const door = doorTile({ def: bed, x, z, rot } as Building);
    const ways = [door + 1, door - 1, door + S, door - S].filter((t) => !inside(t) && !w.map.occupant[t]);
    expect(ways.length).toBeGreaterThan(0);
    expect(plant(h, ways)).toBe(true);
    // The door's own step is free, so the town's reach gets to it across the bed's own footprint;
    // build.place closes the footprint first (placedReaches) and says CUT_OFF.
    expect(townReachesDoor(w, { def: bed, x, z, rot })).toBe(true);
    expect(answer(h, { t: 'build.place', def: bed, x, z, rot })).toBe('CUT_OFF');
    expect(doorShut(w, bed, x, z, rot)).toBe(true);
    const p = new Planner(h);
    expect(p.buildAt('a garden bed in the trees', bed, x, z, rot)).toBeNull();
    expect(p.actions.at(-1)).toContain('(would wall a door)');
  });
});
