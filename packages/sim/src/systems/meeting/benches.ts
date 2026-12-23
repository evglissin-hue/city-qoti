// The bench of the season (docs/spec/23-two-at-the-table.md, 5). Where the town has settled that a bench
// goes where two people ask, one goes up on the second morning of every season after: half way between the
// doors of two friends who live apart, beside the nearest road and facing it. The first is for the one who
// asked at the meeting, and whoever they had in mind for the other end of it. It is a real bench: folk sit
// on it, the players may move it or take it away, and it cost the town nothing but the upkeep it agreed to.
import { content, MEETING, meetingWords } from '@qoti/content';
import { DECOR_CAP, MAP_SIZE, TILE_FP } from '../../constants';
import type { Decor, EntityId, Resident, SettledCustom, TickCtx, WorldState } from '../../contracts';
import { roll, rollOrder } from '../../rng/roll';
import { canPlaceDecor } from '../../rules/decor';
import { findById } from '../../state/entities';
import { shownName } from '../../state/evenings';
import { worldIndex } from '../../state/worldIndex';
import { decorView } from '../../view';
import { residentName } from '../../view/hamlet';
import { chronicle } from '../chronicle/api';
import { markCharmDirty, markCharmSoon } from '../hearth/charm/dirty';
import { bumpPlaceInputs } from '../places/inputs';
import { streetTiles } from '../places/streets';
import { dayOfSeason, seasonIndex } from './rules';
import { doorOfResident, readTown, type Town } from './town';
import { fillWords } from './words';

const S = MAP_SIZE;

/** Which way a bench faces, by the road beside it, in the 64ths of a turn decor is turned by. */
const FACING: readonly (readonly [dx: number, dz: number, rot: number])[] = [
  [0, 1, 0],
  [-1, 0, 16],
  [0, -1, 32],
  [1, 0, 48],
];

/** Friends who would have to go out to sit together, each pair once, in id order. */
function pairsApart(t: Town): [Resident, Resident][] {
  const byId = new Map(t.people.map((r) => [r.id, r]));
  const out: [Resident, Resident][] = [];
  for (const a of t.people)
    for (const f of a.friends) {
      const b = byId.get(f.id);
      if (!b || b.id < a.id || f.level < 1 || a.householdId === b.householdId) continue;
      if (doorOfResident(t, a) >= 0 && doorOfResident(t, b) >= 0) out.push([a, b]);
    }
  return out;
}

/** Whoever asked at the meeting and the friend they are closest to, or null once either has gone. */
function askedFirst(by: EntityId, pairs: readonly [Resident, Resident][]): [Resident, Resident] | null {
  let best: [Resident, Resident] | null = null;
  let most = -1;
  for (const [a, b] of pairs) {
    if (a.id !== by && b.id !== by) continue;
    const other = a.id === by ? b : a;
    const one = a.id === by ? a : b;
    const points = one.friends.find((f) => f.id === other.id)?.points ?? 0;
    if (points <= most) continue;
    most = points;
    best = [one, other];
  }
  return best;
}

interface Place {
  fx: number;
  fz: number;
  rot: number;
  /** The road tile it faces. */
  road: number;
}

/** The nearest place for it to a point: open ground that is nobody's plot, beside a road, off the doorsteps. */
function placeNear(state: WorldState, cx: number, cz: number): Place | null {
  const { reader } = worldIndex(state);
  const def = content.decorById.get('bench')!;
  const { within } = MEETING.bench;
  let best: Place | null = null;
  let least = Infinity;
  for (let z = Math.max(1, cz - within); z <= Math.min(S - 2, cz + within); z++)
    for (let x = Math.max(1, cx - within); x <= Math.min(S - 2, cx + within); x++) {
      const k = Math.abs(x - cx) + Math.abs(z - cz);
      if (k >= least || reader.road(x, z) !== 0) continue;
      if (state.map.lot[z * S + x] !== 0 || state.map.fieldOwner[z * S + x] !== 0) continue;
      const way = FACING.find(([dx, dz]) => reader.road(x + dx, z + dz) !== 0);
      if (!way) continue;
      const [dx, dz, rot] = way;
      const fx = x * TILE_FP + TILE_FP / 2 + (dx * TILE_FP) / 4;
      const fz = z * TILE_FP + TILE_FP / 2 + (dz * TILE_FP) / 4;
      if (!canPlaceDecor(reader, def, fx, fz, rot).ok) continue;
      // Two people who can see an empty bench from here did not ask for this one.
      const near = reader.decorNear(fx, fz, TILE_FP * 3);
      if (near.some((d) => content.decorById.get(d.def)?.tags.includes('bench'))) continue;
      least = k;
      best = { fx, fz, rot, road: (z + dz) * S + x + dx };
    }
  return best;
}

/** "on Mill Lane", or half way between their doors where the lane has no name. */
function whereabouts(state: WorldState, road: number): string {
  for (const street of state.streets)
    if (streetTiles(state, street).includes(road)) return `on ${shownName(street)}`;
  return 'half way between their doors';
}

/** Puts the season's bench up, when the town has settled on it and two people have asked. */
export function benchOfTheSeason(state: WorldState, ctx: TickCtx, day: number): void {
  const row = state.meeting.settled.find((c) => c.id === 'bench-where-two-ask');
  if (!row || dayOfSeason(day) !== MEETING.bench.day || state.decor.length >= DECOR_CAP) return;
  const season = seasonIndex(day);
  const t = readTown(state);
  const pairs = pairsApart(t);
  const first = season === seasonIndex(row.day) + 1 ? askedFirst(row.people[0], pairs) : null;
  const asked = rollOrder(state, 'bench', pairs, season);
  for (const [a, b] of first ? [first, ...asked] : asked.slice(0, 12)) {
    const from = doorOfResident(t, a);
    const to = doorOfResident(t, b);
    const cx = Math.floor(((from % S) + (to % S)) / 2);
    const cz = Math.floor((Math.floor(from / S) + Math.floor(to / S)) / 2);
    const at = placeNear(state, cx, cz);
    if (at) return standBench(state, ctx, row, a, b, at, season);
  }
}

function standBench(
  state: WorldState,
  ctx: TickCtx,
  row: SettledCustom,
  a: Resident,
  b: Resident,
  at: Place,
  season: number,
): void {
  const d: Decor = {
    id: state.nextId++,
    def: 'bench',
    fx: at.fx,
    fz: at.fz,
    rot: at.rot,
    builtBy: row.seats[0]!,
  };
  const x = Math.floor(at.fx / TILE_FP);
  const z = Math.floor(at.fz / TILE_FP);
  state.decor.push(d);
  bumpPlaceInputs(state);
  worldIndex(state).decorGrid.add(d);
  ctx.events.push({ e: 'decor.added', d: decorView(d) });
  markCharmDirty(state, [x - 1, z - 1, x + 1, z + 1]);
  markCharmSoon(state);
  const words: [string, string][] = [
    ['who', residentName(a)],
    ['other', residentName(b)],
    ['where', whereabouts(state, at.road)],
  ];
  const list = meetingWords.bench;
  ctx.events.push({
    e: 'notify',
    kind: 'meeting',
    text: fillWords(list[roll(state, 'bench-says', list.length, season)]!, words),
    at: [x, z],
  });
  chronicle(state, ctx, 'bench-asked-for', {
    text: words,
    refs: [a.id, b.id].filter((id) => findById(state.residents, id) !== undefined),
    variant: roll(state, 'chronicle-bench', 97, season),
  });
}
