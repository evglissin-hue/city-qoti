// The Town's scripted scenes (docs/build/cycle-i4h-bench.md, task 6): the outcomes a played run cannot
// be relied on to show, each on the same grown valley, willow after 60 autoplayed days
// (packages/sim/test/golden/v13-willow-day60.json), given what the scene needs by hand and then played
// with every system running. `npm run outcomes` runs each in its own child process.
//
//   contracts  one contract the town holds the goods for and one it never makes, to their deadlines
//   guests     a summer evening with a stocked inn: seats taken, and what residents keep
//   old-town   an Old Town found once the era turns, and broken by a removal
//   policies   what each district policy changes, read where it bites
//   restyle    a small district restyled to Brick Terrace, to its last building
//   smoke      one place's draw with the engine cold and with its smoke over it
//   trial      the trial met by a prepared town, and by one with no Watch, walls or lights
//
// Each scene reads saved state and commands only, so it runs against a stand-in too and reports what
// it finds there.
import { readFileSync } from 'node:fs';
import { content, type DistrictPolicyId } from '@qoti/content';
import {
  base64ToBytes,
  calendar,
  canPlaceBuilding,
  DAYS_PER_SEASON,
  deserialize,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  worldIndex,
  type Building,
  type Command,
  type WorldState,
} from '@qoti/sim';
import { MAP_SIZE, Zone } from '../../../packages/sim/src/constants';
import { insertBuilding } from '../../../packages/sim/src/state/place';
import {
  eveningStreetAt,
  growsInEra,
  policyAllows,
  policyDesirability,
  worksLate,
} from '../../../packages/sim/src/systems/districts/api';
import { runPatterns } from '../../../packages/sim/src/systems/hearth/patterns/engine';
import { placeIndex } from '../../../packages/sim/src/systems/places';
import { bumpPlaceInputs } from '../../../packages/sim/src/systems/places/inputs';
import { raidTargets } from '../../../packages/sim/src/systems/raids/run';
import { plannedCounts } from '../../../packages/sim/src/systems/residents/round';
import { settleSmoke } from '../../../packages/sim/src/systems/steam';
import { smokeAt } from '../../../packages/sim/src/systems/steam/api';
import { frontOf } from '../../../packages/sim/src/systems/threats/api';
import { dayIndex } from '../../../packages/sim/src/systems/economy/time';
import { recomputeDirty } from '../../../packages/sim/src/systems/hearth/charm';
import { markChunks } from '../../../packages/sim/src/systems/hearth/charm/dirty';
import { createTickCtx } from '../../../packages/sim/src/turn';
import { command, resumedTown, runTicks, type Hamlet } from './hamlet';

const S = MAP_SIZE;
const GROWN = new URL('../../../packages/sim/test/golden/v13-willow-day60.json', import.meta.url);

/** What a scene found: one line to print, and whether it held. */
export interface SceneResult {
  measured: string;
  ok: boolean;
}

/** A scene's rows, each an outcome with its target and the cycle its number needs. */
export interface SceneRow extends SceneResult {
  outcome: string;
  target: string;
  needs: string;
}

const g = (id: string): number => content.goodIndex.get(id)!;
const today = (w: WorldState): number => dayIndex(w.tick);

/** Runs to the next time the clock reads `hour`: by the clock, since a turn is not always a tick. */
function toHour(h: Hamlet, hour: number): void {
  const w = h.world;
  const now = (w.tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY;
  const until = w.tick + ((hour * TICKS_PER_HOUR - now + TICKS_PER_DAY) % TICKS_PER_DAY || TICKS_PER_DAY);
  while (w.tick < until) runTicks(h, 1);
}

/** Runs to `hour` on day `day` (1 up) of the season that `season` (0 spring) next is. */
function toSeasonDay(h: Hamlet, season: number, day: number, hour: number): void {
  for (let guard = 0; guard < 2 * 4 * DAYS_PER_SEASON; guard++) {
    toHour(h, hour);
    const c = calendar(h.world.tick);
    if (c.season === season && c.day === day) return;
  }
  throw new Error(`season ${season} day ${day} never came`);
}

/** The grown valley as a sealed Town in the Age of Steam, its two seats at the table. */
export function sealedTown(): Hamlet {
  const h = grownVillage();
  const w = h.world;
  w.charter.rank = 'town';
  w.era = { now: 'steam', since: today(w) };
  bumpPlaceInputs(w);
  return h;
}

/** The grown valley as it was saved: a Village past its First Winter. */
function grownVillage(): Hamlet {
  const file = JSON.parse(readFileSync(GROWN, 'utf8')) as { save: string };
  const w = deserialize(base64ToBytes(file.save));
  w.time.connected = [0, 1];
  return resumedTown(w);
}

/** Every storehouse holds `n` of a good (0 clears it). */
function stock(w: WorldState, good: string, n: number): void {
  for (const b of w.buildings) if (b.def === 'storehouse' && b.rt) b.rt.store[g(good)] = n;
}

function send(h: Hamlet, cmd: Command, seat: 0 | 1 = 0): void {
  if (!command(h, [cmd], seat)[0]) throw new Error(`${cmd.t} was refused`);
}

/** Paints a district over a square round (x, z), with a policy. */
function quarter(h: Hamlet, id: number, x: number, z: number, r: number, policy?: DistrictPolicyId): void {
  const tiles: [number, number][] = [];
  for (let tz = Math.max(1, z - r); tz <= Math.min(S - 2, z + r); tz++)
    for (let tx = Math.max(1, x - r); tx <= Math.min(S - 2, x + r); tx++) tiles.push([tx, tz]);
  for (let k = 0; k < tiles.length; k += 256)
    send(h, { t: 'district.paint', id, tiles: tiles.slice(k, k + 256) });
  if (policy) send(h, { t: 'district.setPolicy', id, policy });
}

// --- The scenes ----------------------------------------------------------------------------------------

function contractsScene(): SceneRow[] {
  const h = sealedTown();
  const w = h.world;
  const from = today(w);
  const row = (id: number, good: string, amount: number) => ({
    id,
    neighbor: content.neighbors[0]!.id,
    good: g(good),
    amount,
    price: 300,
    fee: 150,
    offeredDay: from,
    deadline: from + content.agreements.deadlineDays,
    status: 'accepted' as const,
    delivered: 0,
    acceptedBy: 0 as const,
  });
  // Cheese by the shelf for the first, and nothing of the second: no brickworks stands in willow.
  stock(w, 'cheese', 60);
  stock(w, 'brick', 0);
  w.agreements.list = [row(w.agreements.next, 'cheese', 20), row(w.agreements.next + 1, 'brick', 20)];
  const [kept, missed] = w.agreements.list.map((a) => a.id);
  w.agreements.next += 2;
  for (const f of w.carrier.families) f.rule = 'never';
  let keptDay = 0;
  let missedDay = 0;
  let sent = 0;
  for (let d = 0; d <= content.agreements.deadlineDays + 1; d++) {
    toHour(h, 23);
    const a = w.agreements.list.find((x) => x.id === kept);
    const b = w.agreements.list.find((x) => x.id === missed);
    sent = a?.delivered ?? sent;
    if (!keptDay && a?.status === 'kept') keptDay = today(w) - from;
    if (!missedDay && b?.status === 'short') missedDay = today(w) - from;
  }
  return [
    {
      outcome: 'A contract kept',
      target: 'kept by its deadline',
      needs: 'I4D',
      measured: keptDay ? `${sent} of 20 sent, kept on day ${keptDay}` : `${sent} of 20 sent, not kept`,
      ok: keptDay > 0,
    },
    {
      outcome: 'A contract missed',
      target: 'closed short at its deadline',
      needs: 'I4D',
      measured: missedDay ? `closed short on day ${missedDay}` : 'never closed',
      ok: missedDay > 0,
    },
  ];
}

function guestsScene(): SceneRow[] {
  const h = sealedTown();
  const w = h.world;
  w.renown.level = Math.max(3, w.renown.level);
  // The inn goes up by the place that draws most, where it fits.
  const def = content.buildingById.get('inn')!;
  const places = [...placeIndex(w).places].sort((a, b) => b.draw - a.draw || (a.id < b.id ? -1 : 1));
  const spot = places
    .flatMap((p) => near(p.tiles[0]!, 14).map(([x, z]) => [x, z] as const))
    .find(([x, z]) => canPlaceBuilding(worldIndex(w).reader, def, x, z, 0).ok);
  if (!spot) return [guestsRow('no room for an inn', false)];
  const inn = insertBuilding(w, null, def, spot[0], spot[1], 0, 0, { site: false });
  bumpPlaceInputs(w);
  let most = 0;
  let over = 0;
  let stops = 0;
  toSeasonDay(h, 1, 1, 10);
  for (let d = 0; d < DAYS_PER_SEASON; d++) {
    inn.rt!.input[g('cider')] = 40;
    // Just past the guests' planning hour: their stops against the room the residents' plans left.
    toHour(h, content.tourism.planHour);
    const planHour = w.tick;
    while (w.tick < planHour + 2) runTicks(h, 1);
    most = Math.max(most, w.tourism.guests.length);
    const planned = plannedCounts(w);
    const guests = new Map<string, number>();
    for (const guest of w.tourism.guests)
      for (const [place, hour] of guest.stops) {
        const key = `${place}@${hour}`;
        guests.set(key, (guests.get(key) ?? 0) + 1);
      }
    const index = placeIndex(w).places;
    for (const [key, n] of guests) {
      stops += n;
      const cut = key.lastIndexOf('@');
      const p = index.find((x) => x.id === key.slice(0, cut));
      const folk = p ? (planned.get(p.id)?.[Number(key.slice(cut + 1))] ?? 0) : 0;
      if (p && folk + n > p.seats + p.standing) over++;
    }
  }
  return [
    guestsRow(
      `${most} guests at most over a summer, ${stops} stops, ${over} of them past a place's room; ${(w.tourism.season.pennies / 100).toFixed(0)} coins in season`,
      most > 0 && stops > 0 && over === 0,
    ),
  ];
}

const guestsRow = (measured: string, ok: boolean): SceneRow => ({
  outcome: 'Guests on summer evenings',
  target: 'some, none past the room residents leave',
  needs: 'I4E',
  measured,
  ok,
});

/** Tiles within `r` of a tile, nearest ring first. */
function near(tile: number, r: number): [number, number][] {
  const out: [number, number][] = [];
  const x = tile % S;
  const z = Math.floor(tile / S);
  for (let k = 0; k <= r; k++)
    for (let dz = -k; dz <= k; dz++)
      for (let dx = -k; dx <= k; dx++)
        if (
          Math.max(Math.abs(dx), Math.abs(dz)) === k &&
          x + dx > 1 &&
          z + dz > 1 &&
          x + dx < S - 4 &&
          z + dz < S - 4
        )
          out.push([x + dx, z + dz]);
  return out;
}

function oldTownScene(): SceneRow[] {
  const h = sealedTown();
  const w = h.world;
  const look = () => runPatterns(w, createTickCtx(w));
  look();
  const sites = () => w.hearth.sites.filter((s) => s.pattern === 'old-town');
  const site = sites()[0];
  const row = (measured: string, ok: boolean): SceneRow => ({
    outcome: 'Old Town found and broken',
    target: 'found after the era turns, ended by a removal',
    needs: 'I4C',
    measured,
    ok,
  });
  if (!site) return [row('not found', false)];
  const n = site.members.length;
  let gone = 0;
  for (const id of [...site.members]) {
    if (!command(h, [{ t: 'build.remove', ids: [id] }], 0)[0]) continue;
    gone++;
    look();
    if (!sites().some((s) => s.anchor === site.anchor))
      return [row(`found with ${n} buildings, ended when ${gone} went`, true)];
  }
  return [row(`found with ${n} buildings, still there after ${gone} went`, false)];
}

function policiesScene(): SceneRow[] {
  const h = sealedTown();
  const w = h.world;
  const hall = w.buildings.find((b) => b.def === 'town-hall')!;
  const read = (policy: DistrictPolicyId) => {
    if (w.districts.list.length === 0) quarter(h, 1, hall.x, hall.z, 30, policy);
    else send(h, { t: 'district.setPolicy', id: 1, policy });
    // The late shift's answer is worked out once a tick.
    runTicks(h, 1);
    let shops = 0;
    let homes = 0;
    let refused = 0;
    let oldLots = 0;
    for (const lot of w.lots) {
      if (policyDesirability(w, lot) > 0) {
        if (lot.zone === Zone.shops) shops++;
        else homes++;
      }
      if (lot.zone === Zone.crafts && !policyAllows(w, lot, 'baker')) refused++;
      if (growsInEra(w, lot) === 'old') oldLots++;
    }
    let streets = 0;
    for (let i = 0; i < S * S; i++) if (w.map.road[i] && eveningStreetAt(w, i)) streets++;
    return {
      shops,
      homes,
      refused,
      oldLots,
      streets,
      late: w.residents.filter((r) => worksLate(w, r)).length,
    };
  };
  const row = (name: string, target: string, measured: string, ok: boolean): SceneRow => ({
    outcome: `Policy: ${name}`,
    target,
    needs: 'I4C',
    measured,
    ok,
  });
  const market = read('market');
  const mill = read('mill');
  const garden = read('garden');
  const old = read('old-town');
  return [
    row(
      'market',
      'shops sought, streets to stroll',
      `${market.shops} Shops lots lifted, ${market.streets} street tiles to stroll`,
      market.shops > 0 && market.streets > mill.streets,
    ),
    row(
      'mill',
      'hands late',
      `${mill.late} hands work on until seven (${market.late} without)`,
      mill.late > market.late,
    ),
    row(
      'garden',
      'no workshops, homes sought',
      `${garden.refused} Workshops lots refuse, ${garden.homes} homes lots lifted`,
      garden.refused > 0 && garden.homes > 0,
    ),
    row(
      'old town',
      'grows in the Old Age',
      `${old.oldLots} of ${w.lots.length} lots keep the old ways`,
      old.oldLots > 0 && garden.oldLots === 0,
    ),
  ];
}

function restyleScene(): SceneRow[] {
  const h = sealedTown();
  const w = h.world;
  stock(w, 'brick', 200);
  stock(w, 'glass', 80);
  w.economy.treasury = Math.max(w.economy.treasury, 100_000);
  // Round the grown home with the fewest neighbors that still has a few: a day a building.
  const homes = w.buildings.filter((b) => b.stage === 'built' && b.def === 'cottage');
  const around = (b: Building) =>
    homes.filter((o) => Math.max(Math.abs(o.x - b.x), Math.abs(o.z - b.z)) <= 5).length;
  const center = homes.filter((b) => around(b) >= 3).sort((a, b) => around(a) - around(b) || a.id - b.id)[0];
  const row = (measured: string, ok: boolean): SceneRow => ({
    outcome: 'A restyle finishes',
    target: 'every building in the style',
    needs: 'I4C',
    measured,
    ok,
  });
  if (!center) return [row('no cluster of homes to restyle', false)];
  quarter(h, 1, center.x, center.z, 5);
  send(h, { t: 'district.setStyle', id: 1, style: 'terrace', restyle: true }, 1);
  const from = today(w);
  for (let d = 0; d < 14; d++) {
    toHour(h, 23);
    if (!w.districts.list[0]?.restyle) break;
  }
  const done = w.buildings.filter((b) => b.restyled).length;
  const over = !w.districts.list[0]?.restyle;
  return [
    row(`${done} buildings in ${today(w) - from} days${over ? '' : ', still under way'}`, over && done > 0),
  ];
}

/** The eight ways the wind blows. */
const WIND: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

function smokeScene(): SceneRow[] {
  const w = sealedTown().world;
  const row = (measured: string, ok: boolean): SceneRow => ({
    outcome: "A place under an engine's smoke",
    target: 'draws less',
    needs: 'I4B',
    measured,
    ok,
  });
  const reader = worldIndex(w).reader;
  const def = content.buildingById.get('steam-mill')!;
  const smokeOver = (tiles: readonly number[]) =>
    tiles.reduce((n, t) => n + smokeAt(w, t % S, Math.floor(t / S)), 0) / tiles.length;
  /** An engine at (x, z), its smoke as `burned` coal leaves it, while `read` looks. */
  const withEngine = <T>(x: number, z: number, burned: number, read: () => T): T => {
    const engine = insertBuilding(w, null, def, x, z, 0, 0, { site: false });
    engine.rt!.burned = burned;
    settleSmoke(w, null);
    const seen = read();
    w.buildings = w.buildings.filter((b) => b.id !== engine.id);
    w.tick += 1;
    return seen;
  };
  // The worst an engine could be put for a place: over every place with charm left to lose, the spot a
  // few tiles upwind whose smoke lies thickest on it (the road to it is not the question here).
  let worst = { id: '', x: 0, z: 0, smoke: 0 };
  for (const p of placeIndex(w).places) {
    if (p.parts.charm >= content.places.charmCap || p.parts.charm === 0) continue;
    for (const [dx, dz] of WIND) {
      for (let n = 3; n <= 6; n++) {
        const x = (p.tile % S) + dx * n;
        const z = Math.floor(p.tile / S) + dz * n;
        const at = canPlaceBuilding(reader, def, x, z, 0);
        if (!at.ok && at.reason !== 'NEEDS_ROAD') continue;
        const smoke = withEngine(x, z, content.steam.coalPerDay, () => smokeOver(p.tiles));
        if (smoke > worst.smoke) worst = { id: p.id, x, z, smoke };
      }
    }
  }
  if (worst.smoke === 0) return [row('no place an engine fits upwind of', false)];
  const draw = (burned: number) =>
    withEngine(worst.x, worst.z, burned, () => {
      bumpPlaceInputs(w);
      markChunks(w, [0, 0, S - 1, S - 1]);
      recomputeDirty(w, null);
      return placeIndex(w).places.find((q) => q.id === worst.id)?.draw ?? 0;
    });
  const cold = draw(0);
  const lit = draw(content.steam.coalPerDay);
  return [row(`${worst.id}: draw ${cold} with the engine cold, ${lit} under its smoke`, lit < cold)];
}

/** One trial played from the claim to the morning after its raid. */
function trialRun(prepared: boolean): {
  h: Hamlet;
  status: string;
  stolen: number;
  lost: string;
  eras: number;
} {
  const h = grownVillage();
  const w = h.world;
  const era = w.era.now;
  w.charter.charter = 'town';
  w.charter.ready = true;
  for (const r of w.residents) r.bond = Math.max(r.bond, 5);
  if (prepared) send(h, { t: 'watch.setTarget', size: 6 });
  else {
    const guards = new Set(['watch-house', 'watchtower', 'gate', 'palisade']);
    const ids = w.buildings.filter((b) => guards.has(b.def)).map((b) => b.id);
    for (const id of ids) command(h, [{ t: 'build.remove', ids: [id] }]);
    w.decor = w.decor.filter((d) => content.decorById.get(d.def)?.supply?.kind !== 'nightly');
    w.watch.members = [];
    w.watch.target = 0;
    w.watch.posture = [];
  }
  send(h, { t: 'charter.claim' });
  const season = w.trial?.season ?? 0;
  toSeasonDay(h, season, 5, 10);
  if (prepared) {
    const guards = raidTargets(w).map((b) => {
      const t = frontOf(b);
      return [t % S, Math.floor(t / S)] as [number, number];
    });
    command(h, [{ t: 'watch.setPosture', guards }]);
    // A watchtower by each door it can stand at, and the town turned out: what a careful pair does.
    const tower = content.buildingById.get('watchtower')!;
    for (const [x, z] of guards) {
      const spot = near(z * S + x, 3).find(
        ([tx, tz]) => canPlaceBuilding(worldIndex(w).reader, tower, tx, tz, 0).ok,
      );
      if (spot) insertBuilding(w, null, tower, spot[0], spot[1], 0, 0, { site: false });
    }
    command(h, [{ t: 'turnOut.call', kind: 'raid' }]);
  }
  toHour(h, 18);
  if (prepared) command(h, [{ t: 'watch.ringBell' }, { t: 'watch.lightLanterns' }]);
  toHour(h, 7);
  const raid = w.threats.history[w.threats.history.length - 1];
  return {
    h,
    status: w.trial?.kind === 'raid' ? w.trial.status : 'no trial',
    stolen: raid?.stolen ?? 0,
    lost: w.charter.rank === 'town' ? 'no rank lost' : `the rank fell to ${w.charter.rank}`,
    eras: w.era.now === era ? 0 : 1,
  };
}

function trialScene(): SceneRow[] {
  const ready = trialRun(true);
  const bare = trialRun(false);
  // The failed trial comes round again with the next season.
  const w = bare.h.world;
  const failed = bare.status === 'failed';
  const next = ((w.trial?.season ?? 0) + 1) % 4;
  toSeasonDay(bare.h, next, 1, 3);
  const again = w.trial?.status === 'upcoming' || w.trial?.status === 'running';
  const row = (outcome: string, target: string, measured: string, ok: boolean): SceneRow => ({
    outcome,
    target,
    needs: 'I4A',
    measured,
    ok,
  });
  return [
    row(
      'The trial, prepared',
      'weathered, the era turns once',
      `${ready.status}, ${ready.stolen} goods lost, the era turned ${ready.eras} time${ready.eras === 1 ? '' : 's'}`,
      ready.status === 'passed' && ready.eras === 1,
    ),
    row(
      'The trial, unprepared',
      "failed, back next season, only the raid's goods lost",
      `${bare.status}, ${bare.stolen} goods lost, ${bare.lost}, ${again ? 'back' : 'not back'} next season`,
      failed && again && w.charter.rank === 'town',
    ),
  ];
}

/** Every scene, sorted by id: one sorted line each. */
export const TOWN_SCENES: readonly { id: string; run: () => SceneRow[] }[] = [
  { id: 'contracts', run: contractsScene },
  { id: 'guests', run: guestsScene },
  { id: 'old-town', run: oldTownScene },
  { id: 'policies', run: policiesScene },
  { id: 'restyle', run: restyleScene },
  { id: 'smoke', run: smokeScene },
  { id: 'trial', run: trialScene },
];

/** A scene's rows; one that throws reads as a miss with its reason, so the rest of the table still prints. */
export function playScene(scene: (typeof TOWN_SCENES)[number]): SceneRow[] {
  try {
    return scene.run();
  } catch (e) {
    return [{ outcome: `Scene ${scene.id}`, target: 'plays', needs: 'I4H', measured: String(e), ok: false }];
  }
}
