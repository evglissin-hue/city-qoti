// Save version 13 to 14 (the Town, I4 wave one; docs/spec/21-networking-and-saves.md, Version
// changes). Frozen: it must turn a version 13 save into exactly what I4.0's version 14 holds, whatever
// later cycles change in the systems or the content, so it reads no system code and no content and
// keeps its own small tables. Idempotent: an array already long enough, a row already there or a slice
// already present is left alone.
//
// What it does:
// - per-good arrays grow by the three goods I4.0 appends (coal, glass, tea): zeros, -1 for a
//   household's sightings, the base price for prices, 1000 for a neighbor's drift and impact;
// - Port Amberly's trade row joins the neighbors, after the others (its content index seeds its drift);
// - the three innovations (glassworks, printing press, steam engine) get their locked rows, in
//   sorted place;
// - every money array gains the `forfeits` slot (a short trade contract's fee);
// - the `district` map layer, all zeros;
// - the era (the Old Age since founding), no districts, no trade contracts, no guests;
// - `charter.sealed` from a weathered trial (the Village's First Winter), so the record survives the
//   Town's trial taking the one trial slot.
import { MAP_SIZE } from '../constants';
import { bytesToBase64 } from './base64';
import type { SaveObject } from './version';

/** Goods in a version 13 save, and in I4.0's list. */
const V13_GOODS = 25;
const V14_GOODS = 28;
/** Coal, glass and tea's base prices, in pennies (I4.0's content). */
const NEW_BASE_PRICES = [150, 500, 500];
/** Ledger categories in a version 13 save, and with `forfeits`. */
const V13_CATEGORIES = 22;
const V14_CATEGORIES = 23;
/** The neighbor I4.0 appends. */
const PORT_AMBERLY = 'port-amberly';
/** The innovations I4.0 adds (ids sort the rows). */
const NEW_INNOVATIONS = ['glassworks', 'printing-press', 'steam-engine'];

type Obj = Record<string, unknown>;

/** The base price of good index `g` past the twenty-five. */
function price(g: number): number {
  return NEW_BASE_PRICES[g - V13_GOODS] ?? 0;
}

/** Pads a per-good array to V14_GOODS in place; anything else is left alone. */
function pad(v: unknown, fill: (g: number) => number): void {
  if (!Array.isArray(v)) return;
  if (v.length < V13_GOODS || v.length >= V14_GOODS) return;
  while (v.length < V14_GOODS) v.push(fill(v.length));
}

/** Pads a money array (by ledger category) to V14_CATEGORIES in place. */
function padMoney(v: unknown): void {
  if (!Array.isArray(v)) return;
  if (v.length < V13_CATEGORIES || v.length >= V14_CATEGORIES) return;
  while (v.length < V14_CATEGORIES) v.push(0);
}

const zero = (): number => 0;
const thousand = (): number => 1000;

/** A deep copy of a JSON value (a save is JSON). */
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function migrate13to14(save: SaveObject): SaveObject {
  // Buildings: their per-good buffers.
  const buildings = clone(save.buildings) as Obj[];
  for (const b of buildings) {
    const rt = b.rt as Obj | undefined;
    if (!rt) continue;
    for (const k of [
      'input',
      'output',
      'store',
      'reservedIn',
      'reservedOut',
      'producedToday',
      'upgrade',
      'moduleWork',
    ])
      pad(rt[k], zero);
    const c = rt.construction as Obj | null | undefined;
    if (c) {
      pad(c.needs, zero);
      pad(c.delivered, zero);
    }
  }

  // Households: pantries and sightings.
  const households = clone(save.households) as Obj[];
  for (const h of households) {
    pad(h.pantry, zero);
    pad(h.seen, () => -1);
  }

  // The books: goods and the money's new slot.
  const economy = clone(save.economy) as Obj;
  for (const k of ['today', 'yesterday', 'season', 'lastSeason']) {
    const period = economy[k] as Obj | null | undefined;
    if (!period) continue;
    pad(period.produced, zero);
    pad(period.consumed, zero);
    padMoney(period.money);
  }
  for (const day of (economy.stockHistory as unknown[] | undefined) ?? []) pad(day, zero);
  pad(economy.everProduced, zero);

  // Prices, levers, the neighbors (Port Amberly's row last), the carrier.
  const market = clone(save.market) as Obj;
  pad(market.prices, price);
  for (const k of ['demand', 'demandToday', 'cover', 'bought', 'boughtToday']) pad(market[k], zero);
  for (const day of (market.history as unknown[] | undefined) ?? []) pad(day, price);
  const levers = clone(save.levers) as Obj;
  pad(levers.priceCaps, zero);
  pad(levers.subsidies, zero);
  const trade = clone(save.trade) as Obj;
  const neighbors = (trade.neighbors as Obj[] | undefined) ?? [];
  for (const nb of neighbors) {
    pad(nb.drift, thousand);
    pad(nb.impact, thousand);
  }
  if (!neighbors.some((nb) => nb.id === PORT_AMBERLY)) {
    neighbors.push({
      id: PORT_AMBERLY,
      drift: new Array<number>(V14_GOODS).fill(1000),
      impact: new Array<number>(V14_GOODS).fill(1000),
    });
  }
  trade.neighbors = neighbors;
  const carrier = clone(save.carrier) as Obj;
  for (const day of (carrier.bought as unknown[] | undefined) ?? []) pad(day, zero);
  for (const day of (carrier.sold as unknown[] | undefined) ?? []) pad(day, zero);
  pad(carrier.shipped, zero);

  // What places drew and bought, by good.
  const supplies = clone(save.supplies) as Obj;
  for (const night of (supplies.drawn as unknown[] | undefined) ?? []) pad(night, zero);
  const carried = supplies.carried as Obj | undefined;
  if (carried) pad(carried.units, zero);
  const places = clone(save.places) as Obj[];
  for (const p of places) {
    pad(p.customers, zero);
    const evenings = p.goodEvenings as Obj | undefined;
    if (evenings) pad(evenings.n, zero);
  }

  // The new innovations, locked, in sorted place.
  const innovations = clone(save.innovations) as Obj[];
  for (const id of NEW_INNOVATIONS) {
    if (innovations.some((i) => i.id === id)) continue;
    innovations.push({ id, progress: 0, counter: 0, unlockedTick: -1 });
  }
  innovations.sort((a, b) =>
    (a.id as string) < (b.id as string) ? -1 : (a.id as string) > (b.id as string) ? 1 : 0,
  );

  // The Charters sealed so far: a weathered trial in the one slot.
  const charter = clone(save.charter) as Obj;
  const trial = save.trial as Obj | null | undefined;
  if (!Array.isArray(charter.sealed) && trial && trial.status === 'passed')
    charter.sealed = [trial.charter as string];

  // The district layer, all zeros.
  const map = { ...(save.map as Record<string, string>) };
  if (typeof map.district !== 'string') map.district = bytesToBase64(new Uint8Array(MAP_SIZE * MAP_SIZE));

  return {
    ...save,
    saveVersion: 14,
    buildings,
    households,
    economy,
    market,
    levers,
    trade,
    carrier,
    supplies,
    places,
    innovations,
    charter,
    map,
    era: save.era ?? { now: 'old', since: 0 },
    districts: save.districts ?? { list: [] },
    agreements: save.agreements ?? { list: [], next: 1, kept: 0, short: 0 },
    tourism: save.tourism ?? { guests: [], next: 1, season: { guests: 0, pennies: 0 } },
  };
}
