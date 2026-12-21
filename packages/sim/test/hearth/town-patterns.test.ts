// The Town's seven Pattern Book pages: each detector with a positive fixture and the negatives its
// rule names (docs/build/cycle-i4f-patterns-feats.md, The seven rules).
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { detectors } from '../../src/systems/hearth/patterns/detectors';
import { refreshStairs } from '../../src/systems/traffic/streets';
import { build, decor, plot, road, S, standardWorld, tree } from './helpers';
import {
  allotmentsScene,
  arcade,
  arcadeScene,
  bandstandScene,
  festivalScene,
  keep,
  quietScene,
  riversideScene,
  sanctuaryScene,
} from './townScenes';

function detect(state: WorldState, pattern: string) {
  const def = content.patternById.get(pattern)!;
  return detectors.get(def.detector)!(state, def);
}

describe('every Town page has a registered detector', () => {
  it('none of the seven is skipped by the engine', () => {
    for (const p of content.patterns.filter((x) => x.rank === 'town' && x.id !== 'old-town'))
      expect(detectors.has(p.detector), p.id).toBe(true);
  });
});

describe('Arcade Street', () => {
  function scene(opts: { gap?: number; lights?: number; facing?: 0 | 2 } = {}) {
    return arcadeScene(standardWorld(), opts);
  }

  it('three arcaded buildings side by side on one street, with two lights by their fronts', () => {
    const { w, homes } = scene();
    const sites = detect(w, 'arcade-street');
    expect(sites).toHaveLength(1);
    expect(sites[0]!.anchor).toBe(82 * S + 150);
    for (const h of homes) expect(sites[0]!.members).toContain(h.id);
  });

  it('not with a gap of two, one light, a building facing the other way or one without an arcade', () => {
    expect(detect(scene({ gap: 2 }).w, 'arcade-street')).toHaveLength(0);
    expect(detect(scene({ lights: 1 }).w, 'arcade-street')).toHaveLength(0);
    expect(detect(scene({ facing: 2 }).w, 'arcade-street')).toHaveLength(0);
    const bare = scene();
    delete bare.homes[1]!.rt!.modules;
    expect(detect(bare.w, 'arcade-street')).toHaveLength(0);
  });

  it('a fourth building at the far end keeps the anchor', () => {
    const { w } = scene();
    arcade(build(w, 'cottage', 157, 80));
    const sites = detect(w, 'arcade-street');
    expect(sites).toHaveLength(1);
    expect(sites[0]!.anchor).toBe(82 * S + 150);
  });
});

describe('Quiet Lane', () => {
  function scene(opts: { homes?: number; seats?: number; length?: number } = {}) {
    return quietScene(standardWorld(), opts);
  }

  it('a path of eight or more with four doors on it, quiet, and two seats', () => {
    const sites = detect(scene(), 'quiet-lane');
    expect(sites).toHaveLength(1);
    expect(sites[0]!.anchor).toBe(60 * S + 130);
    expect(sites[0]!.tiles).toHaveLength(10);
    expect(sites[0]!.members).toHaveLength(6);
  });

  it('not with three doors, one seat or seven tiles', () => {
    expect(detect(scene({ homes: 3 }), 'quiet-lane')).toHaveLength(0);
    expect(detect(scene({ seats: 1 }), 'quiet-lane')).toHaveLength(0);
    expect(detect(scene({ length: 7 }), 'quiet-lane')).toHaveLength(0);
  });

  it('a noisy tile splits the lane, and the quiet part is too short', () => {
    const w = scene();
    w.map.charmNoise[60 * S + 134] = 2;
    expect(detect(w, 'quiet-lane')).toHaveLength(0);
    w.map.charmNoise[60 * S + 134] = 1;
    expect(detect(w, 'quiet-lane')).toHaveLength(1);
  });

  it('a street is no lane', () => {
    const w = scene();
    for (let x = 130; x <= 139; x++) w.map.road[60 * S + x] = 3;
    expect(detect(w, 'quiet-lane')).toHaveLength(0);
  });

  it('a square of paving is no lane: eight steps end to end, not eight tiles', () => {
    const w = standardWorld();
    road(w, 'path', 130, 60, 132, 62);
    for (let k = 0; k < 4; k++) build(w, 'cottage', 126 + 2 * k, 63, 2);
    decor(w, 'bench', 133, 61);
    decor(w, 'bench', 133, 62);
    expect(detect(w, 'quiet-lane')).toHaveLength(0);
  });
});

describe('Festival Ground', () => {
  function scene(opts: { kept?: number; seats?: number } = {}) {
    return festivalScene(standardWorld(), opts);
  }

  it('an open lawn six tiles square with two kept pieces and four seats at its edge', () => {
    const sites = detect(scene(), 'festival-ground');
    expect(sites).toHaveLength(1);
    expect(sites[0]!.tiles).toHaveLength(36);
    expect(sites[0]!.members).toHaveLength(6);
  });

  it('not with one kept piece, three seats, or a road across the lawn', () => {
    expect(detect(scene({ kept: 1 }), 'festival-ground')).toHaveLength(0);
    expect(detect(scene({ seats: 3 }), 'festival-ground')).toHaveLength(0);
    const paved = scene();
    road(paved, 'path', 162, 102, 162, 102);
    expect(detect(paved, 'festival-ground')).toHaveLength(0);
  });

  it('festival pieces still out for the festival are not kept ones', () => {
    const w = scene();
    for (const d of w.decor) if (d.festival) d.festival.kept = false;
    expect(detect(w, 'festival-ground')).toHaveLength(0);
  });

  it('a third kept piece away from the seats keeps the ground (review: the fullest square won)', () => {
    const w = festivalScene(standardWorld());
    const before = detect(w, 'festival-ground');
    keep(w, decor(w, 'bunting', 161, 105));
    const after = detect(w, 'festival-ground');
    expect(after).toHaveLength(1);
    expect(after[0]!.anchor).toBe(before[0]!.anchor);
  });

  it('a lawn larger than six tiles holds kept pieces further apart', () => {
    const w = standardWorld();
    // An eight-tile lawn ringed by paths, a kept piece in two opposite corners, four seats at its edge.
    road(w, 'path', 159, 99, 168, 99);
    road(w, 'path', 159, 108, 168, 108);
    road(w, 'path', 159, 99, 159, 108);
    road(w, 'path', 168, 99, 168, 108);
    keep(w, decor(w, 'bunting', 160, 100));
    keep(w, decor(w, 'flower-arch', 167, 107));
    for (const x of [161, 163, 165, 167]) decor(w, 'bench', x, 100);
    const sites = detect(w, 'festival-ground');
    expect(sites).toHaveLength(1);
    expect(sites[0]!.tiles).toHaveLength(64);
  });

  it('a site that gains a piece keeps its anchor', () => {
    const w = festivalScene(standardWorld());
    const before = detect(w, 'festival-ground')[0]!.anchor;
    keep(w, decor(w, 'bunting', 166, 104));
    expect(detect(w, 'festival-ground')[0]!.anchor).toBe(before);
  });
});

describe('Allotments', () => {
  function scene(opts: { beds?: number; barrel?: boolean; path?: boolean } = {}) {
    return allotmentsScene(standardWorld(), opts);
  }

  it('four beds close together, a path between them, a rack, a barrel and a bench', () => {
    const sites = detect(scene(), 'allotments');
    expect(sites).toHaveLength(1);
    expect(sites[0]!.anchor).toBe(120 * S + 170);
    expect(sites[0]!.members).toHaveLength(7);
  });

  it('not with three beds, no rain barrel or no path', () => {
    expect(detect(scene({ beds: 3 }), 'allotments')).toHaveLength(0);
    expect(detect(scene({ barrel: false }), 'allotments')).toHaveLength(0);
    expect(detect(scene({ path: false }), 'allotments')).toHaveLength(0);
  });

  it('a bed too far from the others is a plot of its own', () => {
    const w = scene({ beds: 3 });
    plot(w, 185, 120);
    expect(detect(w, 'allotments')).toHaveLength(0);
  });
});

describe('Riverside Steps', () => {
  function scene(opts: { raised?: boolean; seat?: boolean; lantern?: boolean } = {}) {
    return riversideScene(standardWorld(), opts);
  }

  it('a path to the water with stairs on it, a seat and a lantern where it meets the river', () => {
    const sites = detect(scene(), 'riverside-steps');
    expect(sites).toHaveLength(1);
    expect(sites[0]!.anchor).toBe(50 * S + 102);
    expect(sites[0]!.members).toHaveLength(2);
  });

  it('not on a flat bank (no stairs), nor without the seat or the lantern', () => {
    expect(detect(scene({ raised: false }), 'riverside-steps')).toHaveLength(0);
    expect(detect(scene({ seat: false }), 'riverside-steps')).toHaveLength(0);
    expect(detect(scene({ lantern: false }), 'riverside-steps')).toHaveLength(0);
  });

  it('not with the stairs more than five steps up the path', () => {
    const w = standardWorld();
    road(w, 'path', 102, 50, 112, 50);
    for (let x = 109; x <= 114; x++) w.map.height[50 * S + x] = 3;
    refreshStairs(w, null, [100, 48, 114, 52]);
    decor(w, 'bench', 103, 51);
    decor(w, 'lantern', 102, 49);
    expect(detect(w, 'riverside-steps')).toHaveLength(0);
  });

  it("a bridge's deck over the water is not the river's edge", () => {
    const w = standardWorld();
    road(w, 'path', 99, 50, 107, 50);
    w.map.height[50 * S + 99] = 3;
    refreshStairs(w, null, [97, 48, 110, 52]);
    decor(w, 'bench', 103, 51);
    decor(w, 'lantern', 104, 49);
    expect(detect(w, 'riverside-steps')).toHaveLength(0);
  });

  it('a long path along the bank is judged where each step meets the water, not end to end', () => {
    const w = standardWorld();
    // A bank path along x 102, stairs at its north end, the seat and the lantern ten tiles south.
    road(w, 'path', 102, 40, 102, 60);
    road(w, 'path', 103, 40, 105, 40);
    for (let x = 104; x <= 106; x++) w.map.height[40 * S + x] = 3;
    refreshStairs(w, null, [100, 38, 108, 62]);
    decor(w, 'bench', 103, 55);
    decor(w, 'lantern', 103, 56);
    expect(detect(w, 'riverside-steps')).toHaveLength(0);
  });
});

describe('Bandstand on the Green', () => {
  function scene(opts: { seats?: number; trees?: number } = {}) {
    return bandstandScene(standardWorld(), opts);
  }

  it('the bandstand on open lawn with six seats round it and two grown trees', () => {
    const { w, stand } = scene();
    const sites = detect(w, 'bandstand-on-green');
    expect(sites).toHaveLength(1);
    expect(sites[0]!.anchor).toBe(140 * S + 180);
    expect(sites[0]!.members).toContain(stand.id);
  });

  it('not with five seats, one tree, a young tree, a path beside it or a cottage close by', () => {
    expect(detect(scene({ seats: 5 }).w, 'bandstand-on-green')).toHaveLength(0);
    expect(detect(scene({ trees: 1 }).w, 'bandstand-on-green')).toHaveLength(0);
    const young = scene({ trees: 1 });
    tree(young.w, 186, 141, 1);
    expect(detect(young.w, 'bandstand-on-green')).toHaveLength(0);
    const paved = scene();
    road(paved.w, 'path', 181, 144, 181, 144);
    expect(detect(paved.w, 'bandstand-on-green')).toHaveLength(0);
    const built = scene();
    build(built.w, 'cottage', 183, 137);
    expect(detect(built.w, 'bandstand-on-green')).toHaveLength(0);
  });
});

describe('Old Tree Sanctuary', () => {
  function scene(opts: { flowers?: number; trees?: number } = {}) {
    return sanctuaryScene(standardWorld(), opts);
  }

  it('three grown trees with nothing built near, two seats and three wildflowers under them', () => {
    const sites = detect(scene(), 'old-tree-sanctuary');
    expect(sites).toHaveLength(1);
    expect(sites[0]!.anchor).toBe(160 * S + 60);
    expect(sites[0]!.tiles).toHaveLength(3);
    expect(sites[0]!.members).toHaveLength(5);
  });

  it('not with two trees, two wildflowers, or a building within four tiles', () => {
    expect(detect(scene({ trees: 2 }), 'old-tree-sanctuary')).toHaveLength(0);
    expect(detect(scene({ flowers: 2 }), 'old-tree-sanctuary')).toHaveLength(0);
    const built = scene();
    build(built, 'cottage', 65, 159);
    expect(detect(built, 'old-tree-sanctuary')).toHaveLength(0);
  });

  it('a flower bed is no wildflower', () => {
    const w = scene({ flowers: 2 });
    decor(w, 'flower-bed', 61, 164);
    expect(detect(w, 'old-tree-sanctuary')).toHaveLength(0);
  });

  it('is found beside a bigger grove that stands too near a house (review)', () => {
    const w = sanctuaryScene(standardWorld());
    tree(w, 57, 160);
    tree(w, 58, 161);
    tree(w, 57, 162);
    build(w, 'cottage', 52, 160);
    const sites = detect(w, 'old-tree-sanctuary');
    expect(sites).toHaveLength(1);
    expect(sites[0]!.tiles).not.toContain(160 * S + 57);
  });
});
