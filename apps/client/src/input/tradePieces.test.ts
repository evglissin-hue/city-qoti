// P12G: the trade pieces on the picker. Their shelf, and a locked piece's hover line true of the town
// as it stands (no business of the trade, one going up, one at level 1, one at level 2), for every
// trade that makes a piece, read from the trade's own content.
import { content, type TradeDef } from '@qoti/content';
import { LEVEL_UP_DAYS, TRADE_PIECES_LEVEL, type BusinessView, type StockLine } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../state/mirror';
import { mockView } from '../ui/mocks/session';
import {
  DECOR_GROUP_LABEL,
  decorGroup,
  earnHow,
  madeADay,
  reachFirst,
  tradeGrowsWhere,
  tradeOfPiece,
  tradePieceLine,
  tradePieceShort,
} from './catalog';

const makers = content.trades.filter((t) => (t.unlocks ?? []).length > 0);

function mirror(): Mirror {
  const m = new Mirror();
  m.load(mockView({ businesses: [] }));
  return m;
}

/** A business of the trade on building 9001, at `level` with `levelDays`, built unless `going`. */
function withBusiness(m: Mirror, t: TradeDef, level: number, levelDays: number, going = false): void {
  const b: BusinessView = {
    id: 9001,
    def: t.building,
    trade: t.id,
    level,
    keeperId: 0,
    pinned: false,
    hands: 1,
    crew: t.crew[level - 1] ?? 1,
    status: 'At work',
    levelDays,
  };
  m.businesses.set(b.id, b);
  const any = [...m.buildings.values()][0]!;
  m.buildings.set(b.id, {
    ...any,
    id: b.id,
    def: t.building,
    trade: t.id,
    stage: going ? 'construction' : 'built',
  });
}

describe('the trade pieces on the picker', () => {
  it('three trades make one piece each, and each piece sits on the "With a trade" shelf', () => {
    expect(makers.map((t) => [t.id, t.unlocks])).toEqual([
      ['carpenter', ['settle']],
      ['chandler', ['candle-stand']],
      ['weaver', ['awning']],
    ]);
    for (const t of makers)
      for (const id of t.unlocks!) {
        const def = content.decorById.get(id)!;
        expect(tradeOfPiece(id)).toBe(t);
        expect(DECOR_GROUP_LABEL[decorGroup(def)]).toBe('With a trade');
        expect(earnHow(mirror(), def).label).toBe('With a trade');
      }
  });

  it('with no business of the trade, names it and says where one grows, from its wants', () => {
    expect(tradeGrowsWhere(content.tradeById.get('carpenter')!)).toBe(
      'Zone Workshops in reach of a sawmill.',
    );
    // The step before the step: no sawmill stands, and the sawmill waits on the Water Wheel.
    expect(earnHow(mirror(), content.decorById.get('settle')!).line).toBe(
      'No carpenter yet. Zone Workshops in reach of a sawmill. No sawmill stands yet: it needs the Water Wheel innovation.',
    );
    for (const t of makers) {
      const line = tradePieceLine(mirror(), t);
      expect(line).toBe(`No ${t.name.toLowerCase()} yet. ${tradeGrowsWhere(t)}${reachFirst(mirror(), t)}`);
      expect(reachFirst(mirror(), t) === '').toBe(!t.wants.reach);
      const zone = content.zoneById.get(t.zone)!.name;
      expect(line).toContain(`Zone ${zone}`);
      if (t.wants.reach) expect(line).toContain(content.buildingById.get(t.wants.reach)!.name.toLowerCase());
    }
  });

  it('with one going up, says so', () => {
    for (const t of makers) {
      const m = mirror();
      withBusiness(m, t, 1, 0, true);
      expect(tradePieceLine(m, t)).toMatch(
        new RegExp(`is going up. At level ${TRADE_PIECES_LEVEL} it makes these.$`),
      );
    }
  });

  it('at level 1, counts its good days and the hands level 2 brings', () => {
    for (const t of makers) {
      const m = mirror();
      withBusiness(m, t, 1, 1);
      expect(tradePieceLine(m, t)).toBe(
        `The ${t.name.toLowerCase()} is at level 1, 1 of ${LEVEL_UP_DAYS} good days toward level 2. It wants steady custom and a lane at the door, then ${t.crew[1]} at the bench make these.`,
      );
    }
    const m = mirror();
    withBusiness(m, content.tradeById.get('carpenter')!, 1, -1);
    expect(tradePieceLine(m, content.tradeById.get('carpenter')!)).toBe(
      'The carpenter is at level 1 and having a poor run: a good day sells four fifths of what it makes, never short of timber.',
    );
  });

  it('at level 2, says the pieces open at the day\u2019s end', () => {
    for (const t of makers) {
      const m = mirror();
      withBusiness(m, t, 2, 0);
      expect(tradePieceLine(m, t)).toBe(
        `The ${t.name.toLowerCase()} is at level 2. These open at the day's end.`,
      );
    }
  });

  it('says plainly when the stores are short, and how fast the trade makes more', () => {
    const settle = content.decorById.get('settle')!;
    expect(madeADay(content.tradeById.get('carpenter')!)).toBe(2);
    const m = mirror();
    const line = (good: string, stock: number): StockLine => ({ good, stock }) as StockLine;
    m.stocks.value = { ...m.stocks.value!, lines: [line('furniture', 0)] };
    expect(tradePieceShort(m, settle)).toBe('No furniture in the stores. The carpenter makes two a day.');
    m.stocks.value = { ...m.stocks.value!, lines: [line('furniture', 2)] };
    expect(tradePieceShort(m, settle)).toBeNull();
    expect(tradePieceShort(m, settle, 2)).toBe('No furniture in the stores. The carpenter makes two a day.');
    m.settings.value = { ...m.settings.value, mode: 'sandbox' };
    m.stocks.value = { ...m.stocks.value!, lines: [line('furniture', 0)] };
    expect(tradePieceShort(m, settle)).toBeNull();
  });
});
