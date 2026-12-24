// Where a memory stands: every way it can come away from its spot, and every way back. What is lost is
// lost at six in the morning and not before, and nothing is lost that still has something to sit at by it.
import { KEEPSAKES } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { Building, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { hostPlaceId, porchPlaceId, sitePlaceId } from '../../src/state/evenings';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { invalidatePlaces, placeIndex } from '../../src/systems/places';
import { finishUpgrade } from '../../src/systems/tiers/api';
import { createTickCtx } from '../../src/turn';
import { place } from '../village/helpers';
import { run } from '../helpers';
import {
  at,
  bench,
  benchPlace,
  DAY,
  everywhere,
  fp,
  happened,
  hourPass,
  kinds,
  passTo,
  put,
  rememberingVillage,
  rowOf,
} from './kit';

const send = (s: WorldState, cmd: Parameters<typeof run>[1]) => {
  const ctx = run(s, cmd, 0, s.lastTurn + 1);
  const no = ctx.events.find((e) => e.e === 'command.rejected');
  if (no) throw new Error(JSON.stringify(no));
};
const move = (s: WorldState, id: number, x: number, z: number) =>
  send(s, { t: 'decor.move', id, fx: fp(x), fz: fp(z), rot: 0 });

/** A bench where two things happened, and the state it was in. */
function remembered(x = 50, z = 58) {
  const s = rememberingVillage();
  const id = bench(s, x, z);
  happened(s, benchPlace(id));
  happened(s, benchPlace(id), 'tea');
  rowOf(s, benchPlace(id)).regulars = [
    [s.residents[0]!.id, 6],
    [s.residents[1]!.id, 4],
  ];
  return { s, id };
}

describe('a bench where something happened', () => {
  it('keeps it two tiles along, and measures from the spot however it gets there', () => {
    const { s, id } = remembered();
    move(s, id, 50 + KEEPSAKES.hold, 58);
    expect(kinds(s, benchPlace(id))).toEqual(['picnic', 'tea']);
    // Two more is four from where it happened.
    move(s, id, 50 + 2 * KEEPSAKES.hold, 58);
    expect(kinds(s, benchPlace(id))).toEqual([]);
    expect(everywhere(s).waiting.length).toBe(2);
  });

  it('gets it back, with its regulars, when it is moved back the same day, while the clock stands', () => {
    const { s, id } = remembered();
    const before = hashState({ ...s, lastTurn: 0 });
    const tick = s.tick;
    move(s, id, 70, 58);
    expect(kinds(s, benchPlace(id))).toEqual([]);
    expect(rowOf(s, benchPlace(id)).regulars).toBeUndefined();
    move(s, id, 50, 58);
    expect(s.tick).toBe(tick);
    expect(kinds(s, benchPlace(id))).toEqual(['picnic', 'tea']);
    expect(rowOf(s, benchPlace(id)).regulars!.map((r) => r[1])).toEqual([6, 4]);
    expect(s.keepsakes.orphans).toEqual([]);
    expect(s.keepsakes.lost).toBe(0);
    expect(hashState({ ...s, lastTurn: 0 })).toBe(before);
  });

  it('leaves it for the bench put there instead, until six', () => {
    const { s, id } = remembered();
    send(s, { t: 'decor.remove', ids: [id] });
    expect(everywhere(s)).toEqual({
      kept: [],
      waiting: [`${58 * MAP_SIZE + 50} picnic`, `${58 * MAP_SIZE + 50} tea`],
    });
    passTo(s, DAY, 23);
    // Undo puts down a new bench where the old one stood.
    const again = put(s, 'bench', 50, 58);
    expect(kinds(s, benchPlace(again))).toEqual(['picnic', 'tea']);
    expect(rowOf(s, benchPlace(again)).regulars!.length).toBe(2);
    passTo(s, DAY + 2, 8);
    expect(kinds(s, benchPlace(again))).toEqual(['picnic', 'tea']);
    expect(s.keepsakes.lost).toBe(0);
  });

  it('is forgotten at six the next morning when nothing was, and never on a few hours’ notice', () => {
    const { s, id } = remembered();
    send(s, { t: 'decor.remove', ids: [id] });
    passTo(s, DAY + 1, 5);
    expect(everywhere(s).waiting.length).toBe(2);
    passTo(s, DAY + 1, 6);
    expect(everywhere(s)).toEqual({ kept: [], waiting: [] });
    expect(s.keepsakes.lost).toBe(2);
    const again = put(s, 'bench', 50, 58);
    expect(kinds(s, benchPlace(again))).toEqual([]);

    const late = remembered();
    passTo(late.s, DAY + 1, 2);
    send(late.s, { t: 'decor.remove', ids: [late.id] });
    passTo(late.s, DAY + 1, 20);
    expect(everywhere(late.s).waiting.length).toBe(2);
    passTo(late.s, DAY + 2, 6);
    expect(everywhere(late.s).waiting.length).toBe(0);
  });

  it('is taken on by a bench that already stands beside it, and by nothing farther off', () => {
    const { s, id } = remembered();
    // Its own spot is full of seats: a table two along, in the same spot of the town, and a bench far off.
    const beside = bench(s, 52, 58);
    const far = bench(s, 50, 64);
    happened(s, benchPlace(far), 'raid-turned', [s.residents[0]!.id, s.residents[1]!.id], { n: 5 });
    send(s, { t: 'decor.remove', ids: [id] });
    hourPass(s);
    expect(kinds(s, benchPlace(beside))).toEqual(['picnic', 'tea']);
    expect(kinds(s, benchPlace(far))).toEqual(['raid-turned']);
    expect(s.keepsakes.orphans).toEqual([]);
  });

  it('is not a lamp’s to keep, nor a family’s porch’s, nor a walk’s that goes by', () => {
    const s = rememberingVillage();
    // A walk of lanterns down the street, and a bench on its own ground with something to remember.
    for (const z of [55, 58, 61, 64, 67]) put(s, 'lantern', 65, z);
    const id = bench(s, 66, 61);
    const walk = placeIndex(s).places.find((p) => p.def === 'lantern-walk')!;
    expect(walk.tiles).toContain(61 * MAP_SIZE + 65);
    happened(s, benchPlace(id));
    send(s, { t: 'decor.remove', ids: [id] });
    expect(kinds(s, walk.id)).toEqual([]);
    expect(everywhere(s)).toEqual({ kept: [], waiting: [`${61 * MAP_SIZE + 66} picnic`] });
    // Outside somebody's own door it is no different.
    const t = rememberingVillage();
    const home = t.buildings.find((b) => b.def === 'cottage' && b.stage === 'built')!;
    home.rt = { ...home.rt, modules: [['front', 'porch']] } as Building['rt'];
    invalidatePlaces(t);
    hourPass(t);
    const porch = porchPlaceId(home.id);
    const spot = rowOf(t, porch) && placeIndex(t).byId.get(porch)!.tile;
    const by = bench(t, (spot % MAP_SIZE) + 1, Math.floor(spot / MAP_SIZE) + 1);
    happened(t, benchPlace(by));
    send(t, { t: 'decor.remove', ids: [by] });
    expect(everywhere(t).kept).toEqual([]);
    expect(everywhere(t).waiting.length).toBe(1);
  });

  it('waits in a save like anything else', () => {
    const { s, id } = remembered();
    send(s, { t: 'decor.remove', ids: [id] });
    const copy = deserialize(serialize(s));
    expect(hashState(copy)).toBe(hashState(s));
    for (const w of [s, copy]) {
      const again = put(w, 'bench', 51, 59);
      expect(kinds(w, benchPlace(again))).toEqual(['picnic', 'tea']);
    }
    expect(hashState(copy)).toBe(hashState(s));
  });

  it('is let go by a plan that takes the bench up, and comes back with a bench', () => {
    const { s, id } = remembered();
    send(s, {
      t: 'plan.add',
      name: 'A straight road',
      items: [
        { cmd: { t: 'decor.remove', ids: [id] } },
        {
          cmd: {
            t: 'road.paint',
            kind: 'lane',
            tiles: [
              [50, 57],
              [50, 58],
              [50, 59],
            ],
          },
        },
      ],
    });
    expect(kinds(s, benchPlace(id))).toEqual(['picnic', 'tea']);
    const plan = s.plans[s.plans.length - 1]!;
    send(s, { t: 'plan.approve', id: plan.id });
    expect(plan).toMatchObject({ applied: 2, skipped: 0 });
    expect(s.map.road[58 * MAP_SIZE + 50]).toBeGreaterThan(0);
    expect(everywhere(s).waiting.length).toBe(2);
    // The road stays: the bench goes back beside it, and that is near enough.
    const again = put(s, 'bench', 52, 58);
    expect(kinds(s, benchPlace(again))).toEqual(['picnic', 'tea']);
  });
});

describe('a building where something happened', () => {
  function tavern(s: WorldState, x = 70, z = 60): Building {
    const b = place(s, 'tavern', x, z);
    hourPass(s);
    return b;
  }

  it('keeps it while the builders have it apart, and leaves it when it is moved away', () => {
    const s = rememberingVillage();
    const b = tavern(s);
    const id = hostPlaceId(b.id);
    happened(s, id);
    b.stage = 'construction';
    invalidatePlaces(s);
    passTo(s, DAY + 9, 12);
    expect(kinds(s, id)).toEqual(['picnic']);
    b.stage = 'built';
    invalidatePlaces(s);
    hourPass(s);
    expect(kinds(s, id)).toEqual(['picnic']);
    send(s, { t: 'build.move', id: b.id, x: 84, z: 58, rot: 0 });
    expect(kinds(s, id)).toEqual([]);
    expect(everywhere(s).waiting.length).toBe(1);
    send(s, { t: 'build.move', id: b.id, x: 70, z: 60, rot: 0 });
    expect(kinds(s, id)).toEqual(['picnic']);
  });

  it('hands it to the building put up in its place, though that is not up yet', () => {
    const s = rememberingVillage();
    const b = tavern(s);
    happened(s, hostPlaceId(b.id));
    send(s, { t: 'build.remove', ids: [b.id] });
    expect(everywhere(s).waiting.length).toBe(1);
    send(s, { t: 'build.place', def: 'well', x: 71, z: 61, rot: 0 });
    const again = s.buildings[s.buildings.length - 1]!;
    expect(again.stage).toBe('construction');
    expect(kinds(s, hostPlaceId(again.id))).toEqual(['picnic']);
    passTo(s, DAY + 9, 12);
    expect(kinds(s, hostPlaceId(again.id))).toEqual(['picnic']);
    expect(s.keepsakes.lost).toBe(0);
  });

  it('is a home’s porch: it keeps it through a rebuilding and an empty house, and goes with the home', () => {
    const s = rememberingVillage();
    const home = s.buildings.find((b) => b.def === 'cottage')!;
    home.rt!.modules = [['front', 'porch']];
    invalidatePlaces(s);
    hourPass(s);
    const id = porchPlaceId(home.id);
    happened(s, id, 'raid-turned', [s.residents[0]!.id, s.residents[1]!.id], { n: 4 });
    // It grows in place: the same home, another house.
    finishUpgrade(s, createTickCtx(s), home);
    expect(home.def).not.toBe('cottage');
    hourPass(s);
    expect(kinds(s, id)).toEqual(['raid-turned']);
    // The family leaves, and it stands empty for a season.
    const family = s.households.find((h) => h.homeId === home.id)!;
    family.homeId = 0;
    invalidatePlaces(s);
    passTo(s, DAY + 8, 12);
    expect(kinds(s, id)).toEqual(['raid-turned']);
    family.homeId = home.id;
    invalidatePlaces(s);
    hourPass(s);
    expect(kinds(s, id)).toEqual(['raid-turned']);
    // The porch comes off, and the home with it.
    send(s, { t: 'build.remove', ids: [home.id] });
    expect(everywhere(s).waiting.length).toBe(1);
    passTo(s, DAY + 9, 7);
    expect(everywhere(s)).toEqual({ kept: [], waiting: [] });
    expect(s.keepsakes.lost).toBe(1);
  });
});

describe('a pattern where something happened', () => {
  /** The well on the lane with its two benches and a tree, which make a Well Gathering Place. */
  function wellPlace() {
    const s = rememberingVillage();
    const well = s.buildings.find((b) => b.def === 'well' && b.x === 60 && b.z === 52)!;
    const spot = benchPlace(bench(s, 58, 54));
    happened(s, spot);
    happened(s, hostPlaceId(well.id), 'tea');
    const other = put(s, 'bench', 62, 54);
    s.map.tree[55 * MAP_SIZE + 60] = 0x41;
    hourPass(s);
    const id = sitePlaceId('well-gathering-place', well.z * MAP_SIZE + well.x);
    return { s, well, spot, other, id };
  }

  it('takes over what happened at the pieces it is made of', () => {
    const { s, well, spot, id } = wellPlace();
    expect(s.hearth.sites.map((x) => x.pattern)).toContain('well-gathering-place');
    expect(kinds(s, id).sort()).toEqual(['picnic', 'tea']);
    expect(kinds(s, spot)).toEqual([]);
    expect(kinds(s, hostPlaceId(well.id))).toEqual([]);
    expect(s.keepsakes.orphans).toEqual([]);
  });

  it('gives each piece its own back when it comes apart, and takes them again when it is mended', () => {
    const { s, well, spot, other, id } = wellPlace();
    send(s, { t: 'decor.remove', ids: [other] });
    hourPass(s);
    expect(s.hearth.sites.map((x) => x.pattern)).not.toContain('well-gathering-place');
    expect(kinds(s, id)).toEqual([]);
    expect(kinds(s, spot)).toEqual(['picnic']);
    expect(kinds(s, hostPlaceId(well.id))).toEqual(['tea']);
    put(s, 'bench', 62, 54);
    hourPass(s);
    expect(kinds(s, id).sort()).toEqual(['picnic', 'tea']);
    expect(s.keepsakes.lost).toBe(0);
  });

  it('is a walk’s own while there is a walk, and its again when its lamp is put back', () => {
    const s = rememberingVillage();
    const lamps = [55, 58, 61, 64, 67].map((z) => put(s, 'lantern', 65, z));
    hourPass(s);
    const walk = placeIndex(s).places.find((p) => p.def === 'lantern-walk')!;
    happened(s, walk.id);
    const [memory] = rowOf(s, walk.id).memories!;
    // A bench beside it does not take it either, while the walk is there to keep it.
    bench(s, 66, Math.floor(memory!.tile / MAP_SIZE));
    expect(kinds(s, walk.id)).toEqual(['picnic']);
    const gone = s.decor.find((d) => d.id === lamps[2])!;
    const { fx, fz } = gone;
    s.decor.splice(
      s.decor.findIndex((d) => d.def === 'bench' && d.fx === fp(66)),
      1,
    );
    invalidatePlaces(s);
    send(s, { t: 'decor.remove', ids: [lamps[2]!] });
    hourPass(s);
    expect(everywhere(s).waiting.length).toBe(1);
    send(s, { t: 'decor.place', def: 'lantern', fx, fz, rot: 0 });
    hourPass(s);
    const again = placeIndex(s).places.find((p) => p.def === 'lantern-walk')!;
    expect(kinds(s, again.id)).toEqual(['picnic']);
    expect(s.keepsakes.lost).toBe(0);
  });

  it('is the festival’s for a night, and has its own back in the morning', () => {
    const { s, id } = wellPlace();
    s.festival.live = true;
    s.festival.plan = {
      season: 2,
      year: 1,
      festival: 'harvest-supper',
      site: { pattern: 'well-gathering-place', anchor: Number(id.split(':')[2]) },
      twist: null,
      menu: [],
      reserved: [],
    } as unknown as NonNullable<WorldState['festival']['plan']>;
    invalidatePlaces(s);
    hourPass(s);
    expect(kinds(s, id).sort()).toEqual(['picnic', 'tea']);
    s.festival.live = false;
    invalidatePlaces(s);
    hourPass(s);
    expect(kinds(s, id).sort()).toEqual(['picnic', 'tea']);
    expect(s.keepsakes.orphans).toEqual([]);
  });

  it('forgets nothing for having more to tell than five, and draws for five', () => {
    const { s, id } = wellPlace();
    const row = rowOf(s, id);
    const [m] = row.memories!;
    row.memories = Array.from({ length: 7 }, (_, i) => ({ ...m!, day: i }));
    hourPass(s);
    expect(rowOf(s, id).memories!.length).toBe(7);
    s.tick = at(DAY + 12, 12);
    happened(s, id, 'proposal', [s.residents[0]!.id, s.residents[1]!.id], {});
    // One comes in for the lightest, one for one.
    expect(rowOf(s, id).memories!.length).toBe(7);
    expect(findById(s.buildings, 1)).toBeDefined();
  });
});
