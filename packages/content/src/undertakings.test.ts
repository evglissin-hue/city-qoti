import { describe, expect, it } from 'vitest';
import {
  content,
  EFFECTS,
  HAND,
  handMemories,
  handWords,
  laws,
  suitById,
  suits,
  undertakings,
  type UndertakingDef,
} from './index';

/** Every line a card can put in front of somebody. */
function lines(u: UndertakingDef): string[] {
  return [
    u.name,
    u.lead,
    u.tail,
    u.thing,
    u.says,
    u.edge,
    u.snag,
    u.ask,
    u.count,
    u.how,
    ...u.left,
    ...u.kept,
    ...u.missed,
    ...u.passed,
    u.laid,
  ];
}

const NAMES = [0, 1, 2, 3] as const;

describe('the deck of undertakings', () => {
  it('holds thirty cards and more, sorted by id, each with its own name', () => {
    expect(undertakings.length).toBeGreaterThanOrEqual(30);
    const ids = undertakings.map((u) => u.id);
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
    for (const field of ['name', 'lead', 'tail', 'thing'] as const)
      expect(new Set(undertakings.map((u) => u[field])).size, field).toBe(undertakings.length);
  });

  it('has enough for every season that a card can rest a year between deals', () => {
    for (const s of NAMES) {
      const fit = undertakings.filter((u) => u.seasons.includes(s));
      expect(fit.length, `season ${s}`).toBeGreaterThanOrEqual(HAND.cards * 2 + 8);
      for (const lane of ['hearth', 'ledger'] as const)
        expect(fit.filter((u) => u.lane === lane).length, `season ${s}, ${lane}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('gives every card two suits, and every suit enough cards to make a pair', () => {
    expect(suits.length).toBeGreaterThanOrEqual(8);
    for (const u of undertakings) {
      expect(u.suits[0], u.id).not.toBe(u.suits[1]);
      for (const s of u.suits) expect(suitById.has(s), `${u.id}: ${s}`).toBe(true);
    }
    for (const s of suits) {
      const of = undertakings.filter((u) => u.suits.includes(s.id));
      expect(of.length, s.id).toBeGreaterThanOrEqual(4);
    }
  });

  it('leaves something behind that is there to be left, with a line for each thing it can be', () => {
    for (const u of undertakings) {
      let n = 0;
      for (const l of u.leaves) {
        if (l.kind === 'piece') {
          n += l.ids.length;
          for (const id of l.ids) {
            const d = content.decorById.get(id);
            expect(d?.locked, `${u.id}: ${id}`).toBe(true);
            expect(d?.tags.includes('festival'), `${u.id}: ${id}`).toBe(false);
          }
        } else n += 1;
        if (l.kind === 'goods') expect(content.goodById.has(l.good), `${u.id}: ${l.good}`).toBe(true);
        if (l.kind === 'memory')
          expect(
            handMemories.some((m) => m.kind === l.memory),
            `${u.id}: ${l.memory}`,
          ).toBe(true);
      }
      expect(u.leaves.length, u.id).toBeGreaterThan(0);
      expect([n, n + 1], `${u.id}: ${n} leavings, ${u.left.length} lines`).toContain(u.left.length);
      // A card that can only leave pieces needs a line for the town that has them all.
      if (u.leaves.every((l) => l.kind === 'piece')) expect(u.left.length, u.id).toBe(n + 1);
      expect(u.renown, u.id).toBeGreaterThan(0);
    }
  });

  it('bends within what an effect may bend', () => {
    const all = [...undertakings.map((u) => ({ id: u.id, effects: u.effects })), ...laws];
    for (const { id, effects } of all)
      for (const e of effects) {
        const most = ['draw', 'festival', 'mood', 'noise'].includes(e.key)
          ? EFFECTS.pointsMost
          : EFFECTS.percentMost;
        expect(Number.isInteger(e.n) && e.n !== 0 && Math.abs(e.n) <= most, `${id}: ${e.key} ${e.n}`).toBe(
          true,
        );
      }
  });

  it('changes how the town works, every one of them', () => {
    // A card with neither a bend nor a term is run by its own rule (the sim's test holds it to that).
    const own = undertakings.filter((u) => u.effects.length === 0 && u.terms.length === 0).map((u) => u.id);
    expect(own).toEqual(['day-off', 'lanterns-out', 'players']);
  });

  it('passes a dozen laws, no two alike', () => {
    expect(laws.length).toBeGreaterThanOrEqual(10);
    expect(new Set(laws.map((l) => l.id)).size).toBe(laws.length);
    expect(new Set(laws.map((l) => l.says)).size).toBe(laws.length);
    for (const l of laws) expect(l.effects.length, l.id).toBeGreaterThan(0);
  });

  it('fits on a card', () => {
    const most: [keyof UndertakingDef, number][] = [
      ['name', 32],
      ['lead', 28],
      ['tail', 34],
      ['thing', 28],
      // Two or three lines each at the width of a card (apps/client/src/ui/hand/hand.css).
      ['says', 80],
      ['edge', 90],
      ['snag', 82],
      ['ask', 76],
      ['count', 72],
      ['how', 124],
      ['laid', 124],
    ];
    const over: string[] = [];
    for (const u of undertakings) {
      for (const [field, n] of most)
        if ((u[field] as string).length > n) over.push(`${u.id}.${field} ${(u[field] as string).length}`);
      for (const l of u.left) if (l.length > 48) over.push(`${u.id}.left ${l.length}`);
      for (const l of [...u.kept, ...u.missed]) if (l.length > 200) over.push(`${u.id}.page ${l.length}`);
      for (const l of u.passed) if (l.length > 124) over.push(`${u.id}.passed ${l.length}`);
    }
    expect(over).toEqual([]);
  });

  it('is written the way the game is written', () => {
    const all = [
      ...undertakings.flatMap((u) => lines(u).map((l) => `${u.id}: ${l}`)),
      ...laws.map((l) => `${l.id}: ${l.says}`),
      ...JSON.stringify(handWords).split('"'),
      ...handMemories.flatMap((m) => m.text),
    ];
    for (const line of all) {
      expect(line).not.toMatch(/[\u2013\u2014!]/);
      expect(line).not.toMatch(/\b(partner|both of you|you two|player|quest|bonus|colour|neighbour)\b/i);
      expect(line).not.toMatch(/\b(badger|fox|hedgehog folk|mouse|otter|rabbit|squirrel)\b/i);
    }
  });

  it("makes a season's name out of any two", () => {
    for (const u of undertakings) {
      expect(u.lead, u.id).toContain('{Season}');
      expect(u.tail + u.thing, u.id).not.toMatch(/\{/);
      expect(u.tail, u.id).toMatch(/^(of|with|by|on|in|under|Under|Behind) /);
    }
  });
});
