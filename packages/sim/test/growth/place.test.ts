// P12G: a place calls a trade (docs/build/cycle-p12-one-valley.md, P12G). The trade score's `place`
// term: of two equal lots, the one within PLACE_CALL_TILES of a pattern site a Town Book specialty
// pairs with the trade's good grows that trade; no place calls a trade the town has no need of.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { Lot } from '../../src/contracts';
import { tradeCalls } from '../../src/systems/growth/calls';
import { SiteCache } from '../../src/systems/growth/site';
import {
  PLACE_CALL_TILES,
  PLACE_CALLED,
  PLACE_PLAIN,
  patternsCalling,
  townNeeds,
  tradeTerms,
} from '../../src/systems/growth/trades';
import { grown, orchardPath, town } from '../construction/helpers';

const trade = (id: string) => content.tradeById.get(id)!;

describe('the place term', () => {
  it('pairs each trade with the patterns whose specialty is its good or its master’s', () => {
    // Cider and the master's cordial; the master baker's pies; honey and the master's mead; jam.
    expect(patternsCalling('cider-maker')).toContain('orchard-path');
    expect(patternsCalling('cider-maker')).toContain('corner-cafe');
    expect(patternsCalling('baker')).toContain('market-cross');
    expect(patternsCalling('hives')).toContain('lantern-walk');
    expect(patternsCalling('orchard')).toContain('orchard-path');
    for (const id of ['carpenter', 'weaver', 'chandler', 'shop']) expect(patternsCalling(id)).toEqual([]);
    // Every pair is real: a specialty names the pattern and a good of the trade's.
    for (const t of content.trades)
      for (const p of patternsCalling(t.id)) {
        expect(content.patternById.has(p), p).toBe(true);
        expect(content.specialties.some((sp) => sp.pattern === p)).toBe(true);
      }
  });

  it('is PLACE_CALLED within PLACE_CALL_TILES of a calling site, else PLACE_PLAIN', () => {
    const { s, lots } = town();
    const [near, far] = lots as [Lot, Lot];
    orchardPath(s, near, PLACE_CALL_TILES);
    const n = townNeeds(s);
    const at = (lot: Lot, id: string) => tradeTerms(s, lot, trade(id), n, new SiteCache(s));
    expect(near.desirability).toBe(far.desirability);
    expect(at(near, 'cider-maker').place).toBe(PLACE_CALLED);
    expect(at(far, 'cider-maker').place).toBe(PLACE_PLAIN);
    // A trade the path does not call is not called.
    expect(at(near, 'chandler').place).toBe(PLACE_PLAIN);
    // The product: 1,000 x 1,000 x 1 x 125 x 125 is the new top, 1,562.
    expect(at(near, 'cider-maker').score).toBe(
      Math.floor((1000 * at(near, 'cider-maker').keeper * 125) / 10000),
    );
    expect(at(far, 'cider-maker').score).toBe(at(far, 'chandler').score);
  });

  it('of two equal lots, grows the called trade on the one three tiles from the site', () => {
    // No site: the tie goes to content order, the chandler first.
    const plain = town();
    expect(grown(plain.s, plain.lots)[0]).toBe('chandler');
    // The Orchard Path three tiles from the first lot: it grows a cider maker instead.
    const called = town();
    orchardPath(called.s, called.lots[0]!, PLACE_CALL_TILES);
    expect(grown(called.s, called.lots)[0]).toBe('cider-maker');
    // One tile further, and the path is out of reach.
    const beyond = town();
    orchardPath(beyond.s, beyond.lots[0]!, PLACE_CALL_TILES + 1);
    expect(grown(beyond.s, beyond.lots)[0]).toBe('chandler');
  });

  it('never calls a trade the town has no need of', () => {
    const { s, lots } = town(false);
    orchardPath(s, lots[0]!, 1);
    const n = townNeeds(s);
    const t = tradeTerms(s, lots[0]!, trade('cider-maker'), n, new SiteCache(s));
    expect(t.need).toBe(0);
    expect(t.score).toBe(0);
    expect(tradeCalls(s).filter((c) => c.trade === 'cider-maker')).toEqual([]);
    expect(grown(s, lots)[0]).toBe('chandler');
  });

  it('lists the call with the free lots near the site that suit the trade', () => {
    const { s, lots } = town();
    expect(tradeCalls(s)).toEqual([]);
    const site = orchardPath(s, lots[0]!, 2);
    const calls = tradeCalls(s).filter((c) => c.trade === 'cider-maker');
    expect(calls).toEqual([
      {
        place: `site:orchard-path:${site.anchor}`,
        pattern: 'orchard-path',
        anchor: site.anchor,
        trade: 'cider-maker',
        good: 'cider',
        lots: [lots[0]!.id],
      },
    ]);
    // Once a business takes the lot, the path still calls, with no lot free.
    grown(s, lots);
    expect(tradeCalls(s).find((c) => c.trade === 'cider-maker')?.lots ?? []).not.toContain(lots[0]!.id);
  });
});
