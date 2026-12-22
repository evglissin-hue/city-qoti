import { content } from '@qoti/content';
import { buildingName } from '../format';
import type { BuildingDetail, PlaceView, SteamMillDetail, TourismView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { mockPlace } from '../mocks/evening';
import {
  bandLine,
  clinicLine,
  drivenLine,
  eraLine,
  glassLine,
  innLine,
  libraryLine,
  merchantHouseLine,
  nearAsks,
  nextNight,
  nightWords,
  openedByLine,
  placeGuestsLine,
  placePerformanceLine,
  restingLine,
  showLine,
  smokeWord,
  steamMillLines,
  styleLine,
  styleWords,
  townBuildingLines,
  townEraLines,
  type TownFacts,
  type TownLine,
} from './townBuildingWords';

const steam = (over: Partial<SteamMillDetail> = {}): SteamMillDetail => ({
  drives: { id: 40, def: 'windmill', room: 2 },
  coal: 3,
  burnedToday: 2,
  perDay: 4,
  inStore: 12,
  smoke: 45,
  ...over,
});

const bare = (id: number, def: string, over: Record<string, unknown> = {}) => ({
  id,
  def,
  stage: 'built',
  ...over,
});

function facts(def: string, over: Partial<TownFacts> = {}): TownFacts {
  return {
    def: content.buildingById.get(def),
    b: bare(7, def),
    detail: { b: bare(7, def), workers: [], status: [] } as unknown as BuildingDetail,
    now: { season: 1, day: 3 },
    valleyEra: 'steam',
    ...over,
  };
}

/** Every line the words can write, for the checks that must hold for all of them. */
function everyLine(): string[] {
  const out: string[] = [];
  const add = (ls: TownLine[]) => out.push(...ls.map((l) => l.text));
  for (const resting of [undefined, 'no-mill', 'no-coal', 'no-hands', 'paused'] as const)
    for (const smoke of [0, 10, 40, 70, 95])
      for (const room of [0, 2]) {
        add(steamMillLines(steam({ resting, smoke, drives: { id: 1, def: 'sawmill', room } }), 2));
        add(steamMillLines(steam({ resting, smoke, burnedToday: 0, inStore: 0, drives: undefined }), 2));
      }
  for (const room of [0, 2]) out.push(drivenLine(room, 'windmill'), drivenLine(room, 'sawmill'));
  const clinic = content.buildingById.get('clinic')!;
  for (const residents of [0, 1, 80]) out.push(clinicLine(clinic, { residents, capacity: 120 }));
  for (const g of [undefined, 0, 1, 3, 8]) out.push(innLine(8, g));
  for (const v of [undefined, 0, 1, 7]) out.push(libraryLine(10, v));
  out.push(merchantHouseLine() ?? '', glassLine() ?? '');
  for (const day of [1, 2, 3, 4, 5, 6])
    for (const season of [0, 3]) {
      out.push(showLine({ season, day }));
      for (const era of ['old', 'steam'] as const)
        for (const master of [false, true]) out.push(bandLine({ season, day }, era, master));
    }
  for (const def of content.buildings) out.push(openedByLine(def) ?? '');
  for (const when of ['Tonight', 'Last evening'])
    for (const n of [1, 3]) out.push(placeGuestsLine({ guests: [0, n] }, when) ?? '');
  for (const draw of [12, 15, 18])
    for (const def of ['theater', 'bandstand'])
      out.push(
        placePerformanceLine({
          def,
          source: 'host',
          parts: { ...mockPlace({ id: 'host:1' }).parts, performance: draw },
        }) ?? '',
      );
  return out.filter(Boolean);
}

describe('the steam mill', () => {
  it('counts the coal, the stores and the smoke', () => {
    const lines = steamMillLines(steam(), 2);
    expect(lines.map((l) => l.id)).toEqual(['steam-coal', 'steam-smoke', 'steam-drives']);
    expect(lines[0]!.text).toBe(
      "The bunker holds 3 coal, and 2 of today's 4 have gone up the chimney. The town's stores have 12 more.",
    );
    expect(lines[1]!.text).toBe('A steady plume today (45 of 100).');
    expect(lines[2]!.text).toBe('Drives the {link}, giving it room for two more bakers.');
    expect(lines[2]!.link).toEqual({ id: 40, name: 'windmill' });
  });

  it('says none, one and no smoke plainly', () => {
    const l = steamMillLines(steam({ burnedToday: 0, inStore: 0, smoke: 0, drives: undefined }), 2);
    expect(l[0]!.text).toBe(
      "The bunker holds 3 coal, and none of today's 4 has gone up the chimney yet. The town's stores have none.",
    );
    expect(l[1]!.text).toBe('No smoke today.');
    expect(steamMillLines(steam({ burnedToday: 1 }), 2)[0]!.text).toContain("1 of today's 4 has gone");
    expect(smokeWord(5)).toBe('A thin wisp');
    expect(smokeWord(99)).toBe('A pall over the rooftops');
  });

  it('gives each reason for resting its own line, and each says what would fix it', () => {
    const reasons = ['no-mill', 'no-coal', 'no-hands', 'paused'] as const;
    const lines = reasons.map((r) => restingLine(r, 2));
    expect(new Set(lines).size).toBe(4);
    expect(lines[0]).toContain(`within ${content.steam.driveRadius} tiles`);
    expect(lines[0]).toContain('Raise one');
    expect(lines[1]).toContain('Port Amberly');
    expect(lines[2]).toContain('two hands');
    expect(lines[3]).toContain('Lift the pause');
    for (const r of reasons) expect(steamMillLines(steam({ resting: r }), 2).at(-1)!.id).toBe('steam-rests');
  });

  it('says a mill that did not run has no room, and the driven mill says who drives it', () => {
    const idle = steamMillLines(steam({ drives: { id: 40, def: 'sawmill', room: 0 } }), 2)[2]!;
    expect(idle.text).toContain('did not run yesterday');
    expect(idle.text).toContain('the sawmill has no extra room');
    expect(drivenLine(2, 'sawmill')).toBe(
      'A {link} drives this one, giving it room for two more carpenters.',
    );
    expect(drivenLine(0, 'windmill')).toContain('no extra room today');
  });
});

describe('the clinic, the inn, the library, the Merchants house', () => {
  it('says whom the clinic covers in the picker words', () => {
    const clinic = content.buildingById.get('clinic')!;
    expect(clinicLine(clinic, { residents: 40, capacity: 120 })).toBe(
      'Looks after the health of 40 of the folk within 16 tiles, with room for 120.',
    );
    expect(clinicLine(clinic, { residents: 0, capacity: 120 })).toContain('Nobody has signed on yet');
  });

  it('counts the inn rooms and tonight guests, and speaks for an empty inn', () => {
    expect(innLine(8, 3)).toBe('Eight rooms upstairs; three guests are staying tonight.');
    expect(innLine(8, 1)).toBe('Eight rooms upstairs; one guest is staying tonight.');
    expect(innLine(8, 8)).toBe('Eight rooms upstairs, every one taken tonight.');
    expect(innLine(8, 0)).toBe(
      'Eight rooms upstairs, all empty tonight. Guests arrive in the afternoon, most of them in summer.',
    );
    expect(innLine(8, undefined)).toBe('Eight rooms upstairs for guests.');
  });

  it('reads the inn from the tourism view by its id', () => {
    const tourism: TourismView = { guests: 4, rooms: 8, byInn: [[7, 4]], season: { guests: 4, pennies: 0 } };
    expect(townBuildingLines(facts('inn', { tourism })).find((l) => l.id === 'inn')!.text).toContain(
      'four guests are staying',
    );
    const other: TourismView = { ...tourism, byInn: [[9, 4]] };
    expect(townBuildingLines(facts('inn', { tourism: other })).find((l) => l.id === 'inn')!.text).toContain(
      'all empty',
    );
  });

  it('says the library evening and the Merchants asks', () => {
    expect(libraryLine(10, 4)).toBe('Seats ten of an evening; four came last time.');
    expect(libraryLine(10, 0)).toContain('nobody came');
    expect(libraryLine(10, undefined)).toBe('Seats ten of an evening.');
  });

  it("says what a Merchants' household wants near its door, from the basket itself", () => {
    const near = content.basketByTier.get('merchant')!.near!;
    expect(near.length).toBeGreaterThan(0);
    expect(merchantHouseLine()).toBe(
      `A Merchants' home. They want ${nearAsks(near)} tiles of the door, and they take any job going.`,
    );
    for (const [def, tiles] of near) {
      expect(merchantHouseLine()).toContain(buildingName(def).toLowerCase());
      expect(merchantHouseLine()).toContain(String(tiles));
    }
  });

  it('says a shared distance once', () => {
    expect(
      nearAsks([
        ['clinic', 16],
        ['school', 16],
      ]),
    ).toBe('a clinic and a school within 16');
    expect(nearAsks([['clinic', 16]])).toBe('a clinic within 16');
  });

  it('gives each ask its own distance when they differ', () => {
    expect(
      nearAsks([
        ['clinic', 16],
        ['school', 14],
      ]),
    ).toBe('a clinic within 16 and a school within 14');
  });
});

describe('shows and band nights', () => {
  it('finds the next night, wrapping into the next season', () => {
    expect(nextNight([2, 5], { season: 1, day: 3 })).toEqual({ away: 2, season: 1, day: 5 });
    expect(nextNight([2, 5], { season: 1, day: 5 })).toEqual({ away: 0, season: 1, day: 5 });
    expect(nextNight([2, 5], { season: 3, day: 6 })).toEqual({ away: 2, season: 0, day: 2 });
  });

  it('puts it in calendar words', () => {
    expect(showLine({ season: 1, day: 5 })).toBe('Next show: tonight.');
    expect(showLine({ season: 1, day: 4 })).toBe('Next show: tomorrow evening, Summer 5.');
    expect(showLine({ season: 1, day: 3 })).toBe('Next show: Summer 5, two days off.');
    expect(nightWords({ away: 4, season: 0, day: 2 })).toBe('Spring 2, four days off');
  });

  it('keeps band nights for the Age of Steam, and names the bandmaster', () => {
    expect(bandLine({ season: 1, day: 1 }, 'old', false)).toContain('begin with the Age of Steam');
    expect(bandLine({ season: 1, day: 1 }, undefined, false)).toContain('Until then');
    expect(bandLine({ season: 1, day: 1 }, 'steam', false)).toBe('Next band night: Summer 3, two days off.');
    expect(bandLine({ season: 1, day: 1 }, 'steam', true)).toContain('the bandmaster up front');
  });
});

describe('era, style and what opened a building', () => {
  it('says a later age, and the Old Age only where the valley has left it', () => {
    expect(eraLine('steam', 'steam')).toBe('Built in the Age of Steam.');
    expect(eraLine(undefined, 'old')).toBeNull();
    expect(eraLine('old', undefined)).toBeNull();
    expect(eraLine(undefined, 'steam')).toBe('Built in the Old Age.');
  });

  it('names a style from content, and leaves out what the lot line said', () => {
    expect(styleWords('timber')).toBe('timber-framed');
    expect(styleWords('terrace')).toBe('brick terrace');
    expect(styleLine('terrace', 'steam', false)).toBe('In the Brick Terrace style.');
    expect(styleLine('terrace', 'steam', true)).toBeNull();
    expect(styleLine('brick', 'old', false)).toBeNull();
    expect(styleLine('brick', 'steam', false)).toBe('In the Market Brick style.');
    expect(styleLine(undefined, 'steam', false)).toBeNull();
  });

  it('says what opened the works of the Age of Steam, and nothing of the Old Age', () => {
    const line = (d: string) => openedByLine(content.buildingById.get(d)!);
    expect(line('steam-mill')).toBe('Opened by the Steam Engine innovation.');
    expect(line('glassworks')).toBe('Opened by the Glassworks innovation, with a brickworks standing.');
    expect(line('printing-press')).toBe(
      'Opened by the Printing Press innovation, with a library and a sawmill standing.',
    );
    expect(line('windmill')).toBeNull();
    expect(glassLine()).toContain('4 to a house');
  });

  it('prints the era and style of a built building in the fold only', () => {
    const f = facts('steam-mill', { b: bare(7, 'steam-mill', { era: 'steam', style: 'terrace' }) });
    expect(townEraLines(f, false).map((l) => l.id)).toEqual(['opened', 'era', 'style']);
    expect(townEraLines(f, true).map((l) => l.id)).toEqual(['opened', 'era']);
    const old = facts('windmill', { valleyEra: 'old' });
    expect(townEraLines(old, false)).toEqual([]);
    const site = facts('steam-mill', { b: bare(7, 'steam-mill', { stage: 'construction', era: 'steam' }) });
    expect(townEraLines(site, false)).toEqual([]);
  });
});

describe('the place card words', () => {
  it('counts the inn guests in words and stays quiet with none', () => {
    const g = (guests?: number[]) => ({ guests }) as Pick<PlaceView, 'guests'>;
    expect(placeGuestsLine(g([0, 1]), 'Tonight')).toBe("Tonight: one of the inn's guests stopped by.");
    expect(placeGuestsLine(g([2, 3]), 'Last evening')).toBe(
      "Last evening: three of the inn's guests stopped by.",
    );
    expect(placeGuestsLine(g([4, 0]), 'Tonight')).toBeNull();
    expect(placeGuestsLine(g(undefined), 'Tonight')).toBeNull();
  });

  it('says tonight show or band night from the draw part', () => {
    const parts = mockPlace({ id: 'host:1' }).parts;
    const at = (def: string, performance?: number, source: PlaceView['source'] = 'host') =>
      placePerformanceLine({ def, source, parts: { ...parts, performance } });
    expect(at('theater', 15)).toBe('A show is on tonight: it adds 15 to the draw.');
    expect(at('bandstand', content.tourism.bandDraw)).toBe(
      `Band night tonight: it adds ${content.tourism.bandDraw} to the draw.`,
    );
    expect(at('bandstand', content.tourism.bandDraw + content.tourism.bandmasterDraw)).toContain(
      'with the bandmaster up front',
    );
    // The page's green keeps the band night its bandstand held alone.
    expect(content.patternById.has('bandstand-on-green')).toBe(true);
    expect(at('bandstand-on-green', content.tourism.bandDraw, 'site')).toBe(
      `Band night tonight: it adds ${content.tourism.bandDraw} to the draw.`,
    );
    expect(at('theater', 0)).toBeNull();
    expect(at('theater', undefined)).toBeNull();
    expect(at('theater', 15, 'seats')).toBeNull();
  });
});

describe('every Town line', () => {
  const lines = everyLine();

  it('is warm prose: no em dash, no exclamation, no doubled punctuation, one sentence end', () => {
    expect(lines.length).toBeGreaterThan(80);
    for (const l of lines) {
      expect(l, l).not.toMatch(/\u2014|\u2013|!/);
      expect(l, l).not.toMatch(/[.,;:]{2,}|\.\s*\./);
      expect(l, l).not.toMatch(/\s{2,}|\s[.,;:]/);
      expect(l, l).toMatch(/[.]$/);
      expect(l, l).toMatch(/^[A-Z{]/);
    }
  });

  it('never speaks of a partner, so a solo valley reads them as they are', () => {
    for (const l of lines)
      expect(l, l).not.toMatch(/partner|both of you|the two of you|you both|\bBo\b|\bAda\b/i);
  });
});
