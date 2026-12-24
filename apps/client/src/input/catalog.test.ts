import { content, type BuildingDef } from '@qoti/content';
import { DEMAND_KINDS } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { mockView } from '../ui/mocks/session';
import { Mirror } from '../state/mirror';
import { zoneOpen } from '../ui/village';
import {
  BRUSHES,
  brushOfZone,
  buildingChoices,
  ledgerShelf,
  ledgerShelves,
  SHOPS_STAND_IN,
  buildingGroup,
  costBlock,
  groupsOf,
  hearthGroup,
  lensOffering,
  decorChoices,
  laidByOf,
  earnHow,
  lockHint,
  shelfNews,
  teasableLater,
  buildingLock,
  eraMark,
  eraReached,
  mirrorEra,
} from './catalog';

function mirror(overrides: Parameters<typeof mockView>[0] = {}): Mirror {
  const m = new Mirror();
  m.load(mockView(overrides));
  return m;
}

describe('catalog', () => {
  it('offers buildings by valley mode, and only homely ones in the Hearth lens', () => {
    const standard = buildingChoices('standard', 'ledger').map((d) => d.id);
    expect(standard).toContain('windmill');
    // Businesses grow on zoned lots; the picker never offers them.
    for (const grown of ['workshop', 'farmstead', 'corner-shop']) expect(standard).not.toContain(grown);
    expect(standard).not.toContain('house');
    expect(standard).not.toContain('town-hall');
    const sandbox = buildingChoices('sandbox', 'ledger').map((d) => d.id);
    expect(sandbox).toContain('house');
    const hearth = buildingChoices('standard', 'hearth').map((d) => d.id);
    expect(hearth).toContain('cottage');
    expect(hearth).toContain('well');
    expect(hearth).not.toContain('windmill');
    // A building is in one lens's picker; the Ledger no longer lists the Hearth's.
    for (const id of ['cottage', 'well', 'garden-bed', 'stone-bridge', 'school', 'tavern'])
      expect(standard, id).not.toContain(id);
    for (const id of ['market-stall', 'market-square']) expect(hearth, id).not.toContain(id);
    expect(buildingGroup(content.buildingById.get('cottage')!)).toBe('homes');
    expect(buildingGroup(content.buildingById.get('well')!)).toBe('services');
    expect(buildingGroup(content.buildingById.get('windmill')!)).toBe('specialized');
    expect(buildingGroup(content.buildingById.get('apiary')!)).toBe('specialized');
  });

  // The table of which lens offers each building in a standard valley.
  const TABLE: Record<string, 'hearth' | 'ledger'> = {
    apiary: 'hearth',
    bandstand: 'hearth',
    'bath-house': 'hearth',
    beacon: 'hearth',
    'bell-tower': 'ledger',
    brickworks: 'ledger',
    'builders-yard': 'ledger',
    'cart-shed': 'ledger',
    cottage: 'hearth',
    fishery: 'ledger',
    'foresters-lodge': 'ledger',
    'garden-bed': 'hearth',
    gate: 'ledger',
    granary: 'ledger',
    'great-barn': 'ledger',
    herbalist: 'hearth',
    'herbalists-cottage': 'hearth',
    'market-square': 'ledger',
    'market-stall': 'ledger',
    'net-trap': 'ledger',
    palisade: 'ledger',
    'pit-trap': 'ledger',
    quarry: 'ledger',
    'river-dock': 'ledger',
    sawmill: 'ledger',
    school: 'hearth',
    'stone-bridge': 'hearth',
    'stone-wall': 'ledger',
    storehouse: 'ledger',
    tavern: 'hearth',
    // The Town's.
    clinic: 'hearth',
    glassworks: 'ledger',
    inn: 'hearth',
    library: 'hearth',
    lighthouse: 'hearth',
    'post-office': 'ledger',
    'printing-press': 'ledger',
    'steam-mill': 'ledger',
    theater: 'hearth',
    'town-hall': 'ledger',
    'trading-post': 'ledger',
    'village-sign': 'hearth',
    'watch-house': 'ledger',
    watchtower: 'ledger',
    well: 'hearth',
    windmill: 'ledger',
  };

  it('P8C: each building belongs to one lens by the table, and the table names every hand-placed def', () => {
    const placeable = content.buildings.filter((d) => !d.modes || d.modes.includes('standard'));
    for (const d of placeable) {
      if (d.grows && !d.grows.handPlaced) continue;
      expect(TABLE[d.id], `${d.id} is missing from the table`).toBeDefined();
      expect(lensOffering(d), d.id).toBe(TABLE[d.id]);
    }
    for (const id of Object.keys(TABLE)) expect(content.buildingById.has(id), id).toBe(true);
  });

  it('P8C: in a standard valley every hand-placeable def is in exactly one lens picker, and none is lost', () => {
    const ledger = new Set(buildingChoices('standard', 'ledger', true).map((d) => d.id));
    const hearth = new Set(buildingChoices('standard', 'hearth', true).map((d) => d.id));
    for (const id of ledger) expect(hearth.has(id), `${id} in both`).toBe(false);
    for (const d of content.buildings) {
      if (d.modes && !d.modes.includes('standard') && d.id !== 'town-hall') continue;
      if (d.grows && !d.grows.handPlaced) continue;
      expect(ledger.has(d.id) || hearth.has(d.id), `${d.id} is in neither`).toBe(true);
    }
    // Sandbox and creative valleys keep today's lists.
    expect(buildingChoices('sandbox', 'ledger').map((d) => d.id)).toContain('well');
    expect(buildingChoices('sandbox', 'hearth').map((d) => d.id)).not.toContain('windmill');
  });

  it('P8C: the Hearth files its buildings under Places, then By hand', () => {
    const hearth = buildingChoices('standard', 'hearth');
    expect(groupsOf(hearth, 'standard')).toEqual(['places', 'byhand']);
    expect(hearthGroup(content.buildingById.get('cottage')!)).toBe('byhand');
    expect(hearthGroup(content.buildingById.get('herbalists-cottage')!)).toBe('byhand');
    expect(hearthGroup(content.buildingById.get('well')!)).toBe('places');
    // Places first, so the picker opens on them.
    expect(hearth[0]!.category).not.toBe('home');
    const homes = hearth.map((d) => d.category === 'home');
    expect(homes.indexOf(true)).toBeGreaterThan(homes.lastIndexOf(false));
  });

  it('shelves every specialized building as Specialized', () => {
    const specialized = content.buildings.filter((d) => d.specialized);
    // 15: the steam mill and the Glassworks are specialized too.
    expect(specialized.length).toBe(15);
    for (const d of specialized) {
      expect(buildingGroup(d), d.id).toBe('specialized');
      expect(ledgerShelf(d), d.id).toBe('specialized');
    }
  });

  it('puts every Ledger-placeable building on exactly one shelf, in every mode', () => {
    for (const mode of ['standard', 'sandbox'] as const) {
      const placeable = buildingChoices(mode, 'ledger', true);
      expect(placeable.length).toBeGreaterThan(10);
      for (const d of placeable) {
        const shelves = ledgerShelves(mode).filter((s) => s !== 'zones' && ledgerShelf(d) === s);
        expect(shelves, `${mode} ${d.id}`).toHaveLength(1);
        // Specialized defs stand on Specialized and nothing else does.
        expect(ledgerShelf(d) === 'specialized', d.id).toBe(!!d.specialized);
      }
    }
    // Hand-placed homes (the Hearth's now) would ride at the end of Services, never a shelf of their own.
    expect(ledgerShelf(content.buildingById.get('cottage')!)).toBe('services');
    // The Zones shelf is for standard valleys, where zoning exists.
    expect(ledgerShelves('standard')).toEqual(['zones', 'specialized', 'services']);
    expect(ledgerShelves('sandbox')).toEqual(['specialized', 'services']);
  });

  it('has a brush for each demand bar, in demand order, and each zone belongs to one brush', () => {
    expect(BRUSHES.map((b) => b.kind)).toEqual(DEMAND_KINDS);
    for (const z of content.zones) expect(brushOfZone(z.id), z.id).toBeDefined();
    expect(brushOfZone('homes-medium')?.kind).toBe('homes');
  });

  it('the Shops card is the Market Stall before Village, and the Shops brush from Village', () => {
    expect(content.buildingById.get(SHOPS_STAND_IN)).toBeDefined();
    expect(zoneOpen('hamlet', 'shops')).toBe(false);
    expect(zoneOpen('village', 'shops')).toBe(true);
    // The stall needs no rank, so the stand-in is always placeable.
    expect(buildingLock(mirror(), content.buildingById.get(SHOPS_STAND_IN)!)).toBeNull();
    // Townhouses wait for the same rank (the Homes card shows its second density only then).
    expect(zoneOpen('hamlet', 'homes-medium')).toBe(false);
    expect(zoneOpen('village', 'homes-medium')).toBe(true);
  });

  it('explains a refusal by coins or lean times before the sim has to', () => {
    const m = mirror();
    expect(costBlock(m, { coins: 50 })).toBeNull();
    expect(costBlock(m, { coins: 5000 })).toBe('CANNOT_AFFORD');
    const lean = mirror({
      budget: { treasury: -100, leanTimes: true, today: [], yesterday: [], season: [], lastSeason: null },
    });
    expect(costBlock(lean, { coins: 1 })).toBe('LEAN_TIMES');
    const creative = mirror({ settings: { ...mockView().settings, mode: 'sandbox' } });
    expect(costBlock(creative, { coins: 5000 })).toBeNull();
  });

  it('keeps Pattern Book decor locked in standard valleys until unlocked, with the hint', () => {
    const m = mirror();
    const choices = decorChoices(m, 'hearth', false);
    expect(choices.find((c) => c.def.id === 'birdbath')?.locked).toBe(true);
    expect(choices.find((c) => c.def.id === 'curved-bench')?.locked).toBe(false);
    expect(choices.find((c) => c.def.id === 'bench')?.locked).toBe(false);
    // Locked pieces sort last.
    expect(choices[choices.length - 1]!.locked).toBe(true);
    // Hinted pattern: the hint shows. Unhinted: a promise of one.
    expect(lockHint(m, 'hanging-lantern')).toContain(content.patternById.get('lantern-walk')!.hint);
    expect(lockHint(m, 'birdbath')).toContain('nobody has a hint for yet');
    const creative = mirror({ settings: { ...mockView().settings, mode: 'sandbox' } });
    expect(decorChoices(creative, 'hearth', false).every((c) => !c.locked)).toBe(true);
    expect(decorChoices(m, 'hearth', true).map((c) => c.def.id)).toContain('fence');
  });

  it('puts what the valley laid by first, open and free, and keeps what is the valley’s own off the shelf', () => {
    const m = mirror();
    expect(decorChoices(m, 'hearth', false).some((c) => c.def.tags.includes('valley-own'))).toBe(false);
    const wilds = { powers: [], moves: [], past: [], bed: [] };
    m.wilds.value = {
      ...wilds,
      laidBy: [
        ['birdbath', 1],
        ['gravel-heap', 2],
      ],
    };
    const [first, second, third] = decorChoices(m, 'hearth', false);
    expect(new Set([first!.def.id, second!.def.id])).toEqual(new Set(['birdbath', 'gravel-heap']));
    for (const c of [first!, second!])
      expect(c).toMatchObject({ locked: false, laid: laidByOf(m, c.def.id) });
    expect(third!.laid).toBeUndefined();
    // One that has gone down again is locked again, or gone.
    m.wilds.value = { ...wilds, laidBy: [] };
    expect(decorChoices(m, 'hearth', false).find((c) => c.def.id === 'birdbath')?.locked).toBe(true);
  });

  it('says how every locked piece is earned, in a short label and one warm line (P5H)', () => {
    const m = mirror();
    const how = (id: string) => earnHow(m, content.decorById.get(id)!);
    expect(how('sundial')).toEqual({
      label: 'A feat: Balanced Books',
      line: content.decorById.get('sundial')!.earn,
    });
    expect(how('dovecote').label).toBe('With the Village Charter');
    expect(how('birdbath').label).toBe('In the Pattern Book');
    expect(how('birdbath').line).toBe(lockHint(m, 'birdbath'));
    expect(how('ornamental-tree').line).toContain('master forester');
    expect(how('brazier').line).toBe('Comes with the Village Charter.');
    // A memorial waits on its trouble, and says so in its own words.
    expect(how('wolf-stone')).toEqual({
      label: 'Left by trouble',
      line: content.decorById.get('wolf-stone')!.earn,
    });
    // Every locked piece outside the festival shed has a path: none says only "in time". (A lean's
    // landmark comes with the valley and is never on the picker: P12H. Nor is what the river, the wood and
    // the hill leave where they have been, nor what goes up by itself for something that took two.)
    const NOBODY_PLACES = ['lean-landmark', 'plaque', 'valley-own'];
    for (const d of content.decor.filter(
      (x) => x.locked && !x.festival && !x.tags.some((t) => NOBODY_PLACES.includes(t)),
    )) {
      const h = how(d.id);
      expect(h.label, d.id).not.toBe('In time');
      expect(h.line, d.id).not.toMatch(/\u2014/);
    }
    const choices = decorChoices(m, 'hearth', false);
    expect(choices.find((c) => c.def.id === 'gazebo')?.hint).toBe(content.decorById.get('gazebo')!.earn);
    // The open three are open from the first day.
    for (const id of ['bird-table', 'log-seat', 'wishing-well'])
      expect(choices.find((c) => c.def.id === id)?.locked, id).toBe(false);
  });

  it('notices pieces newly off the locked shelf, but not on the first look (P5H)', () => {
    const first = shelfNews(null, ['brazier', 'cottage']);
    expect([...first.open]).toEqual(['brazier']);
    expect(first.fresh).toEqual([]);
    const next = shelfNews(first.open, ['brazier', 'cottage', 'sundial', 'bench']);
    expect(next.fresh.map((d) => d.id)).toEqual(['sundial']);
    expect(shelfNews(next.open, ['brazier', 'sundial']).fresh).toEqual([]);
  });

  it('does not tease buildings for a rank whose Charter does not exist (no dead end)', () => {
    const wall = content.buildingById.get('stone-wall')!;
    expect(wall.requires?.rank).toBe('town');
    // The Town Charter exists now, so the Town's buildings are teased; the City's do not exist yet.
    expect(content.charters.some((c) => c.rank === 'town')).toBe(true);
    expect(content.charters.some((c) => c.rank === 'city')).toBe(false);
    const later: BuildingDef = { ...wall, id: 'a-city-building', requires: { rank: 'city' } };
    const village = content.buildings.filter((b) => b.requires?.rank === 'village');
    expect(village.length).toBeGreaterThan(0);
    const teased = teasableLater([later, wall, ...village]).map((d) => d.id);
    expect(teased).not.toContain('a-city-building');
    expect(teased.sort()).toEqual([wall, ...village].map((d) => d.id).sort());
    // And the locked-in-the-picker behavior is unchanged: the wall still reports its rank lock.
    expect(buildingLock(mirror(), wall)?.kind).toBe('rank');
  });

  describe('the pickers by era', () => {
    const eraMirror = (era: 'old' | 'steam' | 'bright') => {
      const m = mirror();
      m.era.value = { era, since: 1, opens: { hearth: [], ledger: [] } };
      return m;
    };
    const lenses = ['hearth', 'ledger'] as const;
    const offered = (era: 'old' | 'steam' | 'bright') =>
      new Set(lenses.flatMap((l) => buildingChoices('standard', l, false, era).map((d) => d.id)));
    const later = content.buildings.filter((d) => d.eras && eraMark(d));

    it('reads the Old Age from a Mirror with no era, and follows the sim rule', () => {
      expect(mirrorEra(mirror())).toBe('old');
      expect(mirrorEra(eraMirror('steam'))).toBe('steam');
      expect(eraReached('old', undefined)).toBe(true);
      expect(eraReached('old', [])).toBe(true);
      expect(eraReached('old', ['steam'])).toBe(false);
      expect(eraReached('steam', ['steam'])).toBe(true);
      expect(eraReached('bright', ['steam'])).toBe(true);
      expect(eraReached('steam', ['bright', 'steam'])).toBe(true);
      expect(eraReached('old', ['old', 'steam'])).toBe(true);
    });

    it('offers no building of a later era in the Old Age, and every one in its era', () => {
      expect(later.length).toBeGreaterThan(0);
      const old = offered('old');
      for (const d of later) expect(old.has(d.id), d.id).toBe(false);
      const steam = offered('steam');
      for (const d of later) {
        const placeable = lenses.some((l) => buildingChoices('standard', l, false, 'steam').includes(d));
        expect(placeable, d.id).toBe(true);
        expect(steam.has(d.id), d.id).toBe(true);
      }
      // Older pieces stay: everything offered in the Old Age is offered in every later era.
      for (const id of old) {
        expect(steam.has(id), id).toBe(true);
        expect(offered('bright').has(id), id).toBe(true);
      }
      // No era given: no filtering (sandbox valleys have no era gate).
      expect(buildingChoices('standard', 'ledger').length).toBeGreaterThanOrEqual(
        buildingChoices('standard', 'ledger', false, 'old').length,
      );
      const sandbox = buildingChoices('sandbox', 'ledger', false, 'old').map((d) => d.id);
      expect(sandbox).toEqual(buildingChoices('sandbox', 'ledger').map((d) => d.id));
    });

    it('offers no decor of a later era in the Old Age, and every one in its era', () => {
      const laterDecor = content.decor.filter((d) => d.eras && eraMark(d));
      expect(laterDecor.length).toBeGreaterThan(0);
      const ids = (era: 'old' | 'steam' | 'bright') => {
        const m = eraMirror(era);
        return new Set(
          [false, true].flatMap((linear) =>
            lenses.flatMap((l) => decorChoices(m, l, linear).map((c) => c.def.id)),
          ),
        );
      };
      const old = ids('old');
      for (const d of laterDecor) expect(old.has(d.id), d.id).toBe(false);
      const steam = ids('steam');
      for (const d of laterDecor) expect(steam.has(d.id), d.id).toBe(true);
      for (const id of old) expect(steam.has(id), id).toBe(true);
    });

    it('marks exactly the defs whose earliest era is past the Old Age', () => {
      for (const d of [...content.buildings, ...content.decor]) {
        const first = d.eras?.length ? d.eras.map((e) => ['old', 'steam', 'bright'].indexOf(e)) : [0];
        const past = Math.min(...first) > 0;
        expect(eraMark(d) !== null, d.id).toBe(past);
      }
      const mark = eraMark(content.buildingById.get('steam-mill')!);
      expect(mark?.short).toBe('Steam');
      expect(mark?.title).toBe('Of the Age of Steam');
    });

    it('teases every placeable Town building as "At Town rank" in a Village, in its own lens', () => {
      const m = mirror();
      const townDefs = content.buildings.filter(
        (d) => d.requires?.rank === 'town' && !d.eras?.length && (!d.modes || d.modes.includes('standard')),
      );
      expect(townDefs.length).toBeGreaterThan(0);
      for (const d of townDefs) {
        // Grown-only defs come up on lots, not from a picker.
        if (d.grows && !d.grows.handPlaced) continue;
        const lens = lensOffering(d);
        const choices = buildingChoices('standard', lens, false, 'old');
        expect(
          choices.map((c) => c.id),
          d.id,
        ).toContain(d.id);
        const lock = buildingLock(m, d);
        expect(lock?.kind, d.id).toBe('rank');
        expect(lock?.text, d.id).toBe('At Town rank');
        const teased = teasableLater(choices.filter((c) => buildingLock(m, c)?.kind === 'rank'));
        expect(
          teased.map((c) => c.id),
          d.id,
        ).toContain(d.id);
      }
      // The era's buildings are hidden, not teased, until their era arrives.
      const tease = teasableLater(buildingChoices('standard', 'ledger', false, 'old')).map((d) => d.id);
      for (const d of later) expect(tease, d.id).not.toContain(d.id);
    });

    it('keeps an innovation-gated building of the era greyed with its reason once its era is here', () => {
      const m = eraMirror('steam');
      const mill = content.buildingById.get('steam-mill')!;
      const lock = buildingLock(m, mill);
      expect(lock).not.toBeNull();
      expect(['rank', 'innovation']).toContain(lock!.kind);
    });
  });
});
