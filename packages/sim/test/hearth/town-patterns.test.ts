// The Town's seven Pattern Book pages: each detector with a positive fixture and the negatives its
// rule names (docs/build/cycle-i4f-patterns-feats.md, The seven rules).
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { Building, EntityId, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { detectors } from '../../src/systems/hearth/patterns/detectors';
import { refreshStairs } from '../../src/systems/traffic/streets';
import { build, decor, plot, road, S, standardWorld, tree } from './helpers';

function detect(state: WorldState, pattern: string) {
  const def = content.patternById.get(pattern)!;
  return detectors.get(def.detector)!(state, def);
}

function arcade(b: Building): Building {
  b.rt!.modules = [['front', 'arcade']];
  return b;
}

function keep(state: WorldState, id: EntityId): void {
  findById(state.decor, id)!.festival = { kept: true };
}

describe('every Town page has a registered detector', () => {
  it('none of the seven is skipped by the engine', () => {
    for (const p of content.patterns.filter((x) => x.rank === 'town' && x.id !== 'old-town'))
      expect(detectors.has(p.detector), p.id).toBe(true);
  });
});

describe('Arcade Street', () => {
  /** Three cottages facing south onto row 82, the third a tile apart, two lanterns by the fronts. */
  function scene(opts: { gap?: number; lights?: number; facing?: 0 | 2 } = {}) {
    const w = standardWorld();
    road(w, 'lane', 148, 82, 160, 82);
    const a = arcade(build(w, 'cottage', 150, 80));
    const b = arcade(build(w, 'cottage', 152, 80));
    const c = arcade(build(w, 'cottage', 154 + (opts.gap ?? 1), 80, opts.facing ?? 0));
    if ((opts.lights ?? 2) >= 1) decor(w, 'lantern', 151, 82);
    if ((opts.lights ?? 2) >= 2) decor(w, 'lamp-post', 155, 83);
    return { w, homes: [a, b, c] };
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
  /** A path of ten tiles on row 60, four cottages with their doors on it, two benches beside it. */
  function scene(opts: { homes?: number; seats?: number; length?: number } = {}) {
    const w = standardWorld();
    road(w, 'path', 130, 60, 129 + (opts.length ?? 10), 60);
    for (let k = 0; k < (opts.homes ?? 4); k++) build(w, 'cottage', 130 + 2 * k, 58);
    if ((opts.seats ?? 2) >= 1) decor(w, 'bench', 138, 61);
    if ((opts.seats ?? 2) >= 2) decor(w, 'log-seat', 136, 61);
    return w;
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
});

describe('Festival Ground', () => {
  /** A lawn at 160..165 x 100..105 with two kept festival pieces and four seats at its edge. */
  function scene(opts: { kept?: number; seats?: number } = {}) {
    const w = standardWorld();
    const pieces = [decor(w, 'bunting', 161, 101), decor(w, 'flower-arch', 163, 103)];
    for (let k = 0; k < (opts.kept ?? 2); k++) keep(w, pieces[k]!);
    const at: [number, number][] = [
      [160, 106],
      [162, 106],
      [164, 106],
      [166, 103],
    ];
    for (let k = 0; k < (opts.seats ?? 4); k++) decor(w, 'bench', at[k]![0], at[k]![1]);
    return w;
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
});

describe('Allotments', () => {
  /** Four beds round a path on row 122, a tool rack, a rain barrel and a bench close by. */
  function scene(opts: { beds?: number; barrel?: boolean; path?: boolean } = {}) {
    const w = standardWorld();
    const at: [number, number][] = [
      [170, 120],
      [173, 120],
      [170, 123],
      [173, 123],
    ];
    for (let k = 0; k < (opts.beds ?? 4); k++) plot(w, at[k]![0], at[k]![1]);
    if (opts.path !== false) road(w, 'path', 169, 122, 175, 122);
    decor(w, 'tool-rack', 176, 121);
    if (opts.barrel !== false) decor(w, 'rain-barrel', 176, 124);
    decor(w, 'bench', 168, 121);
    return w;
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
  /** A path from the river bank at x 102 east along row 50, climbing a level at x 104. */
  function scene(opts: { raised?: boolean; seat?: boolean; lantern?: boolean } = {}) {
    const w = standardWorld();
    road(w, 'path', 102, 50, 107, 50);
    if (opts.raised !== false) for (let x = 104; x <= 110; x++) w.map.height[50 * S + x] = 3;
    refreshStairs(w, null, [100, 48, 110, 52]);
    if (opts.seat !== false) decor(w, 'bench', 103, 51);
    if (opts.lantern !== false) decor(w, 'lantern', 102, 49);
    return w;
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
});

describe('Bandstand on the Green', () => {
  /** The bandstand at 180..182 x 140..142, six benches below it and two grown oaks either side. */
  function scene(opts: { seats?: number; trees?: number } = {}) {
    const w = standardWorld();
    const stand = build(w, 'bandstand', 180, 140);
    for (let k = 0; k < (opts.seats ?? 6); k++) decor(w, 'bench', 178 + k, 145);
    if ((opts.trees ?? 2) >= 1) tree(w, 176, 141);
    if ((opts.trees ?? 2) >= 2) tree(w, 186, 141);
    return { w, stand };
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
  /** Three grown trees close together, three drifts of wildflowers and two seats beneath them. */
  function scene(opts: { flowers?: number; trees?: number } = {}) {
    const w = standardWorld();
    tree(w, 60, 160);
    tree(w, 62, 160);
    if ((opts.trees ?? 3) >= 3) tree(w, 61, 162);
    const at: [number, number][] = [
      [59, 161],
      [63, 161],
      [61, 164],
    ];
    for (let k = 0; k < (opts.flowers ?? 3); k++) decor(w, 'wildflowers', at[k]![0], at[k]![1]);
    decor(w, 'bench', 60, 163);
    decor(w, 'log-seat', 63, 163);
    return w;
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
});
