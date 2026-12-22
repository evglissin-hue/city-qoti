// Debug only (`?debug&fixture=grown&town=<spec>`): the grown village raised to a point of the Town's
// story, for the e2e and for shots. The state is written here, in the page, before the valley is
// saved; nothing in a real valley takes this road. Specs, with options after commas
// (`town=claimed,offer,stopped`):
//   posted        the Village sealed by its First Winter and the Town Charter on the board
//   claimed       the Town claimed, its trial (the gang at dusk on day 5) a season ahead
//   running       the trial's season is this one (the day is the fixture's own)
//   sealed        the Town sealed today: the Age of Steam begun, the Chronicle's lines written
//   ,offer        a neighbor's contract on offer (the first neighbor that buys a good the town holds)
//   ,inn          an inn standing by the Town Hall with cider to pour, and renown enough for guests
//   ,evening      the sim played on, here in the page, to ten the next night: with an inn, its guests
//                 have come at four and been out on the round
//   ,peaceful     the Peaceful dial (the trial is a muster)
//   ,stopped      the clock stopped, so a page's numbers stand while a spec reads them
import { content } from '@qoti/content';
import {
  bumpPlaceInputs,
  calendar,
  canPlaceBuilding,
  createStateReader,
  createTickCtx,
  insertBuilding,
  runTick,
  worldIndex,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type SeasonIndex,
  type WorldState,
} from '@qoti/sim';

export type TownStage = 'posted' | 'claimed' | 'running' | 'sealed';
const STAGES: readonly TownStage[] = ['posted', 'claimed', 'running', 'sealed'];

const dayOf = (state: WorldState): number =>
  Math.floor((state.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

function chronicleLine(state: WorldState, kind: string, text: string): void {
  state.chronicle.push({ id: state.nextId++, tick: state.tick, kind, text, refs: [], seats: [0] });
}

/** A neighbor's offer for a good the town has in store, due nine days on. */
function offer(state: WorldState): void {
  const day = dayOf(state);
  const neighbor = content.neighbors.find((n) => n.buys.length > 0) ?? content.neighbors[0];
  if (!neighbor) return;
  const held = (good: number): number => {
    let n = 0;
    for (const b of state.buildings) n += b.rt?.store[good] ?? 0;
    return n;
  };
  let good = content.goodIndex.get(neighbor.buys[0]?.[0] ?? '') ?? 0;
  for (const [id] of neighbor.buys) {
    const g = content.goodIndex.get(id);
    if (g !== undefined && held(g) > held(good)) good = g;
  }
  state.agreements.list.push({
    id: state.agreements.next++,
    neighbor: neighbor.id,
    good,
    amount: 20,
    price: 120,
    fee: 40,
    offeredDay: day,
    deadline: day + 9,
    status: 'offered',
    delivered: 0,
  });
}

/**
 * An inn on the nearest open ground to the Town Hall, built, with cider in its cellar, in a town
 * well enough thought of that guests come every day (renown level 3).
 */
function inn(state: WorldState): void {
  const def = content.buildingById.get('inn');
  const hall = state.buildings.find((b) => b.def === 'town-hall');
  if (!def || !hall) return;
  const reader = createStateReader(state, worldIndex(state).decorGrid);
  for (let r = 3; r < 40; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = hall.x + dx;
        const z = hall.z + dz;
        if (!canPlaceBuilding(reader, def, x, z, 0).ok) continue;
        const b = insertBuilding(state, null, def, x, z, 0, 0, { site: false });
        bumpPlaceInputs(state);
        const cider = content.goodIndex.get('cider');
        if (b.rt && cider !== undefined) b.rt.input[cider] = 40;
        state.renown.level = Math.max(state.renown.level, 3);
        return;
      }
    }
  }
}

/** Plays the sim to 22:00 of the next day (a day and most of another), as the picnic's fixture plays to its morning. */
function playToTheNextEvening(state: WorldState): void {
  const clock = () => (state.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY;
  const target = Math.floor(clock()) + 1 + 22 / 24;
  for (let i = 0; i < TICKS_PER_DAY * 2 && clock() < target; i++) runTick(state, createTickCtx(state));
}

export function townFixture(state: WorldState, spec: string): void {
  const [head, ...options] = spec.split(',');
  const stage = STAGES.find((s) => s === head) ?? 'posted';
  const town = state.settings.townName;
  const cal = calendar(state.tick);
  const villageAt = state.charter.history.find((h) => h.rank === 'village')?.tick ?? 0;
  if (!state.charter.history.some((h) => h.rank === 'village'))
    state.charter.history.push({ rank: 'village', tick: villageAt, seats: [0] });

  // The Village's Charter, sealed by its First Winter.
  state.charter.sealed = ['village'];
  if (!state.chronicle.some((e) => e.kind === 'trial-passed'))
    chronicleLine(
      state,
      'trial-passed',
      `${town} came through its First Winter, and the County sealed the Charter.`,
    );

  if (stage === 'posted') {
    state.charter.rank = 'village';
    state.charter.charter = 'town';
    state.trial = { kind: 'winter', charter: 'village', season: 3, year: 0, status: 'passed', measured: [] };
  } else {
    state.charter.rank = 'town';
    state.charter.charter = '';
    if (!state.charter.history.some((h) => h.rank === 'town'))
      state.charter.history.push({ rank: 'town', tick: state.tick, seats: [0] });
    // The trial comes the season after the claim; `running` and `sealed` stand in that season.
    const here = stage === 'running' || stage === 'sealed';
    const next = (cal.season + 1) % 4;
    const season = (here ? cal.season : next) as SeasonIndex;
    const year = cal.year - 1 + (!here && next === 0 ? 1 : 0);
    state.trial = {
      kind: 'raid',
      charter: 'town',
      season,
      year,
      status: stage === 'sealed' ? 'passed' : stage === 'running' ? 'running' : 'upcoming',
      measured:
        stage === 'sealed'
          ? [
              ['raid', 1],
              ['repelled', 1],
              ['stolen', 0],
              ['captured', 1],
            ]
          : [],
    };
  }

  if (stage === 'sealed') {
    state.charter.sealed = ['village', 'town'];
    state.era = { now: 'steam', since: dayOf(state) };
    chronicleLine(
      state,
      'trial-passed',
      `The gang came to ${town} at dusk and left before supper. The County sealed the Town Charter.`,
    );
    chronicleLine(state, 'era-began', `The Age of Steam begins in ${town}.`);
  }

  if (options.includes('offer')) offer(state);
  if (options.includes('inn')) inn(state);
  if (options.includes('evening')) playToTheNextEvening(state);
  if (options.includes('peaceful')) state.settings.threat = 'peaceful';
  if (options.includes('stopped')) state.time.desired = [0, 0];
}
