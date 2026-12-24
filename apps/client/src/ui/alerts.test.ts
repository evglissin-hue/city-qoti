// @vitest-environment happy-dom
// The Ledger's feed says what the town is waiting for (sites, zones, builders, hands), each
// line with something to click. Words, order, keys and the click on a zone line. One building's
// own trouble is a sign over its roof, not a feed line; three or more sharing one make one town line.
import {
  BuildingStatus,
  type BalancesView,
  type BuildingView,
  type DemandBarView,
  type DemandKind,
  type DemandReason,
  TICKS_PER_DAY,
} from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { alertsForLens, computeAlerts, FEED_FIT } from './alerts';
import { mockSession, type MockSession } from './mocks/session';
import { AlertsPanel, FEED_AT_REST } from './panels/Alerts';
import { TURN_OUT_MS } from './table/turn';
import { mount, settle, type Mounted } from './test/dom';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

const rt = (status: number, extra: Partial<NonNullable<BuildingView['rt']>> = {}) => ({
  jobs: 0,
  workers: 0,
  present: 0,
  status,
  condition: 100,
  paused: false,
  progress: 0,
  input: [],
  output: [],
  store: [],
  ...extra,
});

function site(id: number, needs: [string, number][], status: number): BuildingView {
  return {
    id,
    def: 'cottage',
    x: 10 + id,
    z: 10,
    rot: 0,
    builtBy: 0,
    handmade: false,
    stage: 'construction',
    foundation: false,
    rt: rt(status, { construction: { stage: 0, progress: 0, needs, delivered: [], priority: false } }),
  };
}

function built(id: number, def: string, status: number, jobs = 2): BuildingView {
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
    rt: rt(status, { jobs, workers: status & BuildingStatus.noWorkers ? 0 : jobs }),
  };
}

function bar(
  kind: DemandKind,
  value: number,
  lit: boolean,
  reasons: DemandReason[],
  why: string[],
): DemandBarView {
  return { kind, value, lit, reasons, why };
}

const QUIET_BARS = (): DemandBarView[] => [
  bar('homes', 0, false, [], []),
  bar('shops', 0, false, [], []),
  bar('workshops', 0, false, [], []),
  bar('farmland', 0, false, [], []),
];

/** A session with only the buildings, stocks and bars given: nothing else to make noise. */
function world(
  opts: {
    buildings?: BuildingView[];
    stock?: Record<string, number>;
    bars?: DemandBarView[];
    hour?: number;
  } = {},
): MockSession {
  const mock = mockSession();
  const m = mock.session.mirror;
  m.buildings.clear();
  for (const b of opts.buildings ?? []) m.buildings.set(b.id, b);
  m.stocks.value = {
    lines: m.stocks.value!.lines.map((l) => ({ ...l, stock: opts.stock?.[l.good] ?? 500 })),
  };
  m.demand.value = { bars: opts.bars ?? QUIET_BARS() };
  m.clock.value = { ...m.clock.value, hour: opts.hour ?? 10 };
  return mock;
}

const ledger = (mock: MockSession, dismissed = new Set<string>()) =>
  alertsForLens(computeAlerts(mock.session.mirror, [], { seat: 0 }), 'ledger', dismissed);
const texts = (mock: MockSession) => ledger(mock).map((a) => a.text);

const threeSites = (needs: [string, number][]) => [
  site(1, needs, BuildingStatus.waitingMaterials),
  site(2, needs, BuildingStatus.waitingMaterials),
  site(3, needs, BuildingStatus.waitingMaterials),
];

describe('sites waiting for materials', () => {
  it('leaves one or two sites to their own signs', () => {
    for (const n of [1, 2]) {
      const mock = world({
        buildings: threeSites([['timber', 12]]).slice(0, n),
        stock: { timber: 4 },
      });
      expect(ledger(mock).some((x) => x.key.startsWith('sites-materials'))).toBe(false);
    }
  });

  it('says three sites in one short line, with the maker and the carrier in the hover', () => {
    const mock = world({ buildings: threeSites([['timber', 12]]), stock: { timber: 4 } });
    const a = ledger(mock).find((x) => x.key.startsWith('sites-materials'))!;
    expect(a.text).toBe('3 sites wait for materials');
    expect(a.title).toBe("3 sites need 36 more timber; the stores hold 4. A Forester's lodge cuts timber.");
    expect(a.tone).toBe('warn');
    expect(a.icon).toBe('good:timber');
    expect(a.key).toBe('sites-materials-timber');
    expect(a.action).toEqual({ kind: 'building', id: 1 });
  });

  it('says several goods, worst shortfall first, and drops the stone-low line', () => {
    const mock = world({
      buildings: [
        site(1, [['timber', 30]], BuildingStatus.waitingMaterials),
        site(
          2,
          [
            ['timber', 12],
            ['stone', 10],
          ],
          BuildingStatus.waitingMaterials,
        ),
        site(3, [['timber', 0]], BuildingStatus.waitingMaterials),
      ],
      stock: { timber: 6, stone: 4 },
    });
    const all = ledger(mock);
    const a = all.find((x) => x.key.startsWith('sites-materials'))!;
    expect(
      a.title!.startsWith(
        "3 sites need 42 timber, 10 stone; 6 and 4 in store. A Forester's lodge cuts timber.",
      ),
    ).toBe(true);
    expect(a.key).toBe('sites-materials-stone+timber');
    // Stone is said once.
    expect(all.some((x) => x.key === 'stone-low')).toBe(false);
  });

  it('keeps the stone line when the sites line is not there to say it', () => {
    const mock = world({
      buildings: [site(1, [['stone', 12]], BuildingStatus.waitingMaterials)],
      stock: { stone: 2 },
    });
    const all = ledger(mock);
    expect(all.some((x) => x.key.startsWith('sites-materials'))).toBe(false);
    expect(all.some((x) => x.key === 'stone-low')).toBe(true);
  });

  it('names the carrier honestly when the treasury is empty or the rule is never', () => {
    const mock = world({ buildings: threeSites([['timber', 12]]), stock: { timber: 4 } });
    const m = mock.session.mirror;
    const title = () => ledger(mock).find((x) => x.key.startsWith('sites-materials'))!.title;
    m.balances.value = {
      lines: [{ family: 'materials', rule: 'never' }],
    } as unknown as BalancesView;
    expect(title()).toContain('The carrier is told never to buy materials.');
    m.town.value = { ...m.town.value!, treasury: 0 };
    expect(title()).toContain('The carrier buys none: the purse is empty.');
  });

  it('says nothing when the stores cover what the sites need', () => {
    const mock = world({ buildings: threeSites([['timber', 12]]), stock: { timber: 40 } });
    expect(ledger(mock).some((x) => x.key.startsWith('sites-materials'))).toBe(false);
  });
});

describe('sites waiting for a builder', () => {
  const sites = (n: number) =>
    Array.from({ length: n }, (_, i) => site(i + 1, [], BuildingStatus.waitingBuilders));

  it('speaks by day once three wait, and is quiet at night', () => {
    expect(ledger(world({ buildings: sites(2) })).some((x) => x.key === 'sites-builders')).toBe(false);
    const three = world({ buildings: sites(3) });
    const a = ledger(three).find((x) => x.key === 'sites-builders')!;
    expect(a.text).toBe('3 sites wait for a builder');
    expect(a.title).toBe("3 sites are waiting for a builder. A Builder's Yard adds more of them.");
    expect(a.tone).toBe('quiet');
    expect(a.action).toEqual({ kind: 'building', id: 1 });
    for (const hour of [7, 19, 23, 2]) {
      expect(ledger(world({ buildings: sites(3), hour })).some((x) => x.key === 'sites-builders')).toBe(
        false,
      );
    }
    expect(ledger(world({ buildings: sites(3), hour: 8 })).some((x) => x.key === 'sites-builders')).toBe(
      true,
    );
  });
});

describe('zones the town wants', () => {
  const lit = (kind: DemandKind, reasons: DemandReason[], why: string[]) =>
    QUIET_BARS().map((b) => (b.kind === kind ? bar(kind, 80, true, reasons, why) : b));

  it("asks for more zoned land with the sim's first reason", () => {
    const mock = world({
      bars: lit(
        'homes',
        [{ code: 'newcomers' }, { code: 'needsLand' }],
        [
          'Newcomers would come: there is work, and the town draws them.',
          'The town needs more zoned land for it.',
        ],
      ),
    });
    const a = ledger(mock).find((x) => x.key === 'zone-homes-needsLand')!;
    expect(a.text).toBe('Zone more Homes. Newcomers would come: there is work, and the town draws them.');
    expect(a.tone).toBe('warn');
    expect(a.action).toEqual({ kind: 'tool', tool: 'zone', variant: 'homes-low' });
  });

  it("says why a lit bar cannot be answered, in the zone's name", () => {
    const cases: [DemandKind, string, string, string, string][] = [
      [
        'farmland',
        'outOfReach',
        'Lots are free, but too far from any storehouse for the porters. Zone nearer, or build a storehouse by them.',
        "Farmland: free lots lie beyond the porters' reach. Zone nearer, or add a storehouse.",
        'farms',
      ],
      [
        'workshops',
        'unsuitable',
        'Lots are free, but none suits a maker of timber.',
        'Workshops: lots are free, but none suits a maker of timber.',
        'crafts',
      ],
      [
        'homes',
        'noRoad',
        'Land is zoned for it, but no street runs along it. Lots are cut along streets.',
        'Homes: land is zoned for it, but no street runs along it. Lots are cut along streets.',
        'street',
      ],
    ];
    for (const [kind, code, why, text, tool] of cases) {
      const mock = world({ bars: lit(kind, [{ code: 'newcomers' }, { code: code as never }], ['x', why]) });
      const a = ledger(mock).find((x) => x.key === `zone-${kind}-${code}`)!;
      expect(a.text).toBe(text);
      expect(a.action).toMatchObject({ kind: 'tool', tool: tool === 'street' ? 'street' : 'zone' });
    }
  });

  it('points Shops before the Village at the Market Stall', () => {
    const mock = world({
      bars: lit(
        'shops',
        [{ code: 'noOutlet' }, { code: 'marketStall' }],
        ['x', 'Shops open with the Village charter. Until then, a Market Stall does the job.'],
      ),
    });
    const a = ledger(mock).find((x) => x.key === 'zone-shops-marketStall')!;
    expect(a.text).toBe('Shops wait for the Village charter. Until then, a Market Stall does the job.');
    expect(a.action).toEqual({ kind: 'tool', tool: 'zone' });
  });

  it('keeps a quiet bar quiet', () => {
    expect(ledger(world()).some((x) => x.key.startsWith('zone-'))).toBe(false);
  });
});

describe('growth on its way or held', () => {
  const quiet = (kind: DemandKind, value: number, code: DemandReason, why: string) =>
    QUIET_BARS().map((b) => (b.kind === kind ? bar(kind, value, false, [code], [why]) : b));

  it('tells the Ledger when homes wait on good evenings (R2X), even with the bar at nothing', () => {
    const why =
      'Newcomers ask what there is to do of an evening, and nobody has an answer. Places to go would bring them.';
    const m = world({ bars: quiet('homes', 0, { code: 'quietEvenings', value: 0 }, why) });
    const a = ledger(m).find((x) => x.key === 'growth-homes-quietEvenings')!;
    expect(a.text.startsWith('Homes: newcomers')).toBe(true);
    expect(a.tone).toBe('quiet');
  });

  it('says when a free lot will start, and what holds one back', () => {
    const waiting = world({
      bars: quiet(
        'homes',
        40,
        { code: 'lotWaiting', value: 13 },
        'A lot is free and waiting. Building starts at 13:00.',
      ),
    });
    const a = ledger(waiting).find((x) => x.key === 'growth-homes-lotWaiting')!;
    expect(a.text).toBe('Homes: a lot is free and waiting. Building starts at 13:00.');
    expect(a.tone).toBe('quiet');

    const held = world({
      bars: quiet(
        'workshops',
        40,
        { code: 'materials', good: 'timber' },
        'A lot is free, but the stores are too short of timber to start on it.',
      ),
    });
    const b = ledger(held).find((x) => x.key === 'growth-workshops-materials')!;
    expect(b.text).toBe('Workshops: a lot is free, but the stores are too short of timber to start on it.');
    expect(b.tone).toBe('warn');

    const busy = world({
      bars: quiet(
        'homes',
        40,
        { code: 'sitesBusy', value: 3 },
        '3 sites are going up already. The next lot starts when one is done.',
      ),
    });
    expect(texts(busy)).toContain(
      'Homes: 3 sites are going up already. The next lot starts when one is done.',
    );
  });

  it('says nothing for hands, for a bar at zero, or for a lot waiting with no hour', () => {
    expect(
      ledger(world({ bars: quiet('homes', 40, { code: 'hands' }, 'Businesses already stand empty.') }))
        .length,
    ).toBe(0);
    expect(ledger(world({ bars: quiet('homes', 0, { code: 'sitesBusy', value: 3 }, 'x') })).length).toBe(0);
    expect(ledger(world({ bars: quiet('homes', 40, { code: 'lotWaiting' }, 'x') })).length).toBe(0);
  });
});

describe('hands', () => {
  const empty = (id: number, def: string) => built(id, def, BuildingStatus.noWorkers, 2);

  it('leaves one or two workplaces with nobody to their own signs', () => {
    for (const buildings of [[empty(1, 'granary')], [empty(1, 'granary'), empty(2, 'quarry')]]) {
      const all = ledger(world({ buildings }));
      expect(all.filter((x) => x.key.startsWith('trouble-') || x.key.startsWith('idle-'))).toHaveLength(0);
    }
  });

  it('says three of a kind in one short line, the long sentence in the hover', () => {
    const mock = world({ buildings: [empty(1, 'granary'), empty(2, 'granary'), empty(3, 'granary')] });
    const a = ledger(mock).find((x) => x.key === 'trouble-hands')!;
    expect(a.text).toBe('3 granaries want hands');
    expect(a.title).toBe(
      'Nobody works at the Granary, the Granary and the Granary yet. 6 jobs are open in town; more Homes bring more folk.',
    );
    expect(a.tone).toBe('quiet');
    expect(a.action).toEqual({ kind: 'building', id: 1 });
  });

  it('never suggests Homes while homes wait on good evenings (R2X), and points at the gap', () => {
    const quietWhy = 'Newcomers ask what there is to do of an evening, and nobody has an answer.';
    const bars = QUIET_BARS().map((b) =>
      b.kind === 'homes' ? bar('homes', 0, false, [{ code: 'quietEvenings', value: 0 }], [quietWhy]) : b,
    );
    const buildings = [empty(1, 'granary'), empty(2, 'quarry'), empty(3, 'market-stall')];
    const mock = world({ bars, buildings });
    const lines = ledger(mock).filter((x) => x.key === 'trouble-hands' || x.key.startsWith('growth-homes'));
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines)
      expect(`${l.text} ${l.title ?? ''}`).not.toMatch(/\bHomes bring\b|zone more Homes/i);
    expect(lines.find((x) => x.key === 'trouble-hands')!.title).toMatch(/somewhere to go of an evening/);
  });

  it('never suggests Homes while homes stand empty: it says what the families wait for', () => {
    const buildings = [empty(1, 'granary'), empty(2, 'quarry'), empty(3, 'market-stall')];
    for (const [want, says] of [
      ['food', /homes stand empty till there is food enough to share\.$/],
      ['larder', /homes stand empty till the larder could see one more to the thaw\.$/],
      ['pull', /homes stand empty till the valley is more inviting\.$/],
    ] as const) {
      const bars = QUIET_BARS().map((b) =>
        b.kind === 'homes' ? bar('homes', 0, false, [{ code: 'emptyHomes', value: 3, want }], ['why']) : b,
      );
      const line = ledger(world({ bars, buildings })).find((x) => x.key === 'trouble-hands')!;
      expect(line.title, want).toMatch(says);
      expect(line.title, want).not.toMatch(/more Homes/i);
    }
  });

  it('never says "0 jobs are open" beside a workplace with nobody', () => {
    const mock = world({ buildings: [built(1, 'granary', BuildingStatus.noWorkers, 0)] });
    const a = ledger(mock).find((x) => x.key === 'trouble-hands');
    if (a) expect(`${a.text} ${a.title ?? ''}`).not.toMatch(/\b0 jobs/);
  });

  it('groups several of different kinds as workplaces, and keeps the names for the hover', () => {
    const three = world({ buildings: [empty(1, 'granary'), empty(2, 'market-stall'), empty(3, 'quarry')] });
    expect(ledger(three).find((x) => x.key === 'trouble-hands')!.text).toBe('3 workplaces want hands');
    const five = world({
      buildings: [
        empty(1, 'granary'),
        empty(2, 'market-stall'),
        empty(3, 'quarry'),
        empty(4, 'granary'),
        empty(5, 'granary'),
      ],
    });
    const line = ledger(five).find((x) => x.key === 'trouble-hands')!;
    expect(line.text).toBe('5 workplaces want hands');
    // The names are for the hover: up to three, then the count.
    expect(line.title).toBe(
      'Nobody works at the Granary, the Market stall, the Quarry and 2 more yet. 10 jobs are open in town; more Homes bring more folk.',
    );
  });

  it('counts each trouble on its own: three with no hands and three with no trees are two lines', () => {
    const mock = world({
      buildings: [1, 2, 3].map((i) =>
        built(i, 'foresters-lodge', BuildingStatus.noWorkers | BuildingStatus.noTrees),
      ),
    });
    const keys = ledger(mock).map((x) => x.key);
    expect(keys).toContain('trouble-hands');
    expect(keys).toContain('trouble-trees');
    expect(ledger(mock).find((x) => x.key === 'trouble-trees')!.text).toBe(
      "3 forester's lodges find no trees",
    );
  });
});

describe('troubles that belong to one building', () => {
  it('never reach the feed as a line of their own, however many buildings have them', () => {
    const bits = [
      BuildingStatus.noWorkers,
      BuildingStatus.missingInput,
      BuildingStatus.outputFull,
      BuildingStatus.noRoad,
      BuildingStatus.noPorters,
      BuildingStatus.noTrees,
      BuildingStatus.noFields,
    ];
    for (const bit of bits) {
      for (const n of [1, 2, 3, 6]) {
        const buildings = Array.from({ length: n }, (_, i) => built(i + 1, 'granary', bit, 2));
        const all = ledger(world({ buildings }));
        expect(
          all.filter(
            (x) => x.key.startsWith('idle-') || x.key.startsWith('short-') || x.key === 'hands-empty',
          ),
          `${bit} x${n}`,
        ).toHaveLength(0);
        // The town hears at three, and only in one line per kind.
        expect(
          all.some((x) => x.key.startsWith('trouble-')),
          `${bit} x${n}`,
        ).toBe(n >= 3);
      }
    }
  });
});

describe('fit', () => {
  it('keeps every line within what three lines of the panel hold, even with the longest names', () => {
    const bars = QUIET_BARS();
    bars[2] = bar(
      'workshops',
      80,
      true,
      [{ code: 'newcomers' }, { code: 'outOfReach' }],
      [
        'Newcomers would come: there is work, and the town draws them.',
        'Lots are free, but too far from any storehouse for the porters. Zone nearer, or build a storehouse by them.',
      ],
    );
    bars[3] = bar(
      'farmland',
      80,
      true,
      [{ code: 'newcomers' }, { code: 'needsLand' }],
      ['Newcomers would come: there is work, and the town draws them.', 'x'],
    );
    bars[0] = bar(
      'homes',
      40,
      false,
      [{ code: 'materials', good: 'firewood' }],
      ['A lot is free, but the stores are too short of firewood to start on it.'],
    );
    const mock = world({
      buildings: [
        site(1, [['timber', 120]], BuildingStatus.waitingMaterials),
        site(
          2,
          [
            ['stone', 100],
            ['firewood', 90],
          ],
          BuildingStatus.waitingMaterials,
        ),
        site(3, [], BuildingStatus.waitingBuilders),
        built(4, 'market-stall', BuildingStatus.noWorkers),
        built(5, 'granary', BuildingStatus.noWorkers),
      ],
      stock: { timber: 6, stone: 4, firewood: 2 },
      bars,
    });
    for (const a of ledger(mock)) expect(a.text.length, a.text).toBeLessThanOrEqual(FEED_FIT);
  });
});

/** Three of a trouble: the town hears of it. */
const three = (firstId: number, def: string, status: number, jobs = 2): BuildingView[] =>
  [0, 1, 2].map((i) => built(firstId + i, def, status, jobs));
const threeBuilders = (firstId: number): BuildingView[] =>
  [0, 1, 2].map((i) => site(firstId + i, [], BuildingStatus.waitingBuilders));

describe('order and keys', () => {
  it('runs zones, one line per shared trouble, sites, growth', () => {
    const bars = QUIET_BARS();
    bars[0] = bar('homes', 80, true, [{ code: 'needsLand' }], ['Newcomers would come.']);
    bars[1] = bar(
      'shops',
      30,
      false,
      [{ code: 'lotWaiting', value: 1 }],
      ['A lot is free and waiting. Building starts at 1:00.'],
    );
    const mock = world({
      buildings: [
        ...threeSites([['timber', 12]]),
        ...threeBuilders(4),
        ...three(7, 'granary', BuildingStatus.noWorkers),
        ...three(10, 'foresters-lodge', BuildingStatus.noTrees),
      ],
      stock: { timber: 4 },
      bars,
    });
    mock.session.mirror.town.value = { ...mock.session.mirror.town.value!, leanTimes: true };
    const keys = ledger(mock).map((a) => a.key.replace(/-\d.*$/, ''));
    expect(keys).toEqual([
      'lean',
      'zone-homes-needsLand',
      'trouble-hands',
      'trouble-trees',
      'sites-materials-timber',
      'sites-builders',
      'growth-shops-lotWaiting',
    ]);
  });

  it('keeps keys stable from one reading to the next, so a dismissal sticks', () => {
    const mock = world({
      buildings: [...threeSites([['timber', 12]]), ...three(7, 'granary', BuildingStatus.noWorkers)],
      stock: { timber: 4 },
    });
    const before = ledger(mock);
    // Numbers move, the keys do not.
    const m = mock.session.mirror;
    m.stocks.value = {
      lines: m.stocks.value!.lines.map((l) => ({ ...l, stock: l.good === 'timber' ? 9 : l.stock })),
    };
    m.buildings.set(20, built(20, 'granary', BuildingStatus.noWorkers));
    const after = ledger(mock);
    for (const k of ['sites-materials-timber', 'trouble-hands']) {
      expect(after.some((a) => a.key === k)).toBe(true);
      expect(before.some((a) => a.key === k)).toBe(true);
    }
    expect(ledger(mock, new Set(['trouble-hands'])).some((a) => a.key === 'trouble-hands')).toBe(false);
  });
});

describe('the panel', () => {
  it('selects the zone brush when a zone line is clicked', async () => {
    const bars = QUIET_BARS();
    bars[3] = bar(
      'farmland',
      80,
      true,
      [{ code: 'newcomers' }, { code: 'outOfReach' }],
      [
        'x',
        'Lots are free, but too far from any storehouse for the porters. Zone nearer, or build a storehouse by them.',
      ],
    );
    const mock = world({ bars });
    const picked: [string, string | undefined][] = [];
    (mock.session as unknown as { tools: unknown }).tools = {
      select: (id: string, variant?: string) => picked.push([id, variant]),
    };
    mock.session.ui.lens.value = 'ledger';
    view = await mount(h(AlertsPanel, { session: mock.session }));
    const row = view.get('alert-zone-farmland-outOfReach');
    expect(row.textContent).toContain('Farmland: free lots lie beyond');
    await view.click(row.querySelector('.alert-body')!);
    expect(picked).toEqual([['zone', 'farms']]);
  });

  it('stands its first eight lines, counts the rest and unfolds them (P3B)', async () => {
    const late: DemandReason[] = [{ code: 'newcomers' }, { code: 'outOfReach' }];
    const why = ['x', 'Lots are free, but too far from any storehouse for the porters.'];
    const mock = world({
      buildings: [
        ...threeSites([['timber', 12]]),
        ...threeBuilders(4),
        ...three(7, 'granary', BuildingStatus.noWorkers),
        ...three(10, 'quarry', BuildingStatus.missingInput),
        ...three(13, 'foresters-lodge', BuildingStatus.noTrees),
      ],
      stock: { timber: 4 },
      bars: (['homes', 'shops', 'workshops', 'farmland'] as const).map((k) => bar(k, 80, true, late, why)),
    });
    mock.session.ui.lens.value = 'ledger';
    view = await mount(h(AlertsPanel, { session: mock.session }));
    expect(view.root.querySelectorAll('li.alert')).toHaveLength(FEED_AT_REST);
    // Every row is one line (a glyph and a few words); the long sentence is the tooltip.
    for (const row of view.root.querySelectorAll('li.alert .alert-body')) {
      expect(row.querySelector('.alert-note')).toBeNull();
      expect((row.querySelector('.alert-line')!.textContent ?? '').split(/\s+/).length).toBeLessThanOrEqual(
        8,
      );
      expect(row.getAttribute('title')!.length).toBeGreaterThan(0);
    }
    expect(view.text()).toMatch(/and \d+ more/);
    const total = FEED_AT_REST + Number(/and (\d+) more/.exec(view.text())![1]);
    await view.click(view.get('feed-more'));
    expect(view.root.querySelectorAll('li.alert')).toHaveLength(total);
    expect(view.text()).toContain('Fold the rest away');
  });
});

describe('the feed is the back of the card on the table', () => {
  it('stands as long as its back is up, new or not, and its corner turns the card face up', async () => {
    const mock = world({
      buildings: [...threeSites([['timber', 12]]), ...three(7, 'granary', BuildingStatus.noWorkers)],
      stock: { timber: 4 },
    });
    const m = mock.session.mirror;
    mock.session.ui.lens.value = 'ledger';
    mock.session.ui.tableBack.value = true;
    m.tick.value = TICKS_PER_DAY * 1458;
    view = await mount(h(AlertsPanel, { session: mock.session }));
    const rows = view.root.querySelectorAll('li.alert').length;
    expect(rows).toBeGreaterThan(0);
    // It was turned over to be read: it does not fold itself away half a day later.
    m.tick.value += TICKS_PER_DAY / 2 + 1;
    await settle();
    expect(view.root.querySelectorAll('li.alert')).toHaveLength(rows);
    expect(view.get('alerts').querySelector('.alert-count')!.textContent).toBe(String(rows));
    await view.click('feed-fold');
    await new Promise((r) => setTimeout(r, TURN_OUT_MS + 20));
    expect(mock.session.ui.tableBack.value).toBe(false);
  });

  it('says so when nothing is wanted', async () => {
    const mock = world();
    mock.session.ui.lens.value = 'ledger';
    mock.session.ui.dismissed.value = new Set(ledger(mock).map((a) => a.key));
    view = await mount(h(AlertsPanel, { session: mock.session }));
    expect(view.get('feed-none').textContent).toBe('Nothing wanted just now.');
  });
});

describe('P3A: food short with food jobs open names the lever', () => {
  /** A fishery with `workers` of its three hands. */
  const fishery = (workers: number): BuildingView => ({
    ...built(9, 'fishery', workers === 0 ? BuildingStatus.noWorkers : 0, 3),
    rt: rt(workers === 0 ? BuildingStatus.noWorkers : 0, { jobs: 3, workers }),
  });
  const hungry = (b: BuildingView, food: number) => {
    const mock = world({
      buildings: [b],
      stock: { grain: food, vegetables: 0, fruit: 0, fish: 0, cheese: 0, bread: 0 },
    });
    const m = mock.session.mirror;
    m.town.value = { ...m.town.value!, population: 10 };
    return mock;
  };

  it('under two days, says newcomers wait and names food, not Homes', () => {
    const line = ledger(hungry(fishery(1), 10)).find((a) => a.key === 'food-low')!;
    expect(line.text).toBe(
      'Food for about a day in store. Newcomers wait till there is enough to share; a fishery or more Farmland fills the larder.',
    );
  });

  it('names what stands at full doors before it asks for another fishery', () => {
    const mock = hungry(fishery(1), 10);
    const m = mock.session.mirror;
    const line = () => ledger(mock).find((a) => a.key === 'food-low')!;
    m.stocks.value = { ...m.stocks.value!, foodAtDoors: { full: 1, noStore: [9] } };
    expect(line().text).toBe(
      'Food for about a day in store. Newcomers wait till there is enough to share; food stands at a full door with no granary in reach, so build one out there.',
    );
    expect(line().action).toEqual({ kind: 'building', id: 9 });
    m.stocks.value = { ...m.stocks.value!, foodAtDoors: { full: 4, noStore: [] } };
    expect(line().text).toContain('food stands at 4 full doors, so porters come before another fishery.');
    expect(line().action).toEqual({ kind: 'panel', panel: 'balances', page: 'families' });
    // One full door with a granary in reach is a porter's morning, not news.
    m.stocks.value = { ...m.stocks.value!, foodAtDoors: { full: 1, noStore: [] } };
    expect(line().text).toContain('a fishery or more Farmland fills the larder.');
  });

  it('says which of the full workplaces have no granary in reach', () => {
    const mock = world({ buildings: three(4, 'fishery', BuildingStatus.outputFull) });
    const m = mock.session.mirror;
    const line = () => ledger(mock).find((a) => a.key === 'trouble-full')!;
    expect(line().text).toBe('3 fisheries have full shelves');
    expect(line().title).not.toContain('granary');
    m.stocks.value = { ...m.stocks.value!, foodAtDoors: { full: 3, noStore: [5, 6] } };
    expect(line().title).toMatch(/2 have no granary in reach, and a storehouse keeps no food\.$/);
    expect(line().action).toEqual({ kind: 'building', id: 5 });
  });

  it('says it on a line of its own while food is under three days and not yet low', () => {
    const line = ledger(hungry(fishery(2), 25)).find((a) => a.key === 'food-hands')!;
    expect(line.text).toBe(
      'Food for about 2 days in store. A food job stands open: more Homes bring the hands.',
    );
  });

  it('is quiet with every food job filled, or with food enough', () => {
    expect(ledger(hungry(fishery(3), 25)).some((a) => a.key === 'food-hands')).toBe(false);
    expect(ledger(hungry(fishery(1), 40)).some((a) => a.key === 'food-hands')).toBe(false);
  });
});

// Meals: a household in work that cannot pay for tomorrow's breakfast while the stalls hold
// food is told to the Ledger, with the lever (the wage level), instead of going hungry unseen.
describe('breakfast the wages cannot pay for', () => {
  /** A Village with food in the stalls at 120 pennies, one household in work, one without. */
  function village(savings: number, pantryFood = 0) {
    const mock = world({ stock: { vegetables: 400 } });
    const m = mock.session.mirror;
    m.charter.value = { ...m.charter.value!, rank: 'village' };
    m.market.value = {
      lines: [
        { good: 'vegetables', price: 120, base: 100, demand: 4, cover: 3, history: [], cap: 0, subsidy: 0 },
      ],
    };
    m.residents.clear();
    m.households.clear();
    const res = (id: number, householdId: number, jobId: number) =>
      m.residents.set(id, { id, householdId, jobId } as never);
    res(1, 10, 7);
    res(2, 10, 7);
    res(3, 11, 0);
    m.households.set(10, { id: 10, members: [1, 2], pantryFood, savings } as never);
    m.households.set(11, { id: 11, members: [3], pantryFood: 0, savings: 0 } as never);
    return mock;
  }
  const line = (mock: MockSession) => ledger(mock).find((a) => a.key === 'meals-unpaid');

  it('names the working households whose purse is short of the cheapest food, and the lever', () => {
    const l = line(village(100))!;
    expect(l.text).toBe("A working household can't pay for tomorrow's breakfast. Wages buy too little.");
    expect(l.text.length).toBeLessThanOrEqual(FEED_FIT);
    expect(l.title).toContain('Wage level');
    expect(l.action).toEqual({ kind: 'panel', panel: 'purse' });
  });

  it('is quiet when the purse can pay, the pantry is full, or the household has no work', () => {
    expect(line(village(500))).toBeUndefined();
    expect(line(village(0, 2))).toBeUndefined();
  });

  it('is quiet in a Hamlet, where food is free, and when no shelf holds food', () => {
    const hamlet = village(0);
    hamlet.session.mirror.charter.value = { ...hamlet.session.mirror.charter.value!, rank: 'hamlet' };
    hamlet.session.mirror.town.value = { ...hamlet.session.mirror.town.value!, rank: 'hamlet' };
    expect(line(hamlet)).toBeUndefined();
    const bare = village(0);
    bare.session.mirror.stocks.value = {
      lines: bare.session.mirror.stocks.value!.lines.map((l) => ({ ...l, stock: 0 })),
    };
    expect(line(bare)).toBeUndefined();
  });
});

describe('a new piece on the decor shelf (P5H)', () => {
  it('is a quiet Hearth line that picks the piece up', () => {
    const { session } = mockSession();
    const m = session.mirror;
    const letter = {
      key: 7,
      kind: 'shelf',
      text: 'New on the decor shelf: Sundial.',
      tick: m.tick.value,
      piece: 'sundial',
    };
    const line = computeAlerts(m, [letter]).find((a) => a.key === 'letter-7')!;
    expect(line.lens).toBe('hearth');
    expect(line.tone).toBe('news');
    expect(line.icon).toBe('decor');
    expect(line.action).toEqual({ kind: 'tool', tool: 'decor', variant: 'sundial' });
  });
});
