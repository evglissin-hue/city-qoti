// The bank's shelter (P12F: water meadows; docs/build/cycle-p12-one-valley.md). Reeds, ponds, hedges
// and trees on the floodplain keep a flood off the buildings among them.
//
// Shelter is counted per chunk (the habitats' 16 x 16 chunks) from what stands on the bank: a tile on
// the floodplain, or next to one (its edge, so reeds in the shallows and a hedge along the rim count).
// Each decor piece on a bank tile scores for the chunk of its tile by its tags, and each pond tile on
// the bank by its water, at content's `floodShelter` points; the sum is capped at `full` (100). A
// building belongs to the chunk of its footprint's first floodplain tile in row order, and at full
// shelter the flood spares it.
//
// Derived, never saved: a pure function of the map's flags and water and of the decor, memoized by
// tick, turn and the place inputs' counter (which every decor writer bumps), so a seat that joins
// later reads the same.
import { floodShelter, content, type ShelterKind } from '@qoti/content';
import { CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, TILE_FP } from '../../constants';
import type { Building, WeatherEvent, WorldState } from '../../contracts';
import { Flags, Water } from '../../map/layers';
import { footprintSize } from '../../rules/footprint';
import { placeInputsVersion } from '../places/inputs';

const S = MAP_SIZE;
const CHUNKS = CHUNKS_PER_SIDE * CHUNKS_PER_SIDE;

/** A chunk at this much shelter loses nothing to a flood _(tune: content `floodShelter.full`)_. */
export const SHELTER_FULL = floodShelter.full;

/** The kinds, in content's order: the index of each count in a chunk's guards. */
export const SHELTER_KINDS: readonly ShelterKind[] = [...new Set(floodShelter.sources.map((s) => s.kind))];
const K = SHELTER_KINDS.length;

type Pts = [kind: number, points: number][];

const WATER_BY_NAME: ReadonlyMap<string, number> = new Map([
  ['pond', Water.pond],
  ['river', Water.river],
  ['riverDeep', Water.riverDeep],
  ['canal', Water.canal],
]);

/** Points per decor def and per water kind. */
const decorPts = new Map<string, Pts>();
const waterPts: Pts[] = Array.from({ length: 8 }, () => []);
for (const src of floodShelter.sources) {
  const k = SHELTER_KINDS.indexOf(src.kind);
  if (src.from === 'decor') {
    for (const d of content.decor) {
      if (!d.tags.includes(src.ref)) continue;
      const list = decorPts.get(d.id) ?? [];
      list.push([k, src.points]);
      decorPts.set(d.id, list);
    }
  } else {
    const w = WATER_BY_NAME.get(src.ref);
    if (w !== undefined) waterPts[w]!.push([k, src.points]);
  }
}

/** The most points one piece gives: what "reed beds more" counts in. */
export const BEST_PIECE = Math.max(1, ...floodShelter.sources.map((s) => s.points));

interface Memo {
  tick: number;
  turn: number;
  place: number;
  /** Shelter per chunk, capped at SHELTER_FULL. */
  shelter: Uint8Array;
  /** Pieces (pond tiles) per chunk and kind, index chunk * K + kind. */
  counts: Uint16Array;
}

const memos = new WeakMap<WorldState, Memo>();
const bank = new Uint8Array(S * S);
const sums = new Int32Array(CHUNKS);

function chunkOf(x: number, z: number): number {
  return Math.floor(z / CHUNK_SIZE) * CHUNKS_PER_SIDE + Math.floor(x / CHUNK_SIZE);
}

/** Marks the floodplain and the tiles next to it (8 neighbors). */
function markBank(flags: Uint8Array): void {
  bank.fill(0);
  for (let z = 0; z < S; z++) {
    for (let x = 0; x < S; x++) {
      if (!(flags[z * S + x]! & Flags.floodplain)) continue;
      for (let tz = Math.max(0, z - 1); tz <= Math.min(S - 1, z + 1); tz++)
        for (let tx = Math.max(0, x - 1); tx <= Math.min(S - 1, x + 1); tx++) bank[tz * S + tx] = 1;
    }
  }
}

function addPts(m: Memo, c: number, pts: Pts | undefined): void {
  if (!pts) return;
  for (const [k, p] of pts) {
    sums[c]! += p;
    m.counts[c * K + k]! += 1;
  }
}

function compute(state: WorldState, m: Memo): void {
  const map = state.map;
  markBank(map.flags);
  sums.fill(0);
  m.counts.fill(0);
  for (let i = 0; i < S * S; i++) {
    if (!bank[i]) continue;
    const w = map.water[i]!;
    if (!w) continue;
    const x = i % S;
    addPts(m, chunkOf(x, (i - x) / S), waterPts[w]);
  }
  for (const d of state.decor) {
    const pts = decorPts.get(d.def);
    if (!pts) continue;
    const x = Math.floor(d.fx / TILE_FP);
    const z = Math.floor(d.fz / TILE_FP);
    if (x < 0 || z < 0 || x >= S || z >= S || !bank[z * S + x]) continue;
    addPts(m, chunkOf(x, z), pts);
  }
  for (let c = 0; c < CHUNKS; c++) m.shelter[c] = Math.min(SHELTER_FULL, sums[c]!);
}

function memo(state: WorldState): Memo {
  let m = memos.get(state);
  if (!m) {
    m = {
      tick: -1,
      turn: -1,
      place: -1,
      shelter: new Uint8Array(CHUNKS),
      counts: new Uint16Array(CHUNKS * K),
    };
    memos.set(state, m);
  }
  const place = placeInputsVersion(state);
  if (m.tick !== state.tick || m.turn !== state.lastTurn || m.place !== place) {
    compute(state, m);
    m.tick = state.tick;
    m.turn = state.lastTurn;
    m.place = place;
  }
  return m;
}

/**
 * Drops the reading, for a caller that changed the decor or the water without a turn or the place
 * counter (tests that build the bank by hand) and reads again in the same tick.
 */
export function invalidateShelter(state: WorldState): void {
  const m = memos.get(state);
  if (m) m.tick = -1;
}

/** Shelter per chunk (index chunk), 0 to SHELTER_FULL. Read only; do not keep it past the tick. */
export function shelterChunks(state: WorldState): Uint8Array {
  return memo(state).shelter;
}

/** A chunk's shelter, 0 to SHELTER_FULL. */
export function chunkShelter(state: WorldState, c: number): number {
  return c < 0 ? 0 : (memo(state).shelter[c] ?? 0);
}

/** What shelters a chunk: [kind, pieces or pond tiles], most points first (ties in kind order), none at 0. */
export function chunkGuards(state: WorldState, c: number): [kind: ShelterKind, n: number][] {
  if (c < 0) return [];
  const counts = memo(state).counts;
  const out: [ShelterKind, number, number][] = [];
  for (let k = 0; k < K; k++) {
    const n = counts[c * K + k]!;
    if (n <= 0) continue;
    const kind = SHELTER_KINDS[k]!;
    const pts = floodShelter.sources.find((s) => s.kind === kind)?.points ?? 0;
    out.push([kind, n, n * pts]);
  }
  out.sort((a, b) => b[2] - a[2] || SHELTER_KINDS.indexOf(a[0]) - SHELTER_KINDS.indexOf(b[0]));
  return out.map(([kind, n]) => [kind, n]);
}

/** Every chunk with floodplain in it, sorted (from the flags; the same for the valley's life). */
export function floodChunks(state: WorldState): number[] {
  const seen = new Uint8Array(CHUNKS);
  const flags = state.map.flags;
  for (let i = 0; i < S * S; i++) {
    if (!(flags[i]! & Flags.floodplain)) continue;
    const x = i % S;
    seen[chunkOf(x, (i - x) / S)] = 1;
  }
  const out: number[] = [];
  for (let c = 0; c < CHUNKS; c++) if (seen[c]) out.push(c);
  return out;
}

/** The chunk of the building's first floodplain tile in row order, or -1 when it stands on none. */
export function floodChunk(state: WorldState, b: Pick<Building, 'def' | 'x' | 'z' | 'rot'>): number {
  const def = content.buildingById.get(b.def);
  if (!def) return -1;
  const [w, d] = footprintSize(def, b.rot);
  const flags = state.map.flags;
  for (let z = b.z; z < b.z + d; z++) {
    for (let x = b.x; x < b.x + w; x++) {
      if (x < 0 || z < 0 || x >= S || z >= S) continue;
      if (flags[z * S + x]! & Flags.floodplain) return chunkOf(x, z);
    }
  }
  return -1;
}

/** The shelter about a building on the floodplain (its chunk's), 0 off it. */
export function shelterOf(state: WorldState, b: Pick<Building, 'def' | 'x' | 'z' | 'rot'>): number {
  return chunkShelter(state, floodChunk(state, b));
}

/** Reed beds more that would bring a shelter reading to full, 0 when it is full. */
export function reedsWanted(shelter: number): number {
  const short = SHELTER_FULL - shelter;
  return short <= 0 ? 0 : Math.ceil(short / BEST_PIECE);
}

/** True when the floodplain about the building is sheltered enough for the flood to spare it. */
export function sheltered(state: WorldState, b: Building, _v: WeatherEvent): boolean {
  const c = floodChunk(state, b);
  return c >= 0 && chunkShelter(state, c) >= SHELTER_FULL;
}
