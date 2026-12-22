// The Town's seven pages laid out on the flat test world, each at its own spot so they can share
// one town: what the detectors' fixtures and the scripted Town both build.
import type { Building, EntityId, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { refreshStairs } from '../../src/systems/traffic/streets';
import { villageFixture } from '../fixtures/village';
import { build, decor, plot, road, S, tree } from './helpers';

export function arcade(b: Building): Building {
  b.rt!.modules = [['front', 'arcade']];
  return b;
}

export function keep(state: WorldState, id: EntityId): void {
  findById(state.decor, id)!.festival = { kept: true };
}

/** Three cottages facing south onto row 82, the third a tile apart, two lanterns by the fronts. */
export function arcadeScene(w: WorldState, opts: { gap?: number; lights?: number; facing?: 0 | 2 } = {}) {
  road(w, 'lane', 148, 82, 160, 82);
  const a = arcade(build(w, 'cottage', 150, 80));
  const b = arcade(build(w, 'cottage', 152, 80));
  const c = arcade(build(w, 'cottage', 154 + (opts.gap ?? 1), 80, opts.facing ?? 0));
  if ((opts.lights ?? 2) >= 1) decor(w, 'lantern', 151, 82);
  if ((opts.lights ?? 2) >= 2) decor(w, 'lamp-post', 155, 83);
  return { w, homes: [a, b, c] };
}

/** A path of ten tiles on row 60, four cottages with their doors on it, two benches beside it. */
export function quietScene(w: WorldState, opts: { homes?: number; seats?: number; length?: number } = {}) {
  road(w, 'path', 130, 60, 129 + (opts.length ?? 10), 60);
  for (let k = 0; k < (opts.homes ?? 4); k++) build(w, 'cottage', 130 + 2 * k, 58);
  if ((opts.seats ?? 2) >= 1) decor(w, 'bench', 138, 61);
  if ((opts.seats ?? 2) >= 2) decor(w, 'log-seat', 136, 61);
  return w;
}

/** A lawn at 160..165 x 100..105 with two kept festival pieces and four seats at its edge. */
export function festivalScene(w: WorldState, opts: { kept?: number; seats?: number } = {}) {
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

/** Four beds round a path on row 122, a tool rack, a rain barrel and a bench close by. */
export function allotmentsScene(
  w: WorldState,
  opts: { beds?: number; barrel?: boolean; path?: boolean } = {},
) {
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

/** A path from the river bank at x 102 east along row 50, climbing a level at x 104. */
export function riversideScene(
  w: WorldState,
  opts: { raised?: boolean; seat?: boolean; lantern?: boolean } = {},
) {
  road(w, 'path', 102, 50, 107, 50);
  if (opts.raised !== false) for (let x = 104; x <= 110; x++) w.map.height[50 * S + x] = 3;
  refreshStairs(w, null, [100, 48, 110, 52]);
  if (opts.seat !== false) decor(w, 'bench', 103, 51);
  if (opts.lantern !== false) decor(w, 'lantern', 102, 49);
  return w;
}

/** The bandstand at 180..182 x 140..142, six benches below it and two grown oaks either side. */
export function bandstandScene(w: WorldState, opts: { seats?: number; trees?: number } = {}) {
  const stand = build(w, 'bandstand', 180, 140);
  for (let k = 0; k < (opts.seats ?? 6); k++) decor(w, 'bench', 178 + k, 145);
  if ((opts.trees ?? 2) >= 1) tree(w, 176, 141);
  if ((opts.trees ?? 2) >= 2) tree(w, 186, 141);
  return { w, stand };
}

/** Three grown trees close together, three drifts of wildflowers and two seats beneath them. */
export function sanctuaryScene(w: WorldState, opts: { flowers?: number; trees?: number } = {}) {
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

/**
 * The village fixture made a Town, with all seven pages laid out beside it: what the year's
 * determinism checks run (a long test in Node, and in a browser worker).
 */
export function townFixture(): WorldState {
  const { state } = villageFixture();
  state.charter.rank = 'town';
  arcadeScene(state);
  quietScene(state);
  festivalScene(state);
  allotmentsScene(state);
  riversideScene(state);
  bandstandScene(state);
  sanctuaryScene(state);
  return state;
}
