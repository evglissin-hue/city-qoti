// Where the two of you are drawn, and where a thing to notice is looked at: by a house's door, by the street
// side of a place, at the edge of the road.
import { content } from '@qoti/content';
import { buildView, MAP_SIZE, TILE_FP, type Walk } from '@qoti/sim';
import { beforeEach, describe, expect, it } from 'vitest';
import { villageFixture } from '../../../../packages/sim/test/fixtures/village';
import { doorOf } from '../../../../packages/sim/src/systems/residents/places';
import { seatsTwo } from '../../../../packages/sim/src/systems/walk/way';
import { Mirror } from '../state/mirror';
import { SEAT_PIECES } from './sitting';
import { StrollScene } from './strollScene';

const S = MAP_SIZE;
let v: ReturnType<typeof villageFixture>;
let m: Mirror;
let scene: StrollScene;
const way = Array.from({ length: 20 }, (_, i) => 50 * S + 50 + i);

function out(more: Partial<Walk> = {}): Walk {
  return {
    day: 0,
    stage: 'out',
    points: [],
    way,
    since: 100,
    sat: -1,
    walkers: [
      { seat: 0, from: 0 },
      { seat: 1, from: 0 },
    ],
    went: [0, 1],
    sights: [],
    ...more,
  };
}

/** A page opened on the walk at a tick. */
function show(w: Walk, tick: number): void {
  m.walk.value = { ...m.walk.value!, now: w };
  m.tick.value = tick;
  scene = new StrollScene(m);
  scene.advance(0);
}

beforeEach(() => {
  v = villageFixture();
  m = new Mirror();
  m.load(buildView(v.state));
  scene = new StrollScene(m);
});

describe('the two of you', () => {
  it('walk side by side where the way and the tick say, the same on both screens', () => {
    const w = out();
    show(w, 100 + 8 * 6);
    const other = new StrollScene(m);
    other.advance(0);
    expect(scene.folk.map((f) => [f.x, f.z])).toEqual(other.folk.map((f) => [f.x, f.z]));
    const [a, b] = scene.folk;
    expect(Math.hypot(a!.x - b!.x, a!.z - b!.z)).toBeCloseTo(0.38, 1);
    expect(scene.step).toBeCloseTo(8, 5);
    expect(a!.walking).toBe(true);
  });

  it('come up from behind when they join half way', () => {
    const w = out({
      walkers: [
        { seat: 0, from: 0 },
        { seat: 1, from: 8 },
      ],
    });
    show(w, 100 + 8 * 6 + 1);
    const [a, b] = scene.folk;
    expect(b!.x).toBeLessThan(a!.x - 1);
    expect(b!.shown).toBeLessThan(1);
    show(w, 100 + 11 * 6);
    expect(Math.abs(scene.folk[1]!.x - scene.folk[0]!.x)).toBeLessThan(0.1);
  });

  it('sit down side by side on a bench, whoever walks on the left on the left of it', () => {
    const bench = {
      id: 9001,
      def: 'bench',
      fx: 70 * TILE_FP,
      fz: 49.4 * TILE_FP,
      rot: 0,
      builtBy: 0 as const,
    };
    v.state.decor.push(bench);
    m.load(buildView(v.state));
    show(out({ stage: 'sat', sat: 214, seat: bench.id, end: 'seats:9001' }), 260);
    const [a, b] = scene.folk;
    for (const f of [a!, b!]) {
      expect(f.sit).toBe(1);
      expect(Math.hypot(f.x - 70, f.z - 49.4)).toBeLessThan(0.2);
    }
    expect(scene.bench!.x).toBeCloseTo((a!.x + b!.x) / 2, 5);
    expect(scene.kept).toHaveLength(2);
  });
});

it('every seat for two that a way may end on has places to sit written down, but for the gazebo', () => {
  const seats = content.decor.filter((d) => seatsTwo(d)).map((d) => d.id);
  expect(seats.length).toBeGreaterThan(8);
  expect(seats.filter((d) => (SEAT_PIECES.get(d)?.places.length ?? 0) < 2)).toEqual(['gazebo']);
});

describe('a thing to notice', () => {
  it('is looked at by the door when it is about a house', () => {
    const home = v.state.households[0]!.homeId;
    const door = doorOf(v.state, home);
    const p = scene.sightPoint({ tile: door, subject: `building:${home}` });
    const x = (door % S) + 0.5;
    const z = Math.floor(door / S) + 0.5;
    const off = Math.hypot(p.x - x, p.z - z);
    expect(off).toBeGreaterThan(0.25);
    expect(off).toBeLessThan(0.5);
    // Toward the house.
    expect(m.occupant(Math.floor(p.x + (p.x - x)), Math.floor(p.z + (p.z - z)))).toBe(home);
  });

  it('stands at the edge of the road when it is on one, and on the street side of a place', () => {
    const on = scene.sightPoint({ tile: way[6]!, subject: 'street:1' });
    expect(Math.abs(on.z - 50.5)).toBeGreaterThan(0.3);
    const place = 53 * S + 60;
    const by = scene.sightPoint({ tile: place, subject: 'site:tree-place:1' });
    expect(by.z).toBeLessThan(53.5);
  });
});
