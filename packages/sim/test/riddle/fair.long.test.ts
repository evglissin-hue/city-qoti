// A riddle is fair before it opens: either half of the clues leaves two or three of the six, both together
// leave one, and any one clue may be missed and the rest still do it. Held over thousands of riddles drawn in
// three grown towns, each with people moved about first, so that no two draws see quite the same town.
import { RIDDLE, riddles } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { rollOrder } from '../../src/rng/roll';
import { dayIndex } from '../../src/systems/economy/time';
import { unfair, planRiddle, type PlannedClue } from '../../src/systems/riddle/generate';
import { stock, town, TOWN_NAMES } from './kit';

/** Moves a few people's work, homes and habits about, so that a town is not the same town twice. */
function shuffle(s: WorldState, n: number): void {
  const grown = s.residents.filter((r) => r.stage !== 'child');
  const jobs = rollOrder(
    s,
    'test-jobs',
    grown.map((r) => r.jobId),
    n,
  );
  const picked = rollOrder(s, 'test-who', grown, n).slice(0, Math.ceil(grown.length / 3));
  for (const [i, r] of picked.entries()) {
    r.jobId = jobs[i]!;
    if (i % 5 === 0) r.traits = [...r.traits].reverse();
  }
  for (const h of rollOrder(s, 'test-homes', s.households, n).slice(0, 6)) h.arrivedDay = (n * 7 + h.id) % 80;
}

const PER_TOWN = 1000;

describe('every riddle is fair before it opens', () => {
  for (const name of TOWN_NAMES) {
    it(`over ${PER_TOWN} of them in ${name}`, { timeout: 600_000 }, () => {
      const s = town(name);
      stock(s);
      const kinds = new Map<string, number>();
      let made = 0;
      for (let n = 0; n < PER_TOWN; n++) {
        if (n % 20 === 0) shuffle(s, n);
        const only = riddles[n % riddles.length]!.id;
        const plan = planRiddle(s, dayIndex(s.tick) + n, only);
        if (!plan) continue;
        made += 1;
        const clues: PlannedClue[] = plan.clues;
        const why = unfair(plan.suspects, plan.behind.s.r.id, clues);
        expect(why, `${only} on ${n}`).toBeNull();
        // The culprit is a person who could have walked it, and so is everybody else.
        for (const id of plan.suspects)
          expect(s.residents.some((r) => r.id === id && r.stage !== 'child')).toBe(true);
        // Six names, so that asking one of them by name is asking one of them.
        const given = plan.suspects.map((id) => s.residents.find((r) => r.id === id)!.given);
        expect(new Set(given).size).toBe(6);
        for (const c of clues) kinds.set(c.kind, (kinds.get(c.kind) ?? 0) + 1);
      }
      // Most towns have somebody for most of them, and a riddle uses more than a couple of kinds of clue.
      expect(made).toBeGreaterThan(PER_TOWN * 0.7);
      expect(kinds.size).toBeGreaterThan(RIDDLE.clues[1] * 2);
    });
  }
});
