// P12G: a place calls a trade, in words. The lot's peek, the place's card, the Zones tags, and the
// business card after it opens (gone when the place goes).
import { content } from '@qoti/content';
import { MAP_SIZE, type LotView, type TradeCallView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { callMarks } from './CallTags';
import { calledByLine, callsLine, lotCalls, placeCallLines, placeCalls } from './callWords';
import { mockSession } from './mocks/session';
import { peekWords } from './peekWords';

const at = (x: number, z: number) => z * MAP_SIZE + x;
const crafts = content.zones.find((z) => z.id === content.tradeById.get('cider-maker')!.zone)!;

function lot(id: number, x: number, z: number, buildingId = 0): LotView {
  return {
    id,
    zone: crafts.id,
    x,
    z,
    w: 2,
    d: 2,
    rot: 0,
    desirability: 50,
    style: '',
    buildingId,
  } as LotView;
}

const call = (lots: number[]): TradeCallView => ({
  place: `site:orchard-path:${at(20, 20)}`,
  pattern: 'orchard-path',
  anchor: at(20, 20),
  trade: 'cider-maker',
  good: 'cider',
  lots,
});

function setup() {
  const { session } = mockSession();
  const m = session.mirror;
  m.lots.set(900, lot(900, 21, 21));
  m.layers.zone[at(21, 21)] = crafts.layerValue;
  m.layers.lot[at(21, 21)] = 900;
  m.demand.value = { bars: m.demand.value?.bars ?? [], calls: [call([900])] };
  return m;
}

describe('a place calling a trade', () => {
  it('says what it calls, on the place card and on the free lot', () => {
    const m = setup();
    expect(placeCalls(m, call([]).place)).toHaveLength(1);
    expect(lotCalls(m, 900)).toHaveLength(1);
    expect(lotCalls(m, 901)).toHaveLength(0);
    expect(callsLine(lotCalls(m, 900))).toBe('Calls: a cider maker.');
    expect(placeCallLines(m, call([]).place)).toEqual([
      'Calls: a cider maker.',
      'The free lot beside it leans that way.',
    ]);
    const w = peekWords(m, 'lot', at(21, 21));
    expect(w?.lines).toEqual(['Waiting for a business.', 'Calls: a cider maker, from the Orchard Path.']);
  });

  it('asks for the zone when no free lot suits, and says nothing when nothing calls', () => {
    const m = setup();
    m.demand.value = { bars: [], calls: [call([])] };
    expect(placeCallLines(m, call([]).place)).toEqual([
      'Calls: a cider maker.',
      `Zone ${crafts.name} beside it.`,
    ]);
    m.demand.value = { bars: [] };
    expect(placeCallLines(m, call([]).place)).toEqual([]);
    expect(callsLine([])).toBeNull();
    expect(peekWords(m, 'lot', at(21, 21))?.lines).toEqual(['Waiting for a business.']);
  });

  it('tags each called free lot once, under the Zones overlay', () => {
    const m = setup();
    const marks = callMarks(m);
    expect(marks.map((x) => [x.lot, x.pattern, x.good, x.words])).toEqual([
      [900, 'orchard-path', 'cider', 'The Orchard Path calls a cider maker here.'],
    ]);
    m.lots.set(900, lot(900, 21, 21, 77));
    expect(callMarks(m)).toEqual([]);
  });

  it('credits the place on the business card while the place stands', () => {
    const m = setup();
    const any = [...m.buildings.values()][0]!;
    m.lots.set(900, lot(900, 21, 21, 9001));
    m.buildings.set(9001, { ...any, id: 9001, trade: 'cider-maker', lot: 900, stage: 'built' });
    m.patterns.set('orchard-path', {
      id: 'orchard-path',
      discovered: true,
      hinted: false,
      sites: [{ x: 20, z: 20, members: [], tiles: [at(20, 20)] }],
    });
    expect(calledByLine(m, 9001)).toBe('By the Orchard Path, which suits it.');
    m.buildings.set(9001, { ...any, id: 9001, trade: 'chandler', lot: 900, stage: 'built' });
    expect(calledByLine(m, 9001)).toBeNull();
    m.buildings.set(9001, { ...any, id: 9001, trade: 'cider-maker', lot: 900, stage: 'built' });
    m.patterns.set('orchard-path', { ...m.patterns.get('orchard-path')!, sites: [] });
    expect(calledByLine(m, 9001)).toBeNull();
  });
});
