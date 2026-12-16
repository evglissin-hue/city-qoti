// The bank's views (P12F: water meadows; docs/build/cycle-p12-one-valley.md): the shelter per chunk
// for the Floodplain overlay, the buildings a coming flood would reach for its alert, a building's
// bank for its card, and the edition's word after the water. Pure reads of saved state and the
// derived shelter (systems/weather/shelter.ts); nothing here writes.
import { content, type ShelterKind } from '@qoti/content';
import type {
  Building,
  BuildingBankView,
  EditionLine,
  FloodExposedView,
  ShelterView,
  WeatherEvent,
  WorldState,
} from '../contracts';
import { Flags } from '../map/layers';
import { findById } from '../state/entities';
import { listJoin } from '../systems/chronicle/text';
import { dayIndex } from '../systems/economy/time';
import {
  chunkGuards,
  chunkShelter,
  floodChunk,
  floodChunks,
  reedsWanted,
  SHELTER_FULL,
} from '../systems/weather/shelter';
import { latestFlood } from '../systems/weather/silt';
import { sparedBy } from '../systems/weather/spared';

/**
 * A building as the edition calls it ("the sawmill", "the Underbank bakery"): `outletName` in
 * view/gaps.ts, said again here because view/seasons imports this file and view/gaps would pull the
 * whole gaps graph into it.
 */
function outletName(state: WorldState, b: Building): string {
  const def = content.buildingById.get(b.def);
  const what = (
    (b.trade ? content.tradeById.get(b.trade)?.name : undefined) ??
    def?.name ??
    b.def
  ).toLowerCase();
  const keeper = b.keeperId ? findById(state.residents, b.keeperId) : undefined;
  return keeper ? `the ${keeper.family} ${what}` : `the ${what}`;
}

/** The shelter of every chunk with floodplain in it, sorted by chunk. */
export function shelterView(state: WorldState): ShelterView {
  return { chunks: floodChunks(state).map((c) => [c, chunkShelter(state, c)]) };
}

/** Goods a building holds, its store and its output together: how "rich" it is for the forecast. */
function held(b: Building): number {
  let n = 0;
  for (const store of [b.rt?.store, b.rt?.output]) for (const q of store ?? []) n += q;
  return n;
}

/** Richest first, then by id. */
function byRichest(a: Building, b: Building): number {
  return held(b) - held(a) || a.id - b.id;
}

/**
 * The buildings on the floodplain this flood would reach: neither sandbagged nor sheltered, richest
 * in stored goods first. The same buildings the flood itself would hit (it asks `sparedBy` too).
 */
export function floodExposed(state: WorldState, v: WeatherEvent): FloodExposedView[] {
  const out: Building[] = [];
  for (const b of state.buildings) {
    if (!b.rt || floodChunk(state, b) < 0) continue;
    if (sparedBy(state, b, v)) continue;
    out.push(b);
  }
  return out.sort(byRichest).map((b) => {
    const shelter = chunkShelter(state, floodChunk(state, b));
    return { id: b.id, name: outletName(state, b), shelter, reeds: Math.max(1, reedsWanted(shelter)) };
  });
}

/** The flood still to come (forecast or not), else the one running, else the latest. */
function floodFor(state: WorldState): WeatherEvent {
  let next: WeatherEvent | undefined;
  for (const v of state.weather.events) {
    if (v.event !== 'flood' || v.end <= state.tick) continue;
    if (!next || v.start < next.start) next = v;
  }
  return (
    next ??
    latestFlood(state) ?? {
      id: 0,
      event: 'flood',
      start: state.tick,
      end: state.tick,
      forecastTick: state.tick,
    }
  );
}

/** A building's bank for its card, or nothing off the floodplain. */
export function bankDetail(state: WorldState, b: Building): { bank?: BuildingBankView } {
  const c = floodChunk(state, b);
  if (c < 0) return {};
  const shelter = chunkShelter(state, c);
  return {
    bank: {
      shelter,
      spared: sparedBy(state, b, floodFor(state)),
      guards: chunkGuards(state, c),
      reeds: reedsWanted(shelter),
    },
  };
}

/** What held the water, by the bank's largest share. */
const HELD: Readonly<Record<ShelterKind, string>> = {
  reeds: 'The reeds held.',
  hedge: 'The hedges held.',
  pond: 'The ponds took the water.',
  tree: 'The trees held.',
};

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The buildings' names, each once, in the list's order. */
function namesOf(list: readonly Building[], state: WorldState): string[] {
  return [...new Set(list.map((b) => outletName(state, b)))];
}

/** Up to two names, then a count: "the sawmill", "the sawmill and the bakery", "the sawmill, the bakery and 2 more". */
function names(all: readonly string[]): string {
  if (all.length <= 2) return listJoin(all);
  return `${all.slice(0, 2).join(', ')} and ${all.length - 2} more`;
}

/**
 * The edition's word after the water, on the evening of a flood's first day: what the bank kept dry,
 * then what stood in the water and the silt it left. Empty on any other evening.
 */
export function floodEditionLines(state: WorldState, day: number): EditionLine[] {
  const v = latestFlood(state);
  if (!v || dayIndex(v.start) !== day) return [];
  const hit: Building[] = [];
  const kept: Building[] = [];
  let fields = false;
  for (const b of state.buildings) {
    if (!b.rt) continue;
    const c = floodChunk(state, b);
    if (c < 0) continue;
    if (b.rt.flooded === v.end) hit.push(b);
    else if (chunkShelter(state, c) >= SHELTER_FULL) kept.push(b);
  }
  const m = state.map;
  for (let i = 0; i < m.fieldOwner.length && !fields; i++) {
    if (m.fieldOwner[i] && m.flags[i]! & Flags.floodplain) fields = true;
  }
  const lines: EditionLine[] = [];
  if (kept.length > 0) {
    kept.sort(byRichest);
    const top = kept[0]!;
    const guard = chunkGuards(state, floodChunk(state, top))[0]?.[0] ?? 'reeds';
    const who = namesOf(kept, state);
    lines.push({
      text: `${HELD[guard]} ${capital(names(who))} ${who.length === 1 ? 'is' : 'are'} dry and smug about it.`,
      seats: [],
      refs: [`building:${top.id}`],
    });
  }
  if (hit.length > 0) {
    hit.sort(byRichest);
    const after = fields
      ? 'It left silt on the lower fields, which will not complain.'
      : 'It will dry out. The smell will take longer.';
    lines.push({
      text: `The water stood in ${names(namesOf(hit, state))}. ${after}`,
      seats: [],
      refs: [`building:${hit[0]!.id}`],
    });
  } else if (fields) {
    lines.push({
      text: 'The river came up over the lower fields and left silt behind. They will not complain.',
      seats: [],
      refs: [],
    });
  }
  return lines;
}
