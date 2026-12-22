// What the inspector says about the Town's buildings and folk: the steam mill and the mill it drives,
// the clinic, the inn and its guests, the theater and the bandstand, the library, the Merchants' house,
// and a building's era and style. Pure words over views and content; the inspector prints them
// (TownBuildingLines.tsx), the place card borrows the guests and the performance. Nothing here names a
// partner: every line reads the same in a solo valley.
import { content, type BuildingDef, type Era } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  SEASON_NAMES,
  type BuildingDetail,
  type PlaceView,
  type SteamMillDetail,
  type TourismView,
} from '@qoti/sim';
import { eraName, eraReachedBy } from '../era';
import { buildingName } from '../format';

/** One printed line. `{link}` in the text stands for the building named in `link`. */
export interface TownLine {
  /** Its test id, `town-<id>`. */
  id: string;
  text: string;
  link?: { id: number; name: string };
}

const NUMBERS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];

/** "one", "eight", or the digits past twelve. */
export function numberWord(n: number): string {
  return NUMBERS[n] ?? String(n);
}

function cap(s: string): string {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

function plural(n: number, one: string, many: string): string {
  return `${numberWord(n)} ${n === 1 ? one : many}`;
}

// --- The steam mill ----------------------------------------------------------------------------

/** Smoke in a word: 0 to 100 from nothing to a pall. */
export function smokeWord(smoke: number): string {
  if (smoke <= 0) return 'No smoke';
  if (smoke <= 20) return 'A thin wisp';
  if (smoke <= 50) return 'A steady plume';
  if (smoke <= 80) return 'A thick black plume';
  return 'A pall over the rooftops';
}

/** Who a mill gives room to: bakers at a windmill, carpenters at a sawmill. */
function mouths(mill: string): string {
  return mill === 'windmill' ? 'bakers' : mill === 'sawmill' ? 'carpenters' : 'hands';
}

/** Each reason a steam mill rests, and what would fix it. */
export function restingLine(why: NonNullable<SteamMillDetail['resting']>, hands: number): string {
  switch (why) {
    case 'no-mill':
      return `Resting: no windmill or sawmill stands within ${content.steam.driveRadius} tiles to drive. Raise one close by and it gets to work.`;
    case 'no-coal':
      return 'Resting: the bunker and the stores are out of coal. The carrier fetches it from Port Amberly, so a purse with something in it and an open road will see to that.';
    case 'no-hands':
      return `Resting: nobody here to stoke the boiler, and it wants ${plural(hands, 'hand', 'hands')}. Someone turns up once a household needs work.`;
    case 'paused':
      return 'Resting because it is paused. Lift the pause and it stokes up again.';
  }
}

/** The steam mill's lines: coal, the stores, smoke, the mill it drives and why it rests. */
export function steamMillLines(s: SteamMillDetail, hands: number): TownLine[] {
  const lines: TownLine[] = [];
  const gone =
    s.burnedToday <= 0
      ? `none of today's ${s.perDay} has gone up the chimney yet`
      : `${s.burnedToday} of today's ${s.perDay} ${s.burnedToday === 1 ? 'has' : 'have'} gone up the chimney`;
  lines.push({
    id: 'steam-coal',
    text: `The bunker holds ${s.coal} coal, and ${gone}. The town's stores have ${s.inStore === 0 ? 'none' : `${s.inStore} more`}.`,
  });
  lines.push({
    id: 'steam-smoke',
    text: s.smoke <= 0 ? 'No smoke today.' : `${smokeWord(s.smoke)} today (${s.smoke} of 100).`,
  });
  if (s.drives) {
    const mill = buildingName(s.drives.def).toLowerCase();
    lines.push({
      id: 'steam-drives',
      text:
        s.drives.room > 0
          ? `Drives the {link}, giving it room for ${numberWord(s.drives.room)} more ${mouths(s.drives.def)}.`
          : `Meant to drive the {link}, but it did not run yesterday, so the ${mill} has no extra room today.`,
      link: { id: s.drives.id, name: mill },
    });
  }
  if (s.resting) lines.push({ id: 'steam-rests', text: restingLine(s.resting, hands) });
  return lines;
}

/** On the windmill or sawmill a steam mill drives. */
export function drivenLine(room: number, def: string): string {
  return room > 0
    ? `A {link} drives this one, giving it room for ${numberWord(room)} more ${mouths(def)}.`
    : 'A {link} is meant to drive this one, but it did not run yesterday, so there is no extra room today.';
}

// --- The clinic, the inn, the library, the Merchants' house ------------------------------------

/** The clinic's cover in the words the picker uses ("Looks after the health of folk within 16 tiles"). */
export function clinicLine(def: BuildingDef, served: { residents: number; capacity: number }): string {
  const radius = def.coverage?.find((c) => c.kind === 'health')?.radius;
  const within = radius ? ` within ${radius} tiles` : ' nearby';
  if (served.residents <= 0)
    return `Looks after the health of folk${within}, and has room for ${served.capacity}. Nobody has signed on yet.`;
  return `Looks after the health of ${served.residents} of the folk${within}, with room for ${served.capacity}.`;
}

/** The inn's rooms and tonight's guests; `guests` is undefined when no tourism view has arrived. */
export function innLine(rooms: number, guests: number | undefined): string {
  const upstairs = `${cap(plural(rooms, 'room', 'rooms'))} upstairs`;
  if (guests === undefined) return `${upstairs} for guests.`;
  if (guests <= 0)
    return `${upstairs}, all empty tonight. Guests arrive in the afternoon, most of them in summer.`;
  if (guests >= rooms) return `${upstairs}, every one taken tonight.`;
  return `${upstairs}; ${guests === 1 ? 'one guest is' : `${numberWord(guests)} guests are`} staying tonight.`;
}

/** The library's evening: its seats and how last night went. */
export function libraryLine(seats: number, lastVisitors: number | undefined): string {
  if (lastVisitors === undefined) return `Seats ${numberWord(seats)} of an evening.`;
  const came =
    lastVisitors <= 0
      ? 'nobody came'
      : lastVisitors === 1
        ? 'one reader came'
        : `${numberWord(lastVisitors)} came`;
  return `Seats ${numberWord(seats)} of an evening; ${came} last time.`;
}

/** "a clinic, a school and a library". */
function listed(items: readonly string[]): string {
  return items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * What a household asks to have near its door, in words: one distance said once when every ask
 * shares it ("a clinic and a school within 16"), each with its own when they differ.
 */
export function nearAsks(near: readonly (readonly [def: string, tiles: number])[]): string {
  const name = (d: string) => `a ${buildingName(d).toLowerCase()}`;
  const same = near.every(([, tiles]) => tiles === near[0]![1]);
  return same
    ? `${listed(near.map(([d]) => name(d)))} within ${near[0]![1]}`
    : listed(near.map(([d, tiles]) => `${name(d)} within ${tiles}`));
}

/** What a Merchants' household asks of its neighborhood, from the basket's own `near`. */
export function merchantHouseLine(): string | null {
  const near = content.basketByTier.get('merchant')?.near ?? [];
  if (near.length === 0) return null;
  return `A Merchants' home. They want ${nearAsks(near)} tiles of the door, and they take any job going.`;
}

// --- Shows and band nights ---------------------------------------------------------------------

/** The next of a set of days of the season, from today: how far off, and the date. */
export function nextNight(
  days: readonly number[],
  now: { season: number; day: number },
): { away: number; season: number; day: number } {
  const sorted = [...days].sort((a, b) => a - b);
  const today = sorted.find((d) => d >= now.day);
  if (today !== undefined) return { away: today - now.day, season: now.season, day: today };
  const first = sorted[0] ?? 1;
  return { away: DAYS_PER_SEASON - now.day + first, season: (now.season + 1) % 4, day: first };
}

/** "tonight", "tomorrow evening, Summer 5", "Summer 5, three days off". */
export function nightWords(n: { away: number; season: number; day: number }): string {
  const date = `${SEASON_NAMES[n.season]} ${n.day}`;
  if (n.away === 0) return 'tonight';
  if (n.away === 1) return `tomorrow evening, ${date}`;
  return `${date}, ${numberWord(n.away)} days off`;
}

/** The theater's next show. */
export function showLine(now: { season: number; day: number }): string {
  return `Next show: ${nightWords(nextNight(content.tourism.showDays, now))}.`;
}

/** The bandstand's next band night, or when they begin; the bandmaster adds a sentence. */
export function bandLine(
  now: { season: number; day: number },
  valleyEra: Era | undefined,
  bandmaster: boolean,
): string {
  if (!eraReachedBy(valleyEra, 'steam'))
    return `Band nights begin with ${eraName('steam').replace(/^The /, 'the ')}. Until then it is a very handsome roof.`;
  const next = `Next band night: ${nightWords(nextNight([content.tourism.bandDay], now))}.`;
  return bandmaster ? `${next} With the bandmaster up front the crowd runs bigger.` : next;
}

// --- The place card ----------------------------------------------------------------------------

/** Guests from the inns who stopped at a place on its latest evening, in words; null with none. */
export function placeGuestsLine(p: Pick<PlaceView, 'guests'>, when: string): string | null {
  const n = p.guests?.[p.guests.length - 1] ?? 0;
  if (n <= 0) return null;
  return n === 1
    ? `${when}: one of the inn's guests stopped by.`
    : `${when}: ${numberWord(n)} of the inn's guests stopped by.`;
}

/** The bandstand, alone or on the green that earned its page: the places that hold band night. */
const BAND_PLACES: ReadonlySet<string> = new Set(['bandstand', 'bandstand-on-green']);

/**
 * Tonight's show or band night at a host, or at a pattern's site that holds one, from its draw's
 * performance part; null with none.
 */
export function placePerformanceLine(p: Pick<PlaceView, 'def' | 'source' | 'parts'>): string | null {
  const draw = p.parts.performance ?? 0;
  if (draw <= 0 || (p.source !== 'host' && p.source !== 'site')) return null;
  if (BAND_PLACES.has(p.def))
    return draw > content.tourism.bandDraw
      ? `Band night tonight, with the bandmaster up front: it adds ${draw} to the draw.`
      : `Band night tonight: it adds ${draw} to the draw.`;
  return `A show is on tonight: it adds ${draw} to the draw.`;
}

// --- Era and style -----------------------------------------------------------------------------

const STYLE_WORD: Record<string, string> = {
  timber: 'timber-framed',
  plaster: 'plastered',
  stone: 'stone-built',
  brick: 'red brick',
};

/** A district style in a phrase for "Grew on a homes lot, ...": the four old ones keep theirs. */
export function styleWords(style: string): string {
  return STYLE_WORD[style] ?? content.styleById.get(style)?.name.toLowerCase() ?? style;
}

/** The valley has left the Old Age. */
function pastOld(valleyEra: Era | undefined): boolean {
  return !!valleyEra && valleyEra !== 'old';
}

/** "Built in the Age of Steam." for a later era; the Old Age says so only in a valley that has left it. */
export function eraLine(builtEra: Era | undefined, valleyEra: Era | undefined): string | null {
  const era = builtEra ?? 'old';
  if (era !== 'old') return `Built in ${eraName(era).replace(/^The /, 'the ')}.`;
  return pastOld(valleyEra) ? 'Built in the Old Age.' : null;
}

/** The building's style by its name, when it is worth a line and the lot line has not said it. */
export function styleLine(
  style: string | undefined,
  valleyEra: Era | undefined,
  lotSaidIt: boolean,
): string | null {
  if (!style || lotSaidIt) return null;
  const def = content.styleById.get(style);
  if (!def) return null;
  const later = def.era !== 'old';
  if (!later && !pastOld(valleyEra)) return null;
  return `In the ${def.name} style.`;
}

/** What opened a building of a later age: its innovation and what must already stand. */
export function openedByLine(def: BuildingDef): string | null {
  if (!def.eras?.length || !def.requires?.innovation) return null;
  const innovation = content.innovationById.get(def.requires.innovation)?.name;
  if (!innovation) return null;
  const needs = (def.requires.built ?? []).map(([d]) => `a ${buildingName(d).toLowerCase()}`);
  const list =
    needs.length <= 1 ? (needs[0] ?? '') : `${needs.slice(0, -1).join(', ')} and ${needs[needs.length - 1]}`;
  return `Opened by the ${innovation} innovation${list ? `, with ${list} standing` : ''}.`;
}

/** The glassworks' glass, and where it goes. */
export function glassLine(): string | null {
  const glass = content.buildingById.get('merchant-house')?.cost?.goods?.find(([g]) => g === 'glass')?.[1];
  if (!glass) return null;
  return `Its glass goes into Merchants' houses, ${glass} to a house. Until it runs, the carrier buys glass from Port Amberly.`;
}

// --- Everything for one building ---------------------------------------------------------------

export interface TownFacts {
  def: BuildingDef | undefined;
  b: { id: number; def: string; stage: string; era?: Era; style?: string };
  detail: BuildingDetail | null | undefined;
  /** The place the building hosts, when it hosts one. */
  place?: PlaceView;
  tourism?: TourismView | null;
  now: { season: number; day: number };
  valleyEra: Era | undefined;
}

/** The lines a Town building adds to its inspector, in reading order. */
export function townBuildingLines(f: TownFacts): TownLine[] {
  const { def, b, detail } = f;
  if (!def || b.stage !== 'built') return [];
  const out: TownLine[] = [];
  const steam = detail?.steam;
  if (def.tags?.includes('steam-mill') && steam) out.push(...steamMillLines(steam, def.jobs?.count ?? 2));
  const driven = detail?.drivenBy;
  if (driven) {
    out.push({
      id: 'driven-by',
      text: drivenLine(driven.room, b.def),
      link: { id: driven.id, name: buildingName('steam-mill').toLowerCase() },
    });
  }
  if (def.tags?.includes('clinic') && detail?.served)
    out.push({ id: 'clinic', text: clinicLine(def, detail.served) });
  if (def.tags?.includes('inn') && def.host?.rooms) {
    const guests = f.tourism ? (f.tourism.byInn.find(([id]) => id === b.id)?.[1] ?? 0) : undefined;
    out.push({ id: 'inn', text: innLine(def.host.rooms, guests) });
  }
  if (def.tags?.includes('theater')) out.push({ id: 'show', text: showLine(f.now) });
  if (b.def === 'bandstand') out.push({ id: 'band', text: bandLine(f.now, f.valleyEra, !!detail?.master) });
  if (def.tags?.includes('library') && def.host)
    out.push({
      id: 'library',
      text: libraryLine(def.host.seats, f.place?.visitors[f.place.visitors.length - 1]),
    });
  if (b.def === 'merchant-house') {
    const line = merchantHouseLine();
    if (line) out.push({ id: 'merchants', text: line });
  }
  if (b.def === 'glassworks') {
    const line = glassLine();
    if (line) out.push({ id: 'glass', text: line });
  }
  return out;
}

/** The fold's lines: what opened it, its era and its style. */
export function townEraLines(f: TownFacts, lotSaidStyle: boolean): TownLine[] {
  const { def, b } = f;
  if (!def || b.stage !== 'built') return [];
  const out: TownLine[] = [];
  const opened = openedByLine(def);
  if (opened) out.push({ id: 'opened', text: opened });
  const era = eraLine(b.era, f.valleyEra);
  if (era) out.push({ id: 'era', text: era });
  const style = styleLine(b.style, f.valleyEra, lotSaidStyle);
  if (style) out.push({ id: 'style', text: style });
  return out;
}
