// The errand, watched through a night (docs/spec/23-two-at-the-table.md, 4): whoever is behind each of the
// eight leaves the house in the small hours, does it where the clues say, to the thing the clues say, and is
// at home by morning; and what is done to the town is done exactly: one candle, one loaf, one coin.
import { content, riddleById, riddles } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { PENNIES_PER_COIN } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { moneyBalance } from '../../src/systems/economy/money';
import { pick } from '../../src/systems/riddle/course';
import { heldIn } from '../../src/systems/riddle/deeds';
import { createTickCtx, runTick } from '../../src/turn';
import { riddleView } from '../../src/view/riddle';
import { pickEvening, PAIR, stock, tickOf, town } from './kit';

const CANDLES = content.goodIndex.get('candles')!;
const BREAD = content.goodIndex.get('bread')!;

const goodsIn = (s: WorldState, good: number): number =>
  s.buildings.reduce((n, b) => n + heldIn(b, good), 0) +
  s.households.reduce((n, h) => n + (h.pantry[good] ?? 0), 0);

describe('the errand, through a night', () => {
  for (const def of riddles)
    it(def.title, { timeout: 120_000 }, () => {
      const s = town('village', PAIR);
      stock(s);
      const day = pickEvening(s);
      s.tick = tickOf(day, 21);
      expect(pick(s, day, def.id)).toBe(true);
      const r = s.riddle.now!;
      const ctx = createTickCtx(s);
      const home = findById(s.households, findById(s.residents, r.culprit)!.householdId)!.homeId;
      const other = r.other ? findById(s.households, findById(s.residents, r.other)!.householdId) : undefined;
      let outdoors = 0;
      let atSpot = 0;
      let inThing = 0;
      const seen = { candles: goodsIn(s, CANDLES), bread: goodsIn(s, BREAD), treasury: s.economy.treasury };
      const at = { candles: 0, bread: 0, treasury: 0, store: 0, pantry: 0, balance: 0 };
      let did = -1;
      /** Where they were when the errand was over. */
      let inAt = -1;
      /** The night as the valley shows it, and how long they were seen with something in hand. */
      let scene = riddleView(s).scene;
      let carried = 0;
      while (s.tick < tickOf(day + 1, 7)) {
        const balance = moneyBalance(s);
        const before = {
          candles: goodsIn(s, CANDLES),
          bread: goodsIn(s, BREAD),
          treasury: s.economy.treasury,
          store: r.thing
            ? heldIn(findById(s.buildings, r.thing)!, def.deed === 'candle' ? CANDLES : BREAD)
            : 0,
          pantry: other?.pantry[BREAD] ?? 0,
        };
        runTick(s, ctx);
        for (const e of ctx.events) if (e.e === 'riddle.updated') scene = e.r.scene;
        ctx.events.length = 0;
        const who = findById(s.residents, r.culprit)!;
        if (scene?.has) carried += 1;
        const now = s.riddle.now?.been[0];
        const night = s.tick > tickOf(day + 1, 1) && s.tick < tickOf(day + 1, 6);
        if (night && who.inside === 0) outdoors += 1;
        if (night && !who.move && who.tile === r.tile && who.inside === 0) atSpot += 1;
        if (def.deed === 'light' && who.inside === r.thing) inThing += 1;
        if (now && now.home === s.tick) inAt = who.inside;
        if (now && now.did === s.tick && did < 0) {
          did = s.tick;
          at.candles = goodsIn(s, CANDLES) - before.candles;
          at.bread = goodsIn(s, BREAD) - before.bread;
          at.treasury = s.economy.treasury - before.treasury;
          at.store =
            (r.thing ? heldIn(findById(s.buildings, r.thing)!, def.deed === 'candle' ? CANDLES : BREAD) : 0) -
            before.store;
          at.balance = moneyBalance(s) - balance;
        }
        if (def.deed === 'loaf' && other && (other.pantry[BREAD] ?? 0) > before.pantry) at.pantry += 1;
      }
      const night = r.been[0]!;
      expect(night.skipped, 'skipped').toBeUndefined();
      expect(night.out).toBeGreaterThan(0);
      expect(night.did).toBeGreaterThan(night.out);
      expect(night.home).toBeGreaterThan(night.did);
      // They were on the street, stood at the spot, and were home before the town was up.
      expect(outdoors).toBeGreaterThan(10);
      if (def.deed === 'light') expect(inThing).toBeGreaterThan(60);
      else expect(atSpot).toBeGreaterThan(5);
      expect(inAt).toBe(home);
      // Flowers and a loaf are seen in somebody's hands on the way, and not after; nothing else is.
      if (def.deed === 'posy' || def.deed === 'loaf') {
        expect(carried).toBeGreaterThan(5);
        expect(carried).toBeLessThan(outdoors);
      } else expect(carried).toBe(0);
      expect(scene?.has).toBeUndefined();
      expect(night.home).toBeLessThan(tickOf(day + 1, 6.5));
      // What was done to the town, exactly.
      expect(at.balance).toBe(0);
      if (def.deed === 'candle') {
        expect(at.store).toBe(-1);
        expect(at.candles).toBe(-1);
      }
      if (def.deed === 'loaf') {
        expect(at.store).toBe(-1);
        expect(at.pantry).toBe(1);
        // Moved, not made: the town has as much bread as it had, less only what was eaten.
        expect(goodsIn(s, BREAD)).toBeLessThanOrEqual(seen.bread);
      }
      if (def.deed === 'coin') expect(at.treasury).toBe(PENNIES_PER_COIN);
      expect(riddleById.get(r.id)).toBe(def);
    });
});
