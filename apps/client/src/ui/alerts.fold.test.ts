// @vitest-environment happy-dom
// A feed never says a thing twice. Identical idle lines fold into one counted line at the
// source, gap rows come in both lenses, and across every fixture no two lines of a lens read alike.
import { BuildingStatus, TICKS_PER_DAY, type BuildingView, type GapsView, type Lens } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { alertsForLens, computeAlerts, foldSame, type Alert } from './alerts';
import { pluralName } from './format';
import {
  gapAlerts,
  gapLabel,
  gapPinWords,
  gapSpot,
  PIN_MIN_SCALE,
  pinGlyph,
  pinSeen,
  slipStack,
} from './gaps';
import { mockSession, mockVillageSession, mockSeasonsSession, type MockSession } from './mocks/session';
import { overlayEveningMocks } from './mocks/evening';

function idle(id: number, def: string, status: number): BuildingView {
  return {
    id,
    def,
    x: 30 + id,
    z: 30,
    rot: 0,
    builtBy: 0,
    handmade: false,
    stage: 'built',
    foundation: false,
    rt: {
      jobs: 2,
      workers: 2,
      present: 0,
      status,
      condition: 100,
      paused: false,
      progress: 0,
      input: [],
      output: [],
      store: [],
    },
  };
}

const feed = (mock: MockSession, lens: Lens, seat = 0): Alert[] =>
  alertsForLens(computeAlerts(mock.session.mirror, [], { seat }), lens, new Set());

describe('pluralName', () => {
  it('pluralizes the last word, sensibly', () => {
    expect(pluralName("Forester's lodge")).toBe("Forester's lodges");
    expect(pluralName('Cottage')).toBe('Cottages');
    expect(pluralName('Market stall')).toBe('Market stalls');
    expect(pluralName('Bakery')).toBe('Bakeries');
    expect(pluralName('Granary')).toBe('Granaries');
    expect(pluralName('Bath House')).toBe('Bath Houses');
    expect(pluralName('Sawmill')).toBe('Sawmills');
    expect(pluralName('Hives')).toBe('Hives');
    expect(pluralName('Brickworks')).toBe('Brickworks');
    expect(pluralName('Glass')).toBe('Glasses');
    expect(pluralName('Key')).toBe('Keys');
  });
});

describe('identical idle lines fold', () => {
  const trees = BuildingStatus.noTrees;
  const lodges = (n: number, mock = mockSession()) => {
    const m = mock.session.mirror;
    m.buildings.clear();
    for (let i = 1; i <= n; i++) m.buildings.set(i, idle(i, 'foresters-lodge', trees));
    return mock;
  };

  it('three idle lodges read as one counted town line, to the first of them', () => {
    const lines = feed(lodges(3), 'ledger').filter((a) => a.key.startsWith('trouble-'));
    expect(lines.map((a) => a.text)).toEqual(["3 forester's lodges find no trees"]);
    expect(lines[0]!.action).toEqual({ kind: 'building', id: 1 });
  });

  it('one or two lodges have no line: their signs say it (P4C)', () => {
    for (const n of [1, 2]) {
      const lines = feed(lodges(n), 'ledger').filter(
        (a) => a.key.startsWith('trouble-') || a.key.startsWith('idle-'),
      );
      expect(lines).toEqual([]);
    }
  });

  it('keeps one line per trouble, however many kinds of building share it', () => {
    const mock = mockSession();
    const m = mock.session.mirror;
    m.buildings.clear();
    const defs = ['foresters-lodge', 'granary', 'quarry', 'windmill', 'market-stall'];
    let id = 1;
    for (const d of defs) {
      m.buildings.set(id, idle(id, d, trees));
      id++;
      m.buildings.set(id, idle(id, d, trees));
      id++;
    }
    const lines = feed(mock, 'ledger').filter((a) => a.key.startsWith('trouble-'));
    expect(lines.map((a) => a.text)).toEqual(['10 workplaces find no trees']);
  });

  it('foldSame keeps one of any two same-lens lines that read alike', () => {
    const a: Alert = { key: 'a', lens: 'ledger', tone: 'quiet', icon: 'x', text: 'Same.' };
    const folded = foldSame([a, { ...a, key: 'b' }, { ...a, key: 'c', lens: 'hearth' }]);
    expect(folded.map((x) => `${x.lens}:${x.key}`)).toEqual(['ledger:a', 'hearth:c']);
  });
});

describe('gap rows', () => {
  it("folds the evening's open gaps into one line that opens the Town Book", () => {
    const mock = mockSession();
    const m = mock.session.mirror;
    overlayEveningMocks(mock.session);
    const first = m.gaps.value!.open[0]!;
    m.gaps.value = {
      ...m.gaps.value!,
      open: [first, { ...first, id: first.id + 100, text: 'Another gap.' }],
    };
    const open = m.gaps.value.open;
    for (const lens of ['hearth', 'ledger'] as const) {
      const rows = feed(mock, lens).filter((a) => a.key.startsWith('gap'));
      expect(rows.filter((a) => !a.key.startsWith('gap-closed-')).map((a) => a.key)).toEqual(['gaps-open']);
      const row = rows.find((a) => a.key === 'gaps-open')!;
      expect(row.text).toBe(`${open.length} gaps this evening`);
      expect(row.action).toEqual({ kind: 'panel', panel: 'town-book' });
      for (const g of open) expect(row.title).toContain(g.text);
    }
  });

  it('tells three of a long evening and counts the others, however many there are', () => {
    const mock = mockSession();
    const m = mock.session.mirror;
    overlayEveningMocks(mock.session);
    const first = m.gaps.value!.open[0]!;
    const eighteen = Array.from({ length: 18 }, (_, i) => ({
      ...first,
      id: 500 + i,
      lane: i === 9 ? ('ledger' as const) : ('hearth' as const),
      text: `Gap ${i}.`,
    }));
    m.gaps.value = { ...m.gaps.value!, open: eighteen };
    const row = feed(mock, 'hearth').find((a) => a.key === 'gaps-open')!;
    const lines = row.title!.split('\n');
    // The Ledger's own first, as its pin does (gapMarks), then the rest in turn.
    expect(lines).toEqual(['Gap 9.', 'Gap 0.', 'Gap 1.', 'And 15 more.', 'Click to open the Town Book.']);
  });

  it('keeps a lone gap as its own line, with what would close it, and clicks to its place', () => {
    const mock = mockSession();
    const m = mock.session.mirror;
    overlayEveningMocks(mock.session);
    const g = m.gaps.value!.open[0]!;
    m.gaps.value = { ...m.gaps.value!, open: [g] };
    for (const lens of ['hearth', 'ledger'] as const) {
      const row = feed(mock, lens).find((a) => a.key === `gap-${g.id}`)!;
      expect(row.text).toBe(g.text);
      expect(row.short).toBe(gapLabel(g));
      expect(row.note).toBe(g.closes);
      expect(row.title).toContain(g.closes);
      expect(row.tone).toBe(g.lane === 'ledger' ? 'warn' : 'news');
      expect(row.action).toEqual({ kind: 'place', ...gapSpot(g) });
    }
  });

  it('shows a gap closed today once, crediting the closer by name', () => {
    const mock = mockSession();
    const m = mock.session.mirror;
    overlayEveningMocks(mock.session);
    const closed = m.gaps.value!.closed[0]!;
    const name = m.seats.value.find((s) => s.seat === 1)!.name;
    const rows = feed(mock, 'ledger').filter((a) => a.key.startsWith('gap-closed-'));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.text).toBe(`Closed by ${name}: ${closed.text}`);
    expect(rows[0]!.tone).toBe('quiet');
    // A day later it is gone.
    m.tick.value += TICKS_PER_DAY;
    expect(gapAlerts(m, { seat: 0 }).filter((a) => a.key.startsWith('gap-closed-'))).toHaveLength(0);
  });

  it('says nothing without gaps', () => {
    const mock = mockSession();
    mock.session.mirror.gaps.value = {
      open: [],
      closed: [],
      closedCount: 0,
      closedBySeat: [0, 0],
    } as GapsView;
    expect(gapAlerts(mock.session.mirror, { seat: 0 })).toEqual([]);
  });

  it('gives each gap kind a glyph for its pin and its words for the hover', () => {
    for (const kind of ['nothingToSell', 'nobodyPasses', 'nowhereToGo', 'shortOfSupplies'] as const) {
      expect(pinGlyph({ kind })).toMatch(/^[a-z]+$/);
    }
    expect(gapPinWords({ text: 'A.', closes: 'B.' })).toBe('A.\nB.');
    // Pins hide once the valley is too far away to read them.
    expect(pinSeen(PIN_MIN_SCALE - 1)).toBe(false);
    expect(pinSeen(PIN_MIN_SCALE)).toBe(true);
  });

  it('labels a tag by what the gap is, short and whole', () => {
    expect(gapLabel({ kind: 'nowhereToGo' })).toBe('Nowhere to go of an evening');
    for (const kind of ['nothingToSell', 'nobodyPasses', 'nowhereToGo', 'shortOfSupplies'] as const)
      expect(gapLabel({ kind }).length).toBeLessThanOrEqual(28);
  });

  it('piles the slips of gaps on one tile, each above the one below, by id (R3X)', () => {
    // The chair's well: nothing to sell and running short on one tile, one slip hid the other.
    const stack = slipStack([
      { id: 9, tile: 500 },
      { id: 4, tile: 500 },
      { id: 7, tile: 501 },
      { id: 12, tile: 500 },
    ]);
    expect([...stack].sort((a, b) => a[0] - b[0])).toEqual([
      [4, 0],
      [7, 0],
      [9, 1],
      [12, 2],
    ]);
  });
});

describe('no two feed lines read the same', () => {
  const cases: [string, () => Promise<MockSession>][] = [
    ['hamlet', () => Promise.resolve(mockSession())],
    ['hamlet with the evening', () => Promise.resolve(withEvening(mockSession()))],
    ['village', () => Promise.resolve(mockVillageSession(0, { charter: true }))],
    [
      'village with the evening',
      () => Promise.resolve(withEvening(mockVillageSession(0, { charter: true }))),
    ],
    ['winter', () => mockSeasonsSession('winter')],
    ['winter with the evening', async () => withEvening(await mockSeasonsSession('winter'))],
  ];
  function withEvening(mock: MockSession): MockSession {
    overlayEveningMocks(mock.session);
    return mock;
  }
  for (const [name, make] of cases) {
    it(`in ${name}, in both lenses and from both seats`, async () => {
      const mock = await make();
      for (const seat of [0, 1])
        for (const lens of ['hearth', 'ledger'] as const) {
          const texts = feed(mock, lens, seat).map((a) => a.text);
          expect(texts, `${name} ${lens} seat ${seat}`).toEqual([...new Set(texts)]);
          const keys = feed(mock, lens, seat).map((a) => a.key);
          expect(keys).toEqual([...new Set(keys)]);
        }
    });
  }
});
