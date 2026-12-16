import { TRADE_PIECE_GOODS } from './trades';
import type { DecorDef } from './types';

// P12 (P12G): the pieces a trade makes for the Hearth (docs/build/cycle-p12-one-valley.md, P12G). Each
// is locked until a business of its trade first reaches level 2 (`TradeDef.unlocks`), then open for
// good, and costs TRADE_PIECE_GOODS of the trade's own good from the town's stores, given back when it
// is removed. Stats sit beside each piece's nearest cousin: the settle seats like a bench, the candle
// stand lights (and burns candles) like a lantern, the awning shades like a stall's canvas. No `earn`:
// the picker says who makes each from the town's real state. Art kits: art/kits/tradeDecor.ts.

/** A carpenter's high-backed bench: a bench that keeps the wind off your neck. */
export const settle: DecorDef = {
  id: 'settle',
  seats: 2,
  name: 'Settle',
  lane: 'hearth',
  radius: 56,
  onRoad: true,
  tags: ['bench', 'seat', 'settle'],
  art: { kit: 'settle' },
  charm: [{ category: 'comfort', value: 4, radius: 2 }],
  locked: true,
  cost: { goods: [['furniture', TRADE_PIECE_GOODS]] },
};

/** A weaver's striped awning on two posts: shade for a shop front or a stall, and for whoever waits there. */
export const awning: DecorDef = {
  id: 'awning',
  name: 'Awning',
  lane: 'hearth',
  radius: 64,
  onRoad: true,
  tags: ['awning', 'shade', 'cloth'],
  art: { kit: 'awning' },
  charm: [{ category: 'comfort', value: 3, radius: 2 }],
  locked: true,
  cost: { goods: [['cloth', TRADE_PIECE_GOODS]] },
};

/** A chandler's iron stand with three candles in a tray: a lantern's quieter cousin. */
export const candleStand: DecorDef = {
  id: 'candle-stand',
  name: 'Candle stand',
  lane: 'hearth',
  radius: 24,
  onRoad: true,
  tags: ['lantern', 'light', 'candle'],
  art: { kit: 'candle-stand' },
  charm: [{ category: 'light', value: 2, radius: 3, nightValue: 6 }],
  locked: true,
  cost: { goods: [['candles', TRADE_PIECE_GOODS]] },
  // As the lantern's: one candle lights eight a night.
  supply: { kind: 'nightly', good: 'candles', qty: 1, per: 8, rests: 'unlit' },
};
