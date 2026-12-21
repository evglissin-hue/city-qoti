// Four more trees. Worldgen sets the new wild species without moving anything else: every
// layer but the trees' species, the tree layer's presence and stages, the meta and the stream's end
// state hash to what they were before P9G (recorded from the cycle branch before the change).
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import { LAYER_NAMES, TREE_SPECIES, treeSpecies, treeStage, treeValue } from '../../src/map/layers';
import { generateValley, tileHash, wildSpecies, WATERSIDE_REACH } from '../../src/map/worldgen';
import { createWorld, defaultSettings } from '../../src/state/create';
import { fnv64Hex } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { createTickCtx, applyTurns } from '../../src/turn';

/** Everything worldgen makes but the species of the trees, as one hash. */
function allButSpecies(seed: string): string {
  const v = generateValley(seed, defaultSettings());
  // The district layer (save version 14) came after this record; it is all zeros at founding.
  if (v.map.district.some((d) => d !== 0)) throw new Error('a district at founding');
  const parts = LAYER_NAMES.filter((n) => n !== 'tree' && n !== 'district').map((n) => {
    const l = v.map[n];
    return fnv64Hex(new Uint8Array(l.buffer, l.byteOffset, l.byteLength));
  });
  parts.push(fnv64Hex(Uint8Array.from(v.map.tree, (t) => (t ? 1 + treeStage(t) : 0))));
  parts.push(JSON.stringify(v.meta), Array.from(v.worldgenRng).join(','));
  // Bytes of the text (all of it ASCII), without TextEncoder, which the sim's types do not know.
  return fnv64Hex(Uint8Array.from(parts.join('|'), (c) => c.charCodeAt(0) & 255));
}

/** Recorded before P9G (scratch script over `generateValley`, same hash as above). */
const BEFORE: [string, string][] = [
  ['alpha', 'ffcec3a9aa136bed'],
  ['willow', 'af180a954f678e47'],
  ['hazel', '7f1cba6394437774'],
  ['millpond', 'd08b41fc20e01ada'],
];

describe('P9G: four more trees in the sim', () => {
  for (const [seed, hash] of BEFORE)
    it(`${seed}: worldgen changes nothing but the species of some trees`, () => {
      expect(allButSpecies(seed)).toBe(hash);
    });

  it('a new valley has every wild species and no poplar', () => {
    for (const seed of ['alpha', 'hazel']) {
      const v = generateValley(seed, defaultSettings());
      const counts = new Map<number, number>();
      for (const t of v.map.tree) if (t) counts.set(treeSpecies(t), (counts.get(treeSpecies(t)) ?? 0) + 1);
      for (const t of content.trees) {
        if (t.habitat === 'planted') expect(counts.get(t.species) ?? 0, `${seed} ${t.id}`).toBe(0);
        else expect(counts.get(t.species) ?? 0, `${seed} ${t.id}`).toBeGreaterThan(50);
      }
    }
  });

  it('the new species only ever stand in for the classic one their habitat names', { tags: ['long'] }, () => {
    const { oak, birch, pine, willow, maple, rowan } = TREE_SPECIES;
    for (let k = 0; k < 4000; k++) {
      const h = tileHash(12345, k);
      for (const legacy of [oak, birch, pine])
        for (const height of [1, 3, 5, 7, 9, 11])
          for (const d of [4, WATERSIDE_REACH, 20])
            for (const fringe of [false, true]) {
              const s = wildSpecies(legacy, height, d, fringe, h);
              if (s === legacy) continue;
              if (legacy === pine) expect(s).toBe(rowan);
              else expect([willow, maple]).toContain(s);
              if (s === willow) expect(d).toBeLessThanOrEqual(WATERSIDE_REACH);
            }
    }
  });

  it('every species can be planted, and its tile saves and loads with it', { tags: ['long'] }, () => {
    const world = createWorld('p9g-plant', defaultSettings());
    const ctx = createTickCtx(world);
    const spots: [string, number, number][] = [];
    // Plant each species on an empty tile near the start, one apart.
    const { startArea } = world.meta;
    let x = startArea[0] + 1;
    const z = startArea[1] + 1;
    for (const t of content.trees) {
      while (
        world.map.tree[z * MAP_SIZE + x] ||
        world.map.occupant[z * MAP_SIZE + x] ||
        world.map.road[z * MAP_SIZE + x]
      )
        x++;
      spots.push([t.id, x, z]);
      x += 2;
    }
    applyTurns(
      world,
      [
        {
          t: 1,
          cmds: spots.map(([species, px, pz], seq) => ({
            seat: 0,
            seq,
            cmd: { t: 'tree.plant' as const, species: species as never, x: px, z: pz },
          })),
        },
      ],
      ctx,
    );
    const back = deserialize(serialize(world));
    for (const [id, px, pz] of spots) {
      const def = content.treeById.get(id)!;
      expect(back.map.tree[pz * MAP_SIZE + px], id).toBe(treeValue(def.species, 0));
    }
    // And grown: the layer keeps species 4 to 7 at every stage.
    for (const t of content.trees)
      for (let st = 0; st <= 3; st++) {
        const w = deserialize(serialize(world));
        w.map.tree[0] = treeValue(t.species, st);
        const r = deserialize(serialize(w));
        expect(treeSpecies(r.map.tree[0]!)).toBe(t.species);
        expect(treeStage(r.map.tree[0]!)).toBe(st);
      }
  });
});
