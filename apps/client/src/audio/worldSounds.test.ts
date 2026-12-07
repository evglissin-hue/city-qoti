// P7A: sounds for the world, and the street (docs/build/cycle-p7a-world-sounds.md). The layers'
// sound spots follow what each layer draws (a dog's bark from its own door, once in its cooldown;
// the rooster only at first light; children only where a game is drawn), hearing narrows along the
// street curve, footsteps come in at the street, and the voice budget holds when everything is busy.
import { AGENT_STRIDE, AgentAnim, Road, Terrain } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { STREET_AT as CAM_AT, STREET_FROM as CAM_FROM } from '../input/camera';
import type { DoorPlan, GamePlan, HomeDoor } from '../render/doingPoses';
import { doingSoundSpots, GAME_SOUNDS } from '../render/doingPoses';
import { animalSoundSpots, MAX_YARDS, type Herd } from '../render/layers/animals';
import { cartSoundSpots, MAX_CARTS_HEARD, type CartTrack } from '../render/layers/carts';
import { critterSoundSpots } from '../render/layers/critters';
import { dogSoundSpots, type DogSound } from '../render/layers/pets';
import { wildSoundSpots } from '../render/layers/wildlife';
import type { SoundSpot, SpotQuery } from '../render/soundSpots';
import { MAX_VOICES, mixAmbience, emptyPresence, type AmbienceScene } from './ambience';
import { footstepSpots, MAX_WALKERS, surfaceAt, type StepGround } from './footsteps';
import { bedRadius, hearingRadius } from './scene';
import { MAX_ONE_OFFS, SpotMixer } from './spots';
import { spotRange, streetHearing, streetShare, STREET_AT, STREET_FROM, wetDamp } from './street';

const q = (distance = 24, x = 0, z = 0): SpotQuery => ({
  x,
  z,
  yaw: 0,
  distance,
  radius: hearingRadius(distance),
  now: 0,
});

/** A mixer whose every sound is decoded and lasts `seconds`. */
function mixer(seconds = 2): SpotMixer {
  let r = 0;
  return new SpotMixer({
    want: () => {},
    ready: () => ({ seconds }),
    rand: () => (r = (r * 9301 + 49297) % 233280) / 233280,
  });
}

const look = (distance = 24, x = 0, z = 0) => ({ x, z, yaw: 0, distance });

describe('the street curve', () => {
  it('follows the camera’s', () => {
    expect(STREET_FROM).toBe(CAM_FROM);
    expect(STREET_AT).toBe(CAM_AT);
  });

  it('narrows hearing from 12 tiles at 20 to 5 at the street, and leaves the far view alone', () => {
    expect(streetShare(40)).toBe(0);
    expect(streetShare(20)).toBe(0);
    expect(streetShare(4.5)).toBe(1);
    expect(hearingRadius(20)).toBe(12);
    expect(hearingRadius(4.5)).toBe(5);
    expect(hearingRadius(12)).toBeLessThan(12);
    expect(hearingRadius(12)).toBeGreaterThan(5);
    expect(hearingRadius(60)).toBe(30);
    // The beds keep their sampling: they settle back instead of vanishing.
    expect(bedRadius(4.5)).toBe(12);
    let last = Infinity;
    for (let d = 20; d >= 4.5; d -= 0.5) {
      const h = streetHearing(d);
      expect(h).toBeLessThanOrEqual(last);
      last = h;
    }
  });

  it('closes a spot’s range in at the street, never widening it', () => {
    expect(spotRange(18, 40)).toBe(18);
    expect(spotRange(18, 4.5)).toBe(7);
    expect(spotRange(6, 4.5)).toBe(6);
    for (let d = 4.5; d <= 30; d += 1.5) expect(spotRange(18, d)).toBeLessThanOrEqual(18);
  });

  it('settles the valley-wide beds a few dB at the street', () => {
    const p = (amount: number) => ({ amount, dx: 2, dz: 1 });
    const scene: AmbienceScene = {
      water: p(0.2),
      forest: p(0.4),
      grass: p(0.2),
      height: 0.3,
      hammer: emptyPresence(),
      anvil: emptyPresence(),
      saw: emptyPresence(),
      market: p(3),
      homes: emptyPresence(),
      radius: 12,
    };
    const at = (zoom: number) =>
      new Map(
        mixAmbience(scene, {
          hour: 11,
          season: 0,
          weather: 'clear',
          frozen: false,
          festival: false,
          zoom,
          yaw: 0,
        }).map((e) => [e.id, e.gain]),
      );
    const out = at(24);
    const street = at(4.5);
    for (const id of ['wind', 'river', 'birds', 'murmur'] as const) {
      const ratio = street.get(id)! / out.get(id)!;
      // About 4 dB (the zoom's own small lift aside).
      expect(ratio).toBeGreaterThan(0.55);
      expect(ratio).toBeLessThan(0.75);
    }
  });

  it('lets the rain drown the small sounds', () => {
    expect(wetDamp('clear')).toBe(1);
    expect(wetDamp('rain')).toBeLessThan(1);
    expect(wetDamp('storm')).toBeLessThan(wetDamp('rain'));
  });
});

describe('dogs', () => {
  const dog = (o: Partial<DogSound> = {}): DogSound => ({
    household: 7,
    x: 3,
    z: 4,
    out: false,
    sinceOut: Infinity,
    mode: 'sit',
    ...o,
  });
  const nobody = () => false;

  it('bark from where the dog is, at its door, only when someone passes and never asleep or indoors', () => {
    expect(dogSoundSpots([dog()], 12, 1, q(), nobody)).toEqual([]);
    const [s] = dogSoundSpots([dog()], 12, 1, q(), () => true);
    expect(s).toMatchObject({ key: 'pets:gate:7', sound: 'dog-bark', x: 3, z: 4, play: 'every' });
    expect(dogSoundSpots([dog({ mode: 'sleep' })], 23, 1, q(), () => true)).toEqual([]);
    expect(dogSoundSpots([dog({ mode: 'indoor' })], 12, 1, q(), () => true)).toEqual([]);
  });

  it('greet the family once, and not again inside the cooldown', () => {
    const mx = mixer(1.5);
    let barks = 0;
    // Out to meet them at 0 s; home at 20 s; out again at 40 s (inside the 90 s cooldown); at 300 s.
    for (let t = 0; t < 320; t += 0.5) {
      const out = t < 20 || (t >= 40 && t < 60) || t >= 300;
      const since = t >= 300 ? t - 300 : t >= 40 ? t - 40 : t;
      const spots = dogSoundSpots([dog({ out, sinceOut: out ? since : Infinity })], 12, 1, q(), nobody);
      const plan = mx.step(spots, look(), t, { band: false, loopCap: 8 });
      barks += plan.fire.filter((f) => f.key === 'pets:greet:7').length;
    }
    expect(barks).toBe(2);
  });

  it('are rarer at night', () => {
    const day = dogSoundSpots([dog()], 12, 1, q(), () => true)[0]!;
    const night = dogSoundSpots([dog({ mode: 'flop' })], 23, 1, q(), () => true)[0]!;
    expect(night.every![0]).toBe(day.every![0] * 2);
  });
});

describe('farm animals', () => {
  const herds: Herd[] = [
    { kind: 'sheep', building: 1, pen: 0, x: 2, z: 2 },
    { kind: 'cow', building: 2, pen: 0, x: 6, z: 2 },
    ...[0, 1, 2, 3, 4].map((i) => ({ kind: 'hen' as const, building: 10 + i, pen: -1, x: i * 3, z: 5 })),
  ];

  it('crow only at first light, from the nearest farmstead', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const roosters = animalSoundSpots(herds, h, false, 1, q()).filter((s) => s.sound === 'rooster-crow');
      expect(roosters.length).toBe(h >= 5 && h < 7 ? 1 : 0);
      if (roosters.length) expect(roosters[0]!.key).toBe('animals:rooster:10');
    }
  });

  it('keep to the nearest yards’ hens, one spot per pen, and are quiet at night', () => {
    const spots = animalSoundSpots(herds, 11, false, 1, q());
    expect(spots.filter((s) => s.sound === 'hens-fuss')).toHaveLength(MAX_YARDS);
    expect(spots.filter((s) => s.sound === 'sheep-bleat')).toHaveLength(1);
    expect(spots.filter((s) => s.sound === 'cow-low')).toHaveLength(1);
    expect(animalSoundSpots(herds, 23, true, 1, q())).toEqual([]);
  });
});

describe('children and doings', () => {
  const home: HomeDoor = { household: 1, building: 50, x: 10, z: 10, fx: 0, fz: 1 };
  const game = (key: number, id: number, g: GamePlan['game']): GamePlan => ({
    id,
    game: g,
    cx: key,
    cz: 2,
    axis: 0,
    n: 3,
    index: id % 3,
    key,
    grow: 0,
  });
  const door = (id: number, doing: DoorPlan['doing'], other = 0): DoorPlan => ({
    id,
    home,
    doing,
    x: 10,
    z: 11,
    heading: 0,
    other,
  });

  it('play only where a game is drawn, one loop per group', () => {
    expect(doingSoundSpots([], [], [], 0, 1, q())).toEqual([]);
    const spots = doingSoundSpots(
      [],
      [game(4, 1, 'tag'), game(4, 2, 'tag'), game(9, 3, 'rope')],
      [],
      0,
      1,
      q(),
    );
    expect(spots.map((s) => s.sound)).toEqual([GAME_SOUNDS.tag, GAME_SOUNDS.rope]);
    expect(spots[0]).toMatchObject({ x: 4, z: 2, play: 'loop' });
    for (const g of Object.keys(GAME_SOUNDS))
      expect(GAME_SOUNDS[g as GamePlan['game']]).toMatch(/^children-/);
  });

  it('give each doorstep doing its sound, one murmur per chatting pair, and the pipe none', () => {
    const spots = doingSoundSpots(
      [
        door(1, 'sweep'),
        door(2, 'tend'),
        door(3, 'chat', 4),
        door(4, 'chat', 3),
        door(5, 'pipe'),
        door(6, 'laundry'),
      ],
      [],
      [],
      0,
      1,
      q(),
    );
    const sounds = spots.map((s) => s.sound);
    expect(sounds.slice(0, 3)).toEqual(['broom-sweep', 'watering-can', 'neighbors-chat']);
    expect(['rug-beat', 'washing-wring']).toContain(sounds[3]);
    expect(sounds).toHaveLength(4);
  });

  it('lift a latch only at the street, as someone steps out or in', () => {
    const outing = { plan: door(1, 'sweep'), since: 10, back: -1 };
    const latch = (now: number, d: number) =>
      doingSoundSpots([], [], [outing], now, 1, q(d)).filter((s) => s.sound === 'door-latch');
    expect(latch(10.5, 24)).toHaveLength(0);
    expect(latch(10.5, 4.5)).toHaveLength(1);
    expect(latch(20, 4.5)).toHaveLength(0);
  });
});

describe('wildlife and critters', () => {
  it('croak and snap only as they take flight; rabbits stay silent', () => {
    const w = (kind: 'heron' | 'deer' | 'rabbit', fled: number) => ({ kind, seed: 3, x: 1, z: 1, fled });
    expect(wildSoundSpots([w('heron', -1), w('deer', -1), w('rabbit', 0.5)], 1, q())).toEqual([]);
    const s = wildSoundSpots([w('heron', 0.5), w('deer', 1)], 1, q());
    expect(s.map((x) => x.sound)).toEqual(['heron-croak', 'deer-bolt']);
    expect(s.every((x) => x.play === 'once')).toBe(true);
    expect(wildSoundSpots([w('heron', 10)], 1, q())).toEqual([]);
  });

  it('give the fox and the starlings long gaps', () => {
    const s = wildSoundSpots(
      [
        { kind: 'fox', seed: 1, x: 0, z: 0, fled: -1 },
        { kind: 'starling', seed: 2, x: 0, z: 0, fled: -1 },
      ],
      1,
      q(),
    );
    expect(s[0]!.every![0]).toBeGreaterThanOrEqual(240);
    expect(s[1]!.every![0]).toBeGreaterThanOrEqual(40);
  });

  it('quack from a raft of ducks, a swan more rarely', () => {
    const s = critterSoundSpots(
      [
        { kind: 'duck', key: 'duck:1:1', x: 1, z: 1 },
        { kind: 'swan', key: 'swan:1:1', x: 2, z: 1 },
      ],
      q(),
      1,
    );
    expect(s.map((x) => x.sound)).toEqual(['ducks-quack', 'swan-wings']);
    expect(s[1]!.every![0]).toBeGreaterThan(s[0]!.every![1]);
  });
});

describe('the street', () => {
  const ground = (o: Partial<Record<keyof StepGround, number>> = {}): StepGround => ({
    terrain: () => o.terrain ?? Terrain.grass,
    water: () => o.water ?? 0,
    road: () => o.road ?? 0,
    occupant: () => o.occupant ?? 0,
  });

  it('knows the surface underfoot', () => {
    expect(surfaceAt(ground({ road: Road.street }), 0, 0, false)).toBe('stone');
    expect(surfaceAt(ground({ road: Road.path }), 0, 0, false)).toBe('earth');
    expect(surfaceAt(ground(), 0, 0, false)).toBe('grass');
    expect(surfaceAt(ground({ road: Road.lane }), 0, 0, true)).toBe('snow');
    expect(surfaceAt(ground({ road: Road.path, water: 1 }), 0, 0, true)).toBe('wood');
  });

  const walkers = (n: number, anim: number = AgentAnim.walk): Float32Array => {
    const f = new Float32Array(n * AGENT_STRIDE);
    for (let i = 0; i < n; i++) {
      f[i * AGENT_STRIDE] = i + 1;
      f[i * AGENT_STRIDE + 1] = 0.5 + i * 0.5;
      f[i * AGENT_STRIDE + 2] = 0.5;
      f[i * AGENT_STRIDE + 5] = anim;
    }
    return f;
  };

  it('hears the nearest few walkers stepping, only at the street', () => {
    expect(footstepSpots(walkers(6), ground(), false, 1, q(24))).toEqual([]);
    const near = footstepSpots(walkers(6), ground({ road: Road.street }), false, 1, q(4.5));
    expect(near).toHaveLength(MAX_WALKERS);
    expect(near.map((s) => s.sound)).toEqual(['steps-stone', 'steps-stone', 'steps-stone']);
    expect(near.map((s) => s.key)).toEqual(['steps:1:stone', 'steps:2:stone', 'steps:3:stone']);
    expect(footstepSpots(walkers(3, AgentAnim.sit), ground(), false, 1, q(4.5))).toEqual([]);
  });

  it('hears the nearest rolling carts', () => {
    const tracks = new Map<number, CartTrack>();
    for (let i = 0; i < 5; i++)
      tracks.set(i, {
        x: i,
        z: 0,
        heading: 0,
        wheel: 0,
        gait: 0,
        speed: i === 4 ? 0 : 1,
        seen: 9,
        variant: 0,
      });
    const s = cartSoundSpots(tracks, 9, 1, q());
    expect(s).toHaveLength(MAX_CARTS_HEARD);
    expect(s.map((x) => x.key)).toEqual(['carts:0', 'carts:1', 'carts:2']);
  });
});

describe('the voice budget', () => {
  it('holds with a busy farmstead and a green full of children', () => {
    const spots: SoundSpot[] = [
      ...animalSoundSpots(
        [
          ...[0, 1, 2].map((i) => ({ kind: 'sheep' as const, building: i, pen: 0, x: i, z: 1 })),
          ...[0, 1, 2].map((i) => ({ kind: 'cow' as const, building: 5 + i, pen: 0, x: i, z: 3 })),
          ...[0, 1, 2, 3].map((i) => ({ kind: 'hen' as const, building: 9 + i, pen: -1, x: i, z: 2 })),
        ],
        6,
        false,
        1,
        q(12),
      ),
      ...doingSoundSpots(
        [],
        [0, 1, 2, 3, 4, 5].map((k) => ({
          id: k,
          game: (['tag', 'ball', 'rope', 'skip', 'hopscotch', 'tag'] as const)[k]!,
          cx: k,
          cz: 0,
          axis: 0,
          n: 4,
          index: 0,
          key: k,
          grow: 0,
        })),
        [],
        0,
        1,
        q(12),
      ),
      ...dogSoundSpots(
        [0, 1, 2, 3].map((i) => ({
          household: i,
          x: i,
          z: 1,
          out: true,
          sinceOut: 1,
          mode: 'trot' as const,
        })),
        12,
        1,
        q(12),
        () => true,
      ),
      ...footstepSpots(
        (() => {
          const f = new Float32Array(10 * AGENT_STRIDE);
          for (let i = 0; i < 10; i++) {
            f[i * AGENT_STRIDE] = i + 1;
            f[i * AGENT_STRIDE + 1] = i * 0.3;
            f[i * AGENT_STRIDE + 5] = AgentAnim.walk;
          }
          return f;
        })(),
        { terrain: () => 0, water: () => 0, road: () => 0, occupant: () => 0 },
        false,
        1,
        q(6),
      ),
    ];
    const mx = mixer(2);
    // The engine's share for spots: the cap less the ambience it keeps (engine.ts AMBIENCE_RESERVE).
    const loopCap = MAX_VOICES - 4;
    let most = 0;
    for (let t = 0; t < 120; t += 0.5) {
      const plan = mx.step(spots, look(8), t, { band: false, loopCap });
      expect(plan.loops.length).toBeLessThanOrEqual(loopCap);
      most = Math.max(most, mx.sounding.length);
    }
    expect(most).toBeLessThanOrEqual(MAX_ONE_OFFS);
    expect(most).toBeGreaterThan(0);
  });
});
