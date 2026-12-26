// Things people do (render/leisure.ts and its provider, render/leisurePoses.ts). The plans are
// the same on both seats; nobody is in two doings, or in a doing and another scene; the caps, hours,
// weather and seasons hold; every place is real (on open ground, never in water or a building's
// footprint; a fishing spot on a bank tile beside water); a figure walks out of their own door along
// walkable ground and home again. The class check walks the grown valley's whole day at several
// days and weathers: no staged figure on water, in a footprint or on another staged figure.
import { readFileSync } from 'node:fs';
import { MOTION, PROP_KINDS } from '@qoti/art';
import { content } from '@qoti/content';
import {
  AGENT_STRIDE,
  AgentAnim,
  base64ToBytes,
  buildView,
  deserialize,
  entranceTiles,
  facing,
  MAP_SIZE,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type Rot4,
  type WeatherKind,
  type WorldState,
} from '@qoti/sim';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { agentFrame } from '../../../../packages/sim/src/view/agents';
import { createTickCtx, runTick } from '../../../../packages/sim/src/turn';
import { MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { readValleyFile } from '../app/valleyFile';
import { Mirror } from '../state/mirror';
import { createWorldEnv } from './env';
import { dressingLayer } from './layers/dressing';
import type { LayerContext } from './layers/types';
import { homeDoors, hourOfTick, resetDoings } from './doingPoses';
import {
  canStand,
  FIELD_HANDS,
  FLAT_REACH,
  frameRows,
  GARDEN_DEFS,
  hasUmbrella,
  LEISURE_KINDS,
  LEISURE_RULES,
  leisureCap,
  pathLength,
  pathWalkable,
  PILE_CLEAR,
  planLeisure,
  resetLeisurePlans,
  nearTrunk,
  kitToWorld,
  ruleOpen,
  setLeisureForce,
  sitesOf,
  SPOT_HOP,
  TRUNK_CLEAR,
  TRADE_ORDER,
  tradeRuleOf,
  workSpotsOf,
  type LeisureKind,
  type LeisurePlan,
} from './leisure';
import { woodpilesOf } from './woodpiles';
import {
  carried,
  doingPose,
  leisurePoses,
  LEISURE_PRIORITY,
  leisureWords,
  resetLeisurePoses,
} from './leisurePoses';
import { DOINGS_PRIORITY } from './doingPoses';
import { POSE_ORDER } from './poseProviders';
import type { ExtraFigure } from './poses';

let state: WorldState;
let view: ReturnType<typeof buildView>;
/** The sim's frames through one day of the grown valley, an hour apart (by the hour of the day). */
const frames = new Map<number, Float32Array>();

beforeAll(() => {
  const bytes = readFileSync(new URL('../app/fixtures/grown.qoti', import.meta.url));
  const file = readValleyFile(new Uint8Array(bytes));
  state = deserialize(base64ToBytes(file.snapshot.data));
  view = buildView(state);
  // The woodpiles where the dressing draws them (the same in every season the tests use).
  dress(mirror('clear', 2));
  // One day of the sim, a frame an hour (the plans read who it has out of doors).
  const sim = deserialize(base64ToBytes(file.snapshot.data));
  const ctx = createTickCtx(sim);
  for (let h = 0; h < 24; h++) {
    frames.set(Math.floor(hourOfTick(sim.tick)), agentFrame(sim));
    for (let i = 0; i < TICKS_PER_HOUR; i++) {
      runTick(sim, ctx);
      ctx.events.length = 0;
    }
  }
}, 240000);

afterEach(() => {
  resetLeisurePlans();
  resetLeisurePoses();
  resetDoings();
});

function mirror(weather: WeatherKind = 'clear', season = 1): Mirror {
  const m = new Mirror();
  m.load(view);
  m.weather.value = { today: weather, forecast: [], events: [], frozen: false };
  m.clock.value = { ...m.clock.value, season: season as 0 | 1 | 2 | 3 };
  m.festival.value = null;
  return m;
}

/** The dressing layer drawn once over a Mirror, headless: it publishes the real woodpiles. */
function dress(m: Mirror): ReturnType<typeof dressingLayer> {
  const layer = dressingLayer();
  const camera = new PerspectiveCamera(60, 1.6, 0.5, 500);
  camera.position.set(130, 30, 120);
  camera.lookAt(130, 0, 95);
  camera.updateMatrixWorld();
  const env = createWorldEnv(camera);
  env.dressing = 'all';
  env.shown.hour = 12;
  env.shown.season = m.clock.value.season;
  layer.init({
    env,
    mirror: m,
    scene: new Scene(),
    camera,
    material: new MeshBasicMaterial(),
    invalidate: () => {},
  } as unknown as LayerContext);
  layer.frame?.(0.016);
  return layer;
}

const day0 = (): number => Math.floor((state.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
/** The tick at an hour of a day (days after the fixture's). */
const at = (hour: number, day = 0): number =>
  (day0() + day) * TICKS_PER_DAY + Math.round((hour - START_HOUR) * TICKS_PER_HOUR);
const frameAt = (tick: number): Float32Array =>
  frames.get(Math.floor(hourOfTick(tick))) ?? new Float32Array(0);
const none = { has: () => false };

function plansAt(m: Mirror, tick: number, busy: { has(id: number): boolean } = none): LeisurePlan[] {
  const out = new Map<number, LeisurePlan>();
  planLeisure(m, tick, frameAt(tick), busy, out);
  return [...out.values()];
}

/** Every plan over a day, a quarter hour apart. */
function day(m: Mirror, d = 0, step = 50): { tick: number; plans: LeisurePlan[] }[] {
  const out: { tick: number; plans: LeisurePlan[] }[] = [];
  for (let t = at(5, d); t < at(23, d); t += step) out.push({ tick: t, plans: plansAt(m, t) });
  return out;
}

const sig = (p: LeisurePlan) => [p.id, p.kind, p.site.key, p.t0, p.t1, p.from, p.other, p.path.length];

/** A farm's door, as the planner walks its hands out of it. */
function farmDoor(m: Mirror, farm: number): { x: number; z: number } {
  const b = m.buildings.get(farm)!;
  const def = content.buildingById.get(b.def)!;
  const [ex, ez] = entranceTiles(def, b.x, b.z, b.rot as Rot4).entrance;
  const [fx, fz] = facing(b.rot as Rot4);
  return { x: ex + 0.5 + fx * 0.5 - fx * 0.22, z: ez + 0.5 + fz * 0.5 - fz * 0.22 };
}

describe('the places', () => {
  it('finds every kind of place in the grown valley', () => {
    const s = sitesOf(mirror());
    const kinds = [...s.byKind.keys()].sort();
    for (const k of ['fish', 'garden', 'chop', 'shelter', 'nap', 'rest'] as LeisureKind[])
      expect(kinds).toContain(k);
  });

  it('puts every place on open ground, never in water or a building, and a bank beside the water', () => {
    const m = mirror();
    for (const [kind, list] of sitesOf(m).byKind)
      for (const s of list) {
        // The orchard's pickers and the hives' keeper stand on their own lot's open ground.
        if (s.face) expect(m.occupant(Math.floor(s.x), Math.floor(s.z)), `${kind} ${s.key}`).toBe(s.work);
        else expect(canStand(m, s.x, s.z), `${kind} ${s.key} at ${s.x},${s.z}`).toBe(true);
        expect(m.water(s.tx, s.tz), `${kind} ${s.key} tile`).toBe(0);
        expect(m.occupant(s.tx, s.tz), `${kind} ${s.key} tile`).toBe(0);
        if (kind === 'fish' || (kind === 'ducks' && s.what === 'pond')) {
          const tx = Math.floor(s.x);
          const tz = Math.floor(s.z);
          const wet = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ].some(([dx, dz]) => m.water(tx + dx!, tz + dz!) > 0);
          expect(wet, `bank ${s.key}`).toBe(true);
          // Facing the water.
          const wx = Math.floor(s.x + Math.sin(s.heading) * 0.6);
          const wz = Math.floor(s.z + Math.cos(s.heading) * 0.6);
          expect(m.water(wx, wz), `facing the water at ${s.key}`).toBeGreaterThan(0);
        }
        if (kind === 'garden') {
          const near = m.decorNear(s.x * 256, s.z * 256, 0.5 * 256).some((d) => GARDEN_DEFS.has(d.def));
          expect(near, `a bed by ${s.key}`).toBe(true);
        }
      }
  });

  it('lays a sleeper flat only where the whole body has room: no head in a wall, a pond or a trunk', () => {
    const m = mirror();
    const naps = sitesOf(m).byKind.get('nap') ?? [];
    let flat = 0;
    for (const s of naps) {
      if (s.flat === undefined) continue;
      flat++;
      for (const k of [-1, -0.5, 0, 0.5, 1]) {
        const px = s.x + Math.sin(s.flat) * FLAT_REACH * k;
        const pz = s.z + Math.cos(s.flat) * FLAT_REACH * k;
        expect(canStand(m, px, pz), `nap ${s.key} at ${k}`).toBe(true);
        if (k !== 0) expect(nearTrunk(m, px, pz, 0.15), `nap ${s.key} trunk at ${k}`).toBe(false);
      }
    }
    // Most old trees have room on one side or the other.
    expect(flat).toBeGreaterThan(naps.length / 2);
  });
});

describe('the plans', () => {
  it('are the same on both seats (the same Mirror and tick give the same plans)', () => {
    const a = day(mirror(), 0, 37).flatMap((d) => d.plans.map(sig));
    resetLeisurePlans();
    const b = day(mirror(), 0, 37).flatMap((d) => d.plans.map(sig));
    expect(a.length).toBeGreaterThan(30);
    expect(b).toEqual(a);
  });

  it('give nobody two doings, and nobody another scene has', () => {
    const m = mirror();
    const ids = [...m.residents.keys()].sort((x, y) => x - y);
    const busy = new Set(ids.filter((_, i) => i % 3 === 0));
    for (let t = at(6); t < at(22); t += 41) {
      const plans = plansAt(m, t, busy);
      const seen = new Set<number>();
      for (const p of plans) {
        expect(busy.has(p.id), `busy ${p.id}`).toBe(false);
        expect(seen.has(p.id)).toBe(false);
        seen.add(p.id);
      }
    }
  });

  it('give way to a festival', () => {
    const m = mirror();
    m.festival.value = { ...(m.festival.value ?? {}), live: true } as never;
    for (let t = at(6); t < at(22); t += 97) expect(plansAt(m, t)).toEqual([]);
  });

  it('keep each doing under its cap and all of them under the town cap', () => {
    for (const [w, season] of [
      ['clear', 1],
      ['clear', 2],
      ['snow', 3],
      ['rain', 0],
    ] as [WeatherKind, number][]) {
      const m = mirror(w, season);
      const cap = leisureCap(m.residents.size);
      for (const { plans } of day(m, 1, 29)) {
        expect(plans.length).toBeLessThanOrEqual(cap);
        for (const k of LEISURE_KINDS)
          expect(plans.filter((p) => p.kind === k && !p.second).length).toBeLessThanOrEqual(
            LEISURE_RULES[k].cap,
          );
      }
    }
  });

  it('keep to each doing hours, weather and season', { tags: ['long'] }, () => {
    for (const [w, season] of [
      ['clear', 1],
      ['heat', 0],
      ['cloudy', 2],
      ['snow', 3],
      ['rain', 1],
      ['storm', 2],
    ] as [WeatherKind, number][]) {
      const m = mirror(w, season);
      for (const { tick, plans } of day(m, 2, 31))
        for (const p of plans)
          expect(
            ruleOpen(LEISURE_RULES[p.kind], hourOfTick(tick), season, w),
            `${p.kind} ${w} ${season}`,
          ).toBe(true);
    }
    // And by example: no fishing or gardening in winter, nothing but shelter in the rain.
    const winter = day(mirror('clear', 3), 0, 29).flatMap((d) => d.plans);
    expect(winter.some((p) => p.kind === 'fish' || p.kind === 'garden' || p.kind === 'nap')).toBe(false);
    const rain = day(mirror('rain', 1), 0, 29).flatMap((d) => d.plans);
    // A bucket is still wanted in the rain; nothing else but shelter.
    expect(rain.every((p) => p.kind === 'shelter' || p.kind === 'well')).toBe(true);
    expect(rain.filter((p) => p.kind === 'shelter').every((p) => !hasUmbrella(p.id))).toBe(true);
  });

  it('do the season things: firewood in autumn, the fire in winter, naps in summer', () => {
    const autumn = day(mirror('clear', 2), 0, 23).flatMap((d) => d.plans);
    if (process.env.P9J_COUNTS)
      for (const [w, se] of [
        ['clear', 1],
        ['clear', 2],
        ['snow', 3],
        ['rain', 1],
      ] as [WeatherKind, number][]) {
        const c: Record<string, number> = {};
        for (const p of day(mirror(w, se), 0, 23).flatMap((d) => d.plans)) c[p.kind] = (c[p.kind] ?? 0) + 1;
        console.log(w, se, JSON.stringify(c));
      }
    expect(autumn.some((p) => p.kind === 'chop')).toBe(true);
    const summer = day(mirror('clear', 1), 0, 23).flatMap((d) => d.plans);
    const kinds = new Set(summer.map((p) => p.kind));
    expect(kinds.size).toBeGreaterThanOrEqual(5);
    expect(summer.some((p) => p.kind === 'chop')).toBe(false);
  });

  it(
    'send farm hands at work out to their own field, the season saying what for, never in winter',
    { tags: ['long'] },
    () => {
      const m = mirror('clear', 1);
      const owner = m.layers.fieldOwner!;
      const field = day(m, 0, 23).flatMap((d) => d.plans.map((p) => ({ ...p, tick: d.tick })));
      const hands = field.filter((p) => p.kind === 'field');
      expect(hands.length).toBeGreaterThan(0);
      for (const p of hands) {
        const r = m.residents.get(p.id)!;
        // Their own farm's field tile, at work hours, a grown hand of that farm.
        expect(owner[Math.floor(p.site.z) * MAP_SIZE + Math.floor(p.site.x)]).toBe(r.jobId);
        expect(r.stage === 'adult' || r.stage === 'young').toBe(true);
        const h = hourOfTick(p.tick);
        expect(h >= 8 && h < 17, `field at ${h}`).toBe(true);
        expect(p.variant).toBe(1); // summer: hoeing
      }
      // At most two from a farm at once.
      for (const d of day(m, 0, 23)) {
        const per = new Map<number, number>();
        for (const p of d.plans) if (p.site.farm) per.set(p.site.farm, (per.get(p.site.farm) ?? 0) + 1);
        for (const n of per.values()) expect(n).toBeLessThanOrEqual(FIELD_HANDS);
      }
      const spring = day(mirror('clear', 0), 0, 23).flatMap((d) => d.plans.filter((p) => p.kind === 'field'));
      expect(spring.length).toBeGreaterThan(0);
      expect(spring.every((p) => p.variant === 0)).toBe(true);
      const autumn = day(mirror('clear', 2), 0, 23).flatMap((d) => d.plans.filter((p) => p.kind === 'field'));
      expect(autumn.every((p) => p.variant === 2 || p.variant === 3)).toBe(true);
      expect(day(mirror('clear', 3), 0, 23).some((d) => d.plans.some((p) => p.kind === 'field'))).toBe(false);
      expect(day(mirror('rain', 1), 0, 23).some((d) => d.plans.some((p) => p.kind === 'field'))).toBe(false);
    },
  );

  it('send hands of the outdoor trades out to their own place in work hours, by the trade and the weather', () => {
    const m = mirror('clear', 1);
    const all = day(m, 0, 23).flatMap((d) => d.plans.map((p) => ({ ...p, tick: d.tick })));
    const trades = all.filter((p) => p.kind === 'trade');
    const works = new Set(trades.map((p) => TRADE_ORDER[p.variant]));
    // The yard's saw, the lodge's axe or pile, the fishery's bank, the stall, the orchard or hives.
    expect(works.size).toBeGreaterThanOrEqual(5);
    for (const p of trades) {
      const r = m.residents.get(p.id)!;
      const b = m.buildings.get(r.jobId)!;
      const rule = tradeRuleOf(b)!;
      expect(p.site.work).toBe(r.jobId);
      expect(r.stage).not.toBe('child');
      expect(p.site.works).toContain(TRADE_ORDER[p.variant]);
      expect(rule.works).toContain(TRADE_ORDER[p.variant]);
      const h = hourOfTick(p.tick);
      expect(h >= 8 && h < 17, `trade at ${h}`).toBe(true);
    }
    // Each workplace keeps to its hands.
    for (const d of day(m, 0, 23)) {
      const per = new Map<number, number>();
      for (const p of d.plans) {
        const at = p.site.work ?? p.site.farm;
        if (at) per.set(at, (per.get(at) ?? 0) + 1);
      }
      for (const [id, n] of per)
        expect(n).toBeLessThanOrEqual(Math.max(FIELD_HANDS, tradeRuleOf(m.buildings.get(id)!)?.hands ?? 0));
    }
    // Winter keeps the axe going and the stalls minded; the wet keeps everyone in.
    const winter = day(mirror('snow', 3), 0, 23).flatMap((d) => d.plans.filter((p) => p.kind === 'trade'));
    expect(winter.every((p) => ['chop', 'stack', 'keep'].includes(TRADE_ORDER[p.variant]!))).toBe(true);
    expect(day(mirror('rain', 1), 0, 23).some((d) => d.plans.some((p) => p.kind === 'trade'))).toBe(false);
  });

  it('stand a chopper by a woodpile the dressing drew, and walk the market along the fronts', () => {
    const m = mirror('clear', 2);
    const s = sitesOf(m);
    const chops = [
      ...(s.byKind.get('chop') ?? []),
      ...(s.byKind.get('trade') ?? []).filter((x) => x.works?.includes('chop') || x.works?.includes('stack')),
    ];
    expect(chops.length).toBeGreaterThan(0);
    for (const c of chops) {
      const owner = c.work ?? Math.floor(c.key / 8);
      const piles = woodpilesOf(owner);
      expect(piles.length, `piles of ${owner}`).toBeGreaterThan(0);
      const near = Math.min(...piles.map((p) => Math.hypot(p.x - c.x, p.z - c.z)));
      expect(near, `${c.kind} ${c.key}`).toBeLessThan(0.9);
      expect(near).toBeGreaterThanOrEqual(PILE_CLEAR);
    }
    for (const st of s.byKind.get('market') ?? [])
      if (st.next)
        for (const [x, z] of st.next.path) expect(canStand(m, x, z), `market ${st.key}`).toBe(true);
  });

  it('stand a picker at a tree the orchard draws and a keeper beside a hive, facing it, off the crops', () => {
    const m = mirror('clear', 1);
    const owner = m.layers.fieldOwner;
    const spots = (sitesOf(m).byKind.get('trade') ?? []).filter(
      (s) => s.works?.includes('pick') || s.works?.includes('hives'),
    );
    expect(spots.length).toBeGreaterThan(0);
    for (const s of spots) {
      const b = m.buildings.get(s.work!)!;
      const drawn = workSpotsOf(b).map((w) => kitToWorld(b, w.face));
      // At a tree or a hive the lot really draws, a step from it, facing it.
      expect(s.face, `${s.what} ${s.key}`).toBeDefined();
      const [fx, fz] = s.face!;
      expect(Math.min(...drawn.map(([x, z]) => Math.hypot(x - fx, z - fz)))).toBeLessThan(1e-6);
      const d = Math.hypot(fx - s.x, fz - s.z);
      if (s.works?.includes('pick')) expect(d).toBeGreaterThan(0.28);
      expect(d).toBeLessThan(0.36);
      const turn = Math.atan2(
        Math.sin(s.heading - Math.atan2(fx - s.x, fz - s.z)),
        Math.cos(s.heading - Math.atan2(fx - s.x, fz - s.z)),
      );
      expect(Math.abs(turn)).toBeLessThan(1e-6);
      // On the lot's own ground, never in a field's crop, and a short hop from an open tile.
      expect(m.occupant(Math.floor(s.x), Math.floor(s.z))).toBe(b.id);
      if (owner) expect(owner[Math.floor(s.z) * MAP_SIZE + Math.floor(s.x)] ?? 0).toBe(0);
      expect(canStand(m, s.tx + 0.5, s.tz + 0.5)).toBe(true);
      expect(Math.hypot(s.tx + 0.5 - s.x, s.tz + 0.5 - s.z)).toBeLessThan(SPOT_HOP);
      // Clear of the lot's other trees and hives.
      for (const [x, z] of drawn)
        if (Math.hypot(x - fx, z - fz) > 1e-6) expect(Math.hypot(x - s.x, z - s.z)).toBeGreaterThan(0.3);
    }
  });

  it('take up every place of a forced doing (the shots), and the work asked for', () => {
    const m = mirror('clear', 1);
    try {
      for (const kind of LEISURE_KINDS) {
        const sites = sitesOf(m).byKind.get(kind) ?? [];
        // Shelter and warm take folk already out of doors; the grown valley has no fire to warm at.
        if (sites.length === 0 || kind === 'shelter' || kind === 'warm') continue;
        setLeisureForce(kind);
        // At the doing's own first hour, when its folk are free.
        const plans = plansAt(m, at(LEISURE_RULES[kind].hours[0]![0] + 0.37)).filter((p) => p.kind === kind);
        expect(plans.length, kind).toBeGreaterThan(0);
      }
      for (const work of TRADE_ORDER) {
        if (!(sitesOf(m).byKind.get('trade') ?? []).some((s) => s.works?.includes(work))) continue;
        setLeisureForce('trade', work);
        const plans = plansAt(m, at(10.37));
        expect(plans.length, work).toBeGreaterThan(0);
        expect(plans.every((p) => TRADE_ORDER[p.variant] === work)).toBe(true);
      }
    } finally {
      setLeisureForce(null);
    }
  });

  it('show five different doings at once on a fair summer morning and afternoon', () => {
    const m = mirror('clear', 1);
    if (process.env.P9J_COUNTS)
      for (let h = 7; h < 18; h += 0.5)
        console.log(
          h,
          plansAt(m, at(h))
            .map((p) => (p.kind === 'trade' ? `trade:${TRADE_ORDER[p.variant]}` : p.kind))
            .join(' '),
        );
    for (const hour of [10, 14]) {
      const kinds = new Set(
        plansAt(m, at(hour)).map((p) =>
          p.kind === 'trade' ? `trade:${TRADE_ORDER[p.variant]}` : p.kind === 'field' ? 'field' : p.kind,
        ),
      );
      expect(kinds.size, `${hour}: ${[...kinds].join(', ')}`).toBeGreaterThanOrEqual(5);
    }
  });

  it('send folk out of their own door along walkable ground, and only so far', () => {
    const m = mirror();
    const doors = new Map(homeDoors(m).map((h) => [h.household, h]));
    for (const { plans } of day(m, 0, 61))
      for (const p of plans) {
        expect(pathWalkable(m, p.path, p.site), `${p.kind} ${p.id}`).toBe(true);
        const end = p.path[p.path.length - 1]!;
        expect(end[0]).toBeCloseTo(p.site.x, 5);
        expect(end[1]).toBeCloseTo(p.site.z, 5);
        if (p.from !== 'home') continue;
        const r = m.residents.get(p.id)!;
        // A field hand comes out of their own farm's door to their own farm's field; a trade's hand
        // out of their own workplace's door to its place.
        if (p.kind === 'field') expect(p.site.farm).toBe(r.jobId);
        if (p.kind === 'trade') expect(p.site.work).toBe(r.jobId);
        const h = p.kind === 'field' || p.kind === 'trade' ? farmDoor(m, r.jobId) : doors.get(r.householdId)!;
        expect(Math.hypot(p.path[0]![0] - h.x, p.path[0]![1] - h.z)).toBeLessThan(0.3);
        expect(pathLength(p.path)).toBeLessThanOrEqual(LEISURE_RULES[p.kind].reach * 1.5 + 1.6);
      }
  });

  it('take folk from home only when the sim has them at home and free (never at work or asleep)', () => {
    const m = mirror();
    for (const { tick, plans } of day(m, 0, 53)) {
      const out = frameRows(frameAt(tick));
      for (const p of plans) {
        if (p.from === 'home') expect(out.has(p.id)).toBe(false);
        const h = hourOfTick(tick);
        expect(h >= 6 && h < 22.1, `${p.kind} at ${h}`).toBe(true);
      }
    }
  });
});

describe('the class check: a whole day, several days and weathers', () => {
  it('stages nobody on water, in a footprint or on top of another staged figure', { tags: ['long'] }, () => {
    let staged = 0;
    for (const [w, season, d] of [
      ['clear', 1, 0],
      ['clear', 1, 3],
      ['cloudy', 0, 5],
      ['clear', 2, 7],
      ['snow', 3, 9],
      ['rain', 2, 11],
    ] as [WeatherKind, number, number][]) {
      const m = mirror(w, season);
      for (const { plans } of day(m, d, 47)) {
        const spots: [number, number, number][] = [];
        for (const p of plans) {
          const tx = Math.floor(p.site.x);
          const tz = Math.floor(p.site.z);
          expect(tx >= 0 && tz >= 0 && tx < MAP_SIZE && tz < MAP_SIZE).toBe(true);
          expect(m.water(tx, tz), `${p.kind} in water`).toBe(0);
          // Never in a footprint but a picker's or a keeper's own lot, among its trees or hives.
          expect(m.occupant(tx, tz), `${p.kind} in a footprint`).toBe(p.site.face ? p.site.work : 0);
          if (!p.site.what.startsWith('tree:'))
            expect(nearTrunk(m, p.site.x, p.site.z, TRUNK_CLEAR), `${p.kind} ${p.id} in a trunk`).toBe(false);
          for (const [x, z, id] of spots)
            expect(Math.hypot(x - p.site.x, z - p.site.z), `${p.kind} ${p.id} on ${id}`).toBeGreaterThan(
              0.15,
            );
          spots.push([p.site.x, p.site.z, p.id]);
          staged++;
        }
      }
    }
    expect(staged).toBeGreaterThan(100);
  });
});

describe('the provider', () => {
  it('comes after the doorstep doings, so a doing by the hour there wins', () => {
    expect(LEISURE_PRIORITY).toBeGreaterThan(DOINGS_PRIORITY);
    const order = POSE_ORDER.map((p) => p.id);
    expect(order.indexOf('leisure')).toBeGreaterThan(order.indexOf('doings'));
  });

  it('walks a figure out of the door, does the thing, and walks it home', () => {
    const m = mirror();
    // A slot with someone going out from home.
    let tick = -1;
    let plan: LeisurePlan | undefined;
    for (let t = at(7); t < at(20) && !plan; t += 17) {
      plan = plansAt(m, t).find((p) => p.from === 'home' && pathLength(p.path) > 2);
      tick = t;
    }
    expect(plan).toBeDefined();
    resetLeisurePlans();
    m.tick.value = tick;
    m.agents.latest = frameAt(tick);
    const f = { mirror: m, now: 100, outdoors: new Set<number>() };
    leisurePoses.frame(f);
    const extras: ExtraFigure[] = [];
    leisurePoses.extras!(f, extras);
    const e = extras.find((x) => x.id === plan!.id)!;
    expect(e).toBeDefined();
    // At the start: just inside the door, walking.
    expect(Math.hypot(e.x - plan!.path[0]![0], e.z - plan!.path[0]![1])).toBeLessThan(0.05);
    const p0 = leisurePoses.pose(plan!.id, e.x, e.z, f)!;
    expect(p0.motion).toBe(AgentAnim.walk);
    // Long enough later: at the doing, on the spot.
    const walk = pathLength(plan!.path) / 0.55;
    let now = 100;
    for (let i = 0; i < Math.ceil(walk / 0.1) + 5; i++) {
      now += 0.1;
      leisurePoses.frame({ ...f, now });
    }
    const p1 = leisurePoses.pose(plan!.id, e.x, e.z, { ...f, now })!;
    expect(p1.motion).not.toBe(AgentAnim.walk);
    expect(Math.hypot(p1.x - plan!.site.x, p1.z - plan!.site.z)).toBeLessThan(0.3);
    // The slot over: back along the way, and gone once indoors.
    m.tick.value = plan!.t1 + 1;
    for (let i = 0; i < Math.ceil(walk / 0.1) + 10; i++) {
      now += 0.1;
      leisurePoses.frame({ ...f, now });
      const p = leisurePoses.pose(plan!.id, e.x, e.z, { ...f, now });
      if (p)
        expect(
          canStand(m, p.x, p.z) || Math.hypot(p.x - plan!.path[0]![0], p.z - plan!.path[0]![1]) < 0.6,
        ).toBe(true);
    }
    const gone: ExtraFigure[] = [];
    leisurePoses.extras!({ ...f, now }, gone);
    expect(gone.some((x) => x.id === plan!.id)).toBe(false);
  });

  it('has nobody at one doing one moment and at another the next: they are home and out again between', () => {
    const m = mirror();
    const inside = ([x, z]: [number, number]): boolean => m.occupant(Math.floor(x), Math.floor(z)) !== 0;
    const seen = new Set<number>();
    let was = new Map<number, [number, number]>();
    let now = 100;
    // Three hours of a morning, tick by tick: places come up and are taken, and somebody is wanted at two of them.
    for (let tick = at(7); tick < at(10); tick++) {
      m.tick.value = tick;
      m.agents.latest = frameAt(tick);
      const f = { mirror: m, now: (now += 0.1), outdoors: new Set(frameRows(m.agents.latest).keys()) };
      leisurePoses.frame(f);
      const extras: ExtraFigure[] = [];
      leisurePoses.extras!(f, extras);
      const is = new Map<number, [number, number]>();
      for (const e of extras) {
        const p = leisurePoses.pose(e.id, e.x, e.z, f) ?? e;
        is.set(e.id, [p.x, p.z]);
        seen.add(e.id);
        const from = was.get(e.id);
        if (!from || Math.hypot(p.x - from[0], p.z - from[1]) < 0.3) continue;
        expect([inside(from), inside([p.x, p.z])], `${e.id} at ${hourOfTick(tick).toFixed(2)}`).toEqual([
          true,
          true,
        ]);
      }
      was = is;
    }
    expect(seen.size).toBeGreaterThan(12);
  });

  it('lets go of whoever has set off on a walk of their own, and does not call them back from its end', () => {
    const m = mirror();
    let plan: LeisurePlan | undefined;
    let tick = at(7);
    for (; tick < at(20) && !plan; tick += 17)
      plan = plansAt(m, tick).find((p) => p.from === 'home' && pathLength(p.path) > 2);
    resetLeisurePlans();
    m.tick.value = tick - 17;
    m.agents.latest = frameAt(tick - 17);
    const { id } = plan!;
    let now = 100;
    const f = (there?: boolean) => ({
      mirror: m,
      now: (now += 0.1),
      outdoors: new Set<number>(),
      ...(there === undefined ? {} : { there: () => there }),
    });
    for (let i = 0; i < 40; i++) leisurePoses.frame(f());
    expect(leisurePoses.pose(id, 0, 0, f())).not.toBeNull();
    // The sim has them out of doors, and they are on their way to where it has them, a street off.
    const [x, z] = plan!.path[0]!;
    const row = new Float32Array(AGENT_STRIDE);
    row.set([id, x + 12, z, 0, 0, AgentAnim.walk, 0, 0]);
    m.agents.latest = row;
    leisurePoses.frame(f(false));
    leisurePoses.frame(f(true));
    expect(leisurePoses.pose(id, x + 12, z, f(true))).toBeNull();
  });

  it('has words for every doing, in the game voice and without dashes', () => {
    const m = mirror();
    const all = [
      ...day(m, 0, 61),
      ...day(mirror('clear', 2), 0, 61),
      ...day(mirror('snow', 3), 0, 61),
      ...day(mirror('rain', 1), 0, 61),
    ].flatMap((d) => d.plans);
    for (const p of all)
      for (const n of [0, 0.4, 0.8]) {
        const w = leisureWords(p, n);
        expect(w.length).toBeGreaterThan(5);
        expect(w).not.toMatch(/—|–|undefined|null/);
        expect(w).not.toMatch(/\b(paw|burrow|den|whisker)/i);
      }
    for (const p of all) expect(doingPose(p, 3, 0).x).toBeCloseTo(p.site.x, 5);
  });

  it(
    'poses every doing in a motion the rig knows, with a prop the kit builds, and carries only real props',
    { tags: ['long'] },
    () => {
      // The rig reads the sim's own anims (idle, walk...) and the staged motions.
      const motions = new Set<number>([...Object.values(AgentAnim), ...Object.values(MOTION)]);
      const all = [
        ...day(mirror('clear', 0), 0, 37),
        ...day(mirror('clear', 1), 0, 37),
        ...day(mirror('clear', 2), 0, 37),
        ...day(mirror('snow', 3), 0, 37),
        ...day(mirror('rain', 1), 0, 37),
      ].flatMap((d) => d.plans);
      const kinds = new Set<string>();
      for (const p of all) {
        kinds.add(p.kind);
        for (const t of [0, 1.3, 7.9]) {
          const s = doingPose(p, t, 0);
          expect(motions.has(s.motion), `${p.kind} motion ${s.motion}`).toBe(true);
          if (s.prop) expect(PROP_KINDS, `${p.kind} prop`).toContain(s.prop);
          // The sawyer always has the sawhorse under the saw; nobody else leaves one about.
          expect(s.ground, `${p.kind} ground`).toBe(s.prop === 'saw' ? 'sawhorse' : undefined);
        }
        for (const home of [false, true]) {
          const c = carried(p, home);
          if (c) expect(PROP_KINDS).toContain(c);
        }
      }
      expect(kinds.size).toBeGreaterThanOrEqual(8);
    },
  );
});

it('reads its frames as the sim writes them', () => {
  const f = frameAt(at(12));
  expect(f.length % AGENT_STRIDE).toBe(0);
});
