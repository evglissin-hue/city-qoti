// The parts of the things people do beside the plans: field work by the season
// (render/fieldWork.ts), the round's sitters on their seats (render/sitting.ts), greetings in
// passing (render/greetings.ts), what a gathering's guests do (render/gatheringActs.ts) and the
// sound spots (render/leisurePoses.ts).
import { MOTION, PROP_KINDS, SIT_MOUTH } from '@qoti/art';
import {
  AGENT_STRIDE,
  AgentAnim,
  base64ToBytes,
  buildView,
  deserialize,
  MAP_SIZE,
  type GatheringView,
  type ResidentView,
} from '@qoti/sim';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { TRACKS } from '../audio/tracks.data';
import { readValleyFile } from '../app/valleyFile';
import { Mirror } from '../state/mirror';
import { fpToWorld } from './coords';
import { homeDoors } from './doingPoses';
import { FIELD_SOUNDS, FIELD_WORDS, fieldWork, planFieldWork, type FieldPlan } from './fieldWork';
import {
  actPose,
  actWords,
  guestAct,
  picnicInstrument,
  picnicPlayer,
  picnicTune,
  tunePlaying,
} from './gatheringActs';
import { acquainted, GREET_CAP, planGreetings, type GreetPlan } from './greetings';
import {
  canStand,
  frameRows,
  LEISURE_KINDS,
  seatLift,
  TRADE_ORDER,
  type FrameRow,
  type LeisurePlan,
} from './leisure';
import { SIT_LIFT } from './momentPoses';
import { LEISURE_SOUNDS, leisureSoundSpots, TRADE_SOUNDS } from './leisurePoses';
import { planSitting, SEAT_PIECES, type SitPlan } from './sitting';

let view: ReturnType<typeof buildView>;
beforeAll(() => {
  const bytes = readFileSync(new URL('../app/fixtures/grown.qoti', import.meta.url));
  const file = readValleyFile(new Uint8Array(bytes));
  view = buildView(deserialize(base64ToBytes(file.snapshot.data)));
});

function mirror(season = 1): Mirror {
  const m = new Mirror();
  m.load(view);
  m.clock.value = { ...m.clock.value, season: season as 0 | 1 | 2 | 3 };
  return m;
}

function frame(rows: [id: number, x: number, z: number, heading: number, anim: number][]): Float32Array {
  const f = new Float32Array(rows.length * AGENT_STRIDE);
  rows.forEach(([id, x, z, h, anim], i) => f.set([id, x, z, 0, h, anim, 0, 0], i * AGENT_STRIDE));
  return f;
}

describe('field work by the season', () => {
  it('sows in spring, hoes in summer, scythes and binds at harvest, rests in winter', () => {
    expect(fieldWork('farmstead', 0, 0.5)).toBe('sow');
    expect(fieldWork('farmstead', 1, 0.5)).toBe('hoe');
    expect(fieldWork('farmstead', 2, 0.1)).toBe('scythe');
    expect(fieldWork('farmstead', 2, 0.9)).toBe('bind');
    expect(fieldWork('farmstead', 3, 0.5)).toBeNull();
    // Not a trade that digs: the smith's yard, the bakery.
    expect(fieldWork('builders-yard', 1, 0.5)).toBeNull();
    expect(fieldWork(undefined, 1, 0.5)).toBeNull();
    for (const w of ['sow', 'hoe', 'scythe', 'bind'] as const) {
      if (w !== 'bind') expect(FIELD_SOUNDS[w]).toMatch(/^[a-z-]+$/);
      for (const line of FIELD_WORDS[w]) expect(line).not.toMatch(/—|–/);
    }
  });

  it('takes the farm hands working on their own farm field, and nobody else', () => {
    const m = mirror(2);
    const owner = m.layers.fieldOwner!;
    let tile = -1;
    for (let i = 0; i < owner.length && tile < 0; i++) if (owner[i]) tile = i;
    expect(tile).toBeGreaterThanOrEqual(0);
    const farm = owner[tile]!;
    const hands = [...m.residents.values()].filter((r) => r.jobId === farm).sort((a, b) => a.id - b.id);
    const other = [...m.residents.values()].find((r) => r.jobId && r.jobId !== farm)!;
    expect(hands.length).toBeGreaterThan(0);
    const x = (tile % MAP_SIZE) + 0.5;
    const z = Math.floor(tile / MAP_SIZE) + 0.5;
    const rows = frameRows(
      frame([
        [hands[0]!.id, x, z, 1, AgentAnim.work],
        [other.id, x, z, 1, AgentAnim.work],
        ...(hands[1]
          ? [[hands[1].id, x, z, 1, AgentAnim.walk] as [number, number, number, number, number]]
          : []),
      ]),
    );
    const out = new Map<number, FieldPlan>();
    planFieldWork(m, rows, 1000, out);
    expect([...out.keys()]).toEqual([hands[0]!.id]);
    expect(['scythe', 'bind']).toContain(out.get(hands[0]!.id)!.work);
    m.clock.value = { ...m.clock.value, season: 3 };
    planFieldWork(m, rows, 1000, out);
    expect(out.size).toBe(0);
  });
});

describe('sitting for real', () => {
  it('seats the round sitters on the exact places of the bench the view put them on', () => {
    const m = mirror();
    const bench = [...m.decor.values()].filter((d) => d.def === 'bench').sort((a, b) => a.id - b.id)[0]!;
    expect(bench).toBeDefined();
    const ids = [...m.residents.keys()].sort((a, b) => a - b).slice(0, 2);
    const bx = fpToWorld(bench.fx);
    const bz = fpToWorld(bench.fz);
    const rows = frameRows(
      frame([
        [ids[1]!, bx, bz, 0, AgentAnim.sit],
        [ids[0]!, bx, bz, 0, AgentAnim.sit],
      ]),
    );
    const out = new Map<number, SitPlan>();
    planSitting(m, rows, out);
    const a = out.get(ids[0]!)!;
    const b = out.get(ids[1]!)!;
    expect(a.on).toBe(bench.id);
    expect(b.on).toBe(bench.id);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(0.17, 2);
    // The origin rides the seat's top less the rig's seat drop, like the round's own bench sitters.
    expect(a.lift).toBeCloseTo(seatLift(SEAT_PIECES.get('bench')!.top), 6);
    expect(a.lift).toBeCloseTo(SIT_LIFT, 6);
    expect(a.heading).toBeCloseTo(b.heading, 6);
  });

  it("has nobody in anybody's lap when more come to a bench than it seats: they sit on the grass at its ends", () => {
    const m = mirror();
    const bench = [...m.decor.values()].filter((d) => d.def === 'bench').sort((a, b) => a.id - b.id)[0]!;
    const ids = [...m.residents.keys()].sort((a, b) => a - b).slice(0, 5);
    const at = [fpToWorld(bench.fx), fpToWorld(bench.fz)] as const;
    const rows = frameRows(frame(ids.map((id) => [id, at[0], at[1], 0, AgentAnim.sit])));
    const out = new Map<number, SitPlan>();
    planSitting(m, rows, out);
    const all = [...out.values()];
    expect(all.length).toBe(5);
    expect(all.filter((s) => s.on === bench.id).length).toBe(2);
    for (const s of all.filter((o) => o.on === 'ground')) expect(s.lift).toBeLessThan(SIT_LIFT);
    for (const a of all)
      for (const b of all) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.16);
  });

  it('puts a porch sitter on the doorstep, and anyone else seated on the ground', () => {
    const m = mirror();
    const home = [...m.buildings.values()].find((b) => b.def === 'cottage' && b.stage === 'built')!;
    const [id1, id2] = [...m.residents.keys()].sort((a, b) => a - b);
    // Open ground far from any piece or door.
    let spot: [number, number] | null = null;
    for (let z = 10; z < MAP_SIZE - 10 && !spot; z += 3)
      for (let x = 10; x < MAP_SIZE - 10 && !spot; x += 3)
        if (
          canStand(m, x + 0.5, z + 0.5) &&
          m.decorNear((x + 0.5) * 256, (z + 0.5) * 256, 3 * 256).length === 0
        )
          spot = [x + 0.5, z + 0.5];
    const doors = homeDoors(m);
    void home;
    const d = doors[0]!;
    const rows = frameRows(
      frame([
        [id1!, d.x + d.fx * 0.5, d.z + d.fz * 0.5, 0, AgentAnim.sit],
        [id2!, spot![0], spot![1], 1, AgentAnim.sit],
      ]),
    );
    const out = new Map<number, SitPlan>();
    planSitting(m, rows, out);
    expect(out.get(id1!)!.on).toBe('step');
    expect(out.get(id2!)!.on).toBe('ground');
  });

  it('knows a seat for every round seat piece it lists, inside the piece', () => {
    for (const [def, kit] of SEAT_PIECES) {
      expect(kit.places.length, def).toBeGreaterThan(0);
      for (const [x, z, fx, fz] of kit.places) {
        expect(Math.hypot(x, z), def).toBeLessThan(0.5);
        expect(Math.hypot(fx, fz), def).toBeCloseTo(1, 6);
      }
    }
  });
});

describe('greetings in passing', () => {
  const r = (id: number, householdId: number, partner?: number): ResidentView =>
    ({ id, householdId, partner }) as unknown as ResidentView;

  it('greets acquaintances, never family, at most a few pairs, the same on both seats', () => {
    expect(acquainted(r(1, 5), r(2, 5))).toBe(false);
    expect(acquainted(r(1, 5, 2), r(2, 6, 1))).toBe(false);
    const residents = new Map<number, ResidentView>();
    const rows = new Map<number, FrameRow>();
    for (let i = 1; i <= 60; i++) {
      residents.set(i, r(i, i));
      rows.set(i, {
        id: i,
        x: 20 + (i % 6) * 0.5,
        z: 20 + Math.floor(i / 6) * 0.5,
        heading: 0,
        anim: AgentAnim.walk,
        flags: 0,
      });
    }
    const a = new Map<number, GreetPlan>();
    const b = new Map<number, GreetPlan>();
    planGreetings(residents, rows, 5000, { has: () => false }, a);
    planGreetings(residents, rows, 5000, { has: () => false }, b);
    expect([...a.entries()]).toEqual([...b.entries()]);
    expect(a.size).toBeGreaterThan(0);
    expect(a.size).toBeLessThanOrEqual(GREET_CAP * 2);
    for (const [id, g] of a) {
      expect(a.get(g.other)!.other).toBe(id);
      expect(acquainted(residents.get(id)!, residents.get(g.other)!)).toBe(true);
    }
    // Nobody busy elsewhere greets.
    const c = new Map<number, GreetPlan>();
    planGreetings(residents, rows, 5000, { has: () => true }, c);
    expect(c.size).toBe(0);
  });
});

describe("a gathering's guests", () => {
  const g = (kind: string, n: number): GatheringView =>
    ({
      id: 7,
      kind,
      x: 30,
      z: 30,
      day: 12,
      from: 1000,
      to: 1600,
      state: 'on',
      guests: [...Array(n).keys()].map((i) => 100 + i),
    }) as unknown as GatheringView;

  it('eat, lift a cup and talk by turns, the same on both seats, and one plays at a picnic', () => {
    const picnic = g('picnic', 6);
    const tea = g('tea', 5);
    expect(picnicPlayer(picnic)).toBeGreaterThanOrEqual(0);
    expect(picnicPlayer(tea)).toBe(-1);
    const acts = new Set<string>();
    for (let t = 1000; t < 1600; t += 10)
      for (let i = 0; i < 6; i++) {
        const a = guestAct(picnic, i, t);
        expect(guestAct(picnic, i, t)).toBe(a);
        acts.add(a);
        if (a === 'tune') expect(i).toBe(picnicPlayer(picnic));
        expect(guestAct(tea, i % 5, t)).not.toBe('tune');
      }
    expect([...acts].sort()).toEqual(['cup', 'eat', 'sit', 'talk', 'tune']);
    expect(tunePlaying(picnic, 1000)).toBe(true);
    const seated = { x: 1, z: 2, heading: 0, motion: MOTION.sit, phase: 0, lift: -0.04 };
    expect(actPose(seated, 'tune', 1).motion).toBe(MOTION.play);
    expect(actPose(seated, 'cup', 1)).toMatchObject({ motion: MOTION.sit, kind: SIT_MOUTH, prop: 'cup' });
    expect(actPose(seated, 'eat', 1)).toMatchObject({ motion: MOTION.sit, prop: 'crust' });
    // Every guest act holds its own prop or none: never the sitter's paper or pipe.
    for (const act of ['sit', 'eat', 'cup', 'talk', 'tune'] as const) {
      const p = actPose(seated, act, 1, 12);
      expect(p.noHabit, act).toBe(true);
      if (p.prop) expect(PROP_KINDS, act).toContain(p.prop);
    }
    expect(actWords('picnic', 'tune')).toBe('Playing a tune at the picnic');
    expect(actWords('tea', 'talk')).toBeNull();
  });

  it('publishes the picnic tune only when it is recorded', () => {
    expect(picnicTune(3, [])).toBeNull();
    expect(picnicTune(3, [{ id: 'picnic-tune-2' }])).toBe('picnic-tune-2');
    expect(picnicTune(4, [{ id: 'picnic-tune-1' }])).toBe('picnic-tune-1');
  });

  it("plays the instrument the day's tune is recorded on: a fiddle on even days, a concertina on odd", () => {
    const both = [{ id: 'picnic-tune-1' }, { id: 'picnic-tune-2' }];
    const seated = { x: 1, z: 2, heading: 0, motion: MOTION.sit, phase: 0, lift: -0.04 };
    for (let day = 0; day < 6; day++) {
      const play = picnicInstrument(day);
      expect(picnicTune(day, both)).toBe(play.prop === 'fiddle' ? 'picnic-tune-1' : 'picnic-tune-2');
      expect(actPose(seated, 'tune', 1, day)).toMatchObject({
        motion: MOTION.play,
        kind: play.kind,
        prop: play.prop,
      });
    }
  });
});

describe('the sound spots', () => {
  const q = { x: 0, z: 0, yaw: 0, distance: 10, radius: 40, now: 0 };
  const plan = (kind: (typeof LEISURE_KINDS)[number], id: number, what = 'x'): LeisurePlan =>
    ({
      id,
      kind,
      site: {
        kind,
        key: id * 8,
        x: id,
        z: 1,
        heading: 0,
        tx: id,
        tz: 1,
        what,
        name: 'the river',
        lift: 0,
        household: 0,
      },
      from: 'home',
      path: [[0, 0]],
      t0: 0,
      t1: 100,
      variant: 0,
      other: 0,
    }) as LeisurePlan;

  it('sounds a doing only while someone is at it, the snore very quiet, P9M ids by name', () => {
    const plans = LEISURE_KINDS.map((k, i) => plan(k, i + 1, k === 'shelter' ? 'awning' : 'x'));
    const none = leisureSoundSpots(plans, () => false, [], [], 0, 1, q);
    expect(none).toEqual([]);
    const all = leisureSoundSpots(plans, () => true, [], [], 0, 1, q);
    const ids = new Set(all.map((s) => s.sound));
    for (const k of LEISURE_KINDS) if (LEISURE_SOUNDS[k]) expect(ids.has(LEISURE_SOUNDS[k]!), k).toBe(true);
    expect(ids.has('bucket-splash')).toBe(true);
    const snore = all.find((s) => s.sound === 'snore-soft')!;
    expect(snore.gain!).toBeLessThan(0.15);
    for (const s of all) if (s.play === 'every') expect(s.every![0]).toBeGreaterThanOrEqual(4);
    // Unique keys (the audio side keys a voice and its cooldown by them).
    expect(new Set(all.map((s) => s.key)).size).toBe(all.length);
    // Every outdoor trade's work sounds by its own id, or keeps quiet.
    const trades = TRADE_ORDER.map((_, i) => ({ ...plan('trade', 100 + i), variant: i }));
    const heard = leisureSoundSpots(trades, () => true, [], [], 0, 1, q);
    for (const w of TRADE_ORDER) {
      const s = heard.find((x) => x.key === `leisure:trade:${100 + TRADE_ORDER.indexOf(w)}`);
      expect(s?.sound ?? null, w).toBe(TRADE_SOUNDS[w]);
    }
  });

  it('names only sounds that are recorded', () => {
    const have = new Set(TRACKS.map((t) => t.id));
    const named = [
      ...Object.values(LEISURE_SOUNDS),
      ...Object.values(FIELD_SOUNDS),
      ...Object.values(TRADE_SOUNDS),
      'shears-snip',
      'bucket-splash',
    ].filter((s): s is string => !!s);
    for (const s of named) expect(have.has(s), s).toBe(true);
    expect(picnicTune(0)).toBe('picnic-tune-1');
    expect(picnicTune(1)).toBe('picnic-tune-2');
  });

  it('sounds the field work once a farm (binding sheaves is silent)', () => {
    const fields: FieldPlan[] = [
      { id: 1, work: 'scythe', farm: 9, x: 1, z: 1, heading: 0 },
      { id: 2, work: 'bind', farm: 9, x: 2, z: 1, heading: 0 },
      { id: 4, work: 'bind', farm: 13, x: 5, z: 1, heading: 0 },
      { id: 3, work: 'hoe', farm: 11, x: 9, z: 1, heading: 0 },
    ];
    const s = leisureSoundSpots([], () => true, fields, [], 0, 1, q);
    expect(s.map((x) => x.sound)).toEqual(['scythe-swish', 'hoe-earth']);
  });
});
