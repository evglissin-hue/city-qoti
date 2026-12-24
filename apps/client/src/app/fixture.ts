// Debug only (?debug&fixture=hamlet, =village, =winter or =raid): a solo valley that starts as the sim's
// hamlet or village fixture, so panels can be tried and tested live before the tracks land.
// =grown opens a real town the bench's autoplayer grew (about 150 residents at Village rank),
// a snapshot in fixtures/grown.qoti that `npm run fixture:grown -w @qoti/client` regrows, and =town
// one it played on into the Age of Steam (`npm run fixture:town`). With
// &mock, the fixture's missing history (wishes, pages, Chronicle, stocks, budget) is laid over the
// Mirror from the UI mocks, whose ids match the fixture.
import { content } from '@qoti/content';
import { randomId } from '@qoti/protocol';
import {
  base64ToBytes,
  bytesToBase64,
  createTickCtx,
  deserialize,
  runTick,
  serialize,
  SIM_VERSION,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type WorldState,
} from '@qoti/sim';
import { LocalRoom } from '../net/local';
import { IdbStorage } from '../net/idb';
import type { Session } from './session';
import { rememberValley, type RecentValley } from './recent';
import { readValleyFile } from './valleyFile';

export const FIXTURE = new URLSearchParams(location.search).get('fixture');
export const MOCK_OVERLAY = new URLSearchParams(location.search).has('mock');
/** With &mock, `&evening` also lays a mock evening over the valley (places, gaps, the edition). */
export const EVENING_MOCK = new URLSearchParams(location.search).has('evening');
/** With &mock&evening, `&r3` also lays the R3 mocks (Town Book, supplies, priorities, masters). */
export const R3_MOCK = new URLSearchParams(location.search).has('r3');

export type FixtureKind = 'grown' | 'hamlet' | 'village' | 'winter' | 'raid' | 'town';
export const FIXTURE_KINDS: readonly FixtureKind[] = ['grown', 'hamlet', 'village', 'winter', 'raid', 'town'];

/** Writes a new solo valley whose first snapshot is one of the sim's fixtures, and remembers it. */
export async function createFixtureValley(
  townName = 'Thistlecombe',
  kind: FixtureKind = 'hamlet',
): Promise<RecentValley> {
  const state =
    kind === 'grown' || kind === 'town'
      ? await grownState(kind)
      : kind === 'winter'
        ? (await import('../../../../packages/sim/test/fixtures/winter')).winterFixture().state
        : kind === 'raid'
          ? raidWithCaptive((await import('../../../../packages/sim/test/fixtures/threat')).raidAtDusk())
          : kind === 'village'
            ? (await import('../../../../packages/sim/test/fixtures/village')).villageFixture().state
            : (await import('../../../../packages/sim/test/fixtures/hamlet')).hamletFixture().state;
  // Playtest item 13: ?trial=passed starts at the end of the Village chapter, for screenshots.
  if (new URLSearchParams(location.search).get('trial') === 'passed') {
    state.charter.rank = 'village';
    state.trial = { kind: 'winter', charter: 'village', season: 3, year: 0, status: 'passed', measured: [] };
  }
  // ?unlock=decor opens every decor piece, for shots of locked pieces placed.
  // A purse to place them with (the money invariant holds: the coins come from outside).
  if (new URLSearchParams(location.search).get('unlock') === 'decor') {
    for (const d of content.decor)
      if (!state.hearth.unlocked.includes(d.id)) state.hearth.unlocked.push(d.id);
    state.economy.treasury += 100_000;
    state.economy.external += 100_000;
    const store = state.buildings.find((b) => b.def === 'storehouse' && b.stage === 'built' && b.rt);
    if (store?.rt)
      for (let g = 0; g < content.goods.length; g++) store.rt.store[g] = (store.rt.store[g] ?? 0) + 40;
  }
  // ?project=sign:piles1 and the like put a Village project under way (app/projectFixture.ts).
  const project = new URLSearchParams(location.search).get('project');
  if (project) (await import('./projectFixture')).projectFixture(state, project);
  // ?gathering=picnic:on and the like set a picnic or a tea party out (app/gatheringFixture.ts).
  const gathering = new URLSearchParams(location.search).get('gathering');
  if (gathering) (await import('./gatheringFixture')).gatheringFixture(state, gathering);
  // ?duet=frame+pair and the like bring the moment of something that takes two (app/duetFixture.ts).
  const duet = new URLSearchParams(location.search).get('duet');
  if (duet) (await import('./duetFixture')).duetFixture(state, duet);
  // ?hand=season:2+pair and the like put a hand of undertakings on the table (app/handFixture.ts).
  const hand = new URLSearchParams(location.search).get('hand');
  if (hand !== null) (await import('./handFixture')).handFixture(state, hand);
  // ?meeting=open and the like sit the town down to a petition (app/meetingFixture.ts).
  const meeting = new URLSearchParams(location.search).get('meeting');
  if (meeting) (await import('./meetingFixture')).meetingFixture(state, meeting);
  // ?walk=at:18.5+steps:20 and the like set the two of you out on an evening walk (app/walkFixture.ts).
  const walk = new URLSearchParams(location.search).get('walk');
  if (walk !== null) (await import('./walkFixture')).walkFixture(state, walk);
  // ?riddle=open and the like put a riddle on the board (app/riddleFixture.ts).
  const riddle = new URLSearchParams(location.search).get('riddle');
  if (riddle) (await import('./riddleFixture')).riddleFixture(state, riddle);
  // ?memories=town and the like give its places something to remember (app/memoriesFixture.ts).
  const memories = new URLSearchParams(location.search).get('memories');
  if (memories) (await import('./memoriesFixture')).memoriesFixture(state, memories);
  // ?wilds=told and the like bring the valley's turn on (app/wildsFixture.ts).
  const wilds = new URLSearchParams(location.search).get('wilds');
  if (wilds) (await import('./wildsFixture')).wildsFixture(state, wilds);
  // ?simhour=16.5 runs the fixture's own sim on to that hour of the day first, so its walkers
  // and sitters are the afternoon's (the debug hour moves the light and the plans, not the sim).
  const simHour = Number(new URLSearchParams(location.search).get('simhour') ?? NaN);
  if (Number.isFinite(simHour)) runToHour(state, simHour);
  state.settings.townName = townName;
  state.settings.valleyName = 'Fixture Vale';
  // ?town=claimed and the like raise the valley to a point of the Town's story (app/townFixture.ts);
  // after the name is set, since its Chronicle lines print it.
  const town = new URLSearchParams(location.search).get('town');
  if (town) (await import('./townFixture')).townFixture(state, town);
  state.time.connected = [];
  const valleyId = randomId();
  const { token } = await LocalRoom.create(valleyId, { seed: state.seed, settings: state.settings });
  await new IdbStorage(valleyId).putSnapshot({
    t: state.lastTurn,
    simVersion: SIM_VERSION,
    label: null,
    created: Date.now(),
    data: bytesToBase64(serialize(state)),
  });
  const v: RecentValley = { valleyId, seat: 0, token, mode: 'solo', name: townName, lastPlayed: Date.now() };
  rememberValley(v);
  return v;
}

/** Debug: runs the sim on to the next time it is `hour` o'clock (at most a day). */
function runToHour(state: WorldState, hour: number): void {
  const ofDay = (t: number): number => (t + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY;
  const want = Math.round(hour * TICKS_PER_HOUR) % TICKS_PER_DAY;
  const ctx = createTickCtx(state);
  for (let i = 0; i < TICKS_PER_DAY && ofDay(state.tick) !== want; i++) {
    runTick(state, ctx);
    ctx.events.length = 0;
  }
}

/**
 * The grown village or the Town, fetched only when asked for (the file is a Vite asset behind a dynamic
 * import, so it never enters the initial JS) and read like a valley file opened from the title.
 */
async function grownState(kind: 'grown' | 'town'): Promise<WorldState> {
  const url = (
    kind === 'town' ? await import('./fixtures/town.qoti?url') : await import('./fixtures/grown.qoti?url')
  ).default;
  const res = await fetch(url);
  if (!res.ok)
    throw new Error(`The ${kind === 'town' ? 'Town' : 'grown village'} did not load (${res.status}).`);
  const file = readValleyFile(new Uint8Array(await res.arrayBuffer()));
  return deserialize(base64ToBytes(file.snapshot.data));
}

/**
 * The raid at dusk with one raider already caught (as the I3 mocks have it), so the captive
 * choice can be tried live at once. C5D's raids catch their own, but only later in the night,
 * so this stays as a fixture convenience (the season-pages e2e uses it), not a stand-in.
 */
function raidWithCaptive(f: { state: WorldState; raiders: number[] }): WorldState {
  if (f.raiders[0] !== undefined && !f.state.threats.captives.includes(f.raiders[0])) {
    f.state.threats.captives.push(f.raiders[0]);
  }
  return f.state;
}

/** Lays the UI mocks' history over a live fixture valley (and answers inspect from them). */
export async function overlayMocks(session: Session): Promise<void> {
  await overlayFixtureMocks(session);
  if (EVENING_MOCK) (await import('../ui/mocks/evening')).overlayEveningMocks(session);
  if (R3_MOCK) (await import('../ui/mocks/town')).overlayTownMocks(session);
}

async function overlayFixtureMocks(session: Session): Promise<void> {
  if (FIXTURE === 'village' || FIXTURE === 'winter' || FIXTURE === 'raid')
    return overlayVillageMocks(session);
  const mocks = await import('../ui/mocks/hamlet');
  const { mockInspect } = await import('../ui/mocks/session');
  const m = session.mirror;
  for (const w of mocks.mockWishes) m.wishes.set(w.id, w);
  for (const p of mocks.mockPatterns) m.patterns.set(p.id, p);
  for (const a of mocks.mockAchievements) m.achievements.set(a.id, a);
  for (const r of mocks.mockResidents) {
    const live = m.residents.get(r.id);
    if (live) m.residents.set(r.id, { ...live, wishId: r.wishId, moodBand: r.moodBand, bond: r.bond });
  }
  for (const b of mocks.mockBuildings) {
    const live = m.buildings.get(b.id);
    if (live) m.buildings.set(b.id, { ...live, ...b });
  }
  m.chronicle.value = mocks.mockChronicle;
  m.stocks.value = mocks.mockStocks;
  m.budget.value = mocks.mockBudget;
  m.town.value = mocks.mockTown;
  m.hamletRevision.value++;
  m.revision.value++;
  const live = session.inspect.bind(session);
  session.inspect = (kind, id) => {
    const mock = mockInspect(kind, id);
    return mock ? Promise.resolve(mock) : live(kind, id);
  };
}

/**
 * The village mocks over the live village fixture: a story under way with its letters,
 * the couple, the trade log, an innovation halfway. With `charter`, an in-progress
 * Charter board (the fixture is already a Village, and no Town Charter exists in I2).
 */
export async function overlayVillageMocks(session: Session, opts: { charter?: boolean } = {}): Promise<void> {
  const v = await import('../ui/mocks/village');
  const m = session.mirror;
  for (const st of v.mockStories) m.stories.set(st.arc, st);
  m.letters.value = [...v.mockLetters];
  for (const i of v.mockInnovations) m.innovations.set(i.id, i);
  m.trade.value = v.mockTrade;
  for (const r of v.mockVillageView.residents ?? []) {
    const live = m.residents.get(r.id);
    if (live && r.partner) m.residents.set(r.id, { ...live, partner: r.partner });
  }
  if (opts.charter) m.charter.value = v.mockCharter;
  m.villageRevision.value++;
  m.hamletRevision.value++;
  const story = v.mockVillageResidentDetail;
  const live = session.inspect.bind(session);
  session.inspect = async (kind, id) => {
    const real = await live(kind, id);
    if (kind === 'resident' && id === story.r.id && real && 'r' in real) {
      return { ...real, story: story.story!, partner: story.partner! };
    }
    return real;
  };
}
