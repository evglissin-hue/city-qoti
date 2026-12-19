// C5H acceptance, as P8 left it: the autoplayer never follows the County surveyor's lists, and by the
// guide's last day (the end of the first summer) it has still ticked most of them, on willow and
// hazel.
import { content } from '@qoti/content';
import { GUIDE_LAST_DAY, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, type SeatState } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { autoplay } from '../autoplay';

/** The two seats a real online valley has (the autoplayer plays both without joining them). */
const SEATS: SeatState[] = [
  { seat: 0, name: 'Ada', color: 0xd9822b, lens: 'hearth', lastSeenTick: 0 },
  { seat: 1, name: 'Bo', color: 0x2b8fd9, lens: 'ledger', lastSeenTick: 0 },
];

/** Day index (0 is Spring day 1) of a tick. */
const dayIndex = (t: number) => Math.floor((t + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

/** Plays a seed to the guide's last day; `seated` joins two seats after day 1, as an online valley has. */
function play(seed: string, seated: boolean) {
  let done = !seated;
  return autoplay(seed, GUIDE_LAST_DAY, {
    onDay: (w) => {
      // After the first day: the together step is not open yet, so it has to be earned.
      if (done) return;
      done = true;
      w.seats = SEATS.map((s) => ({ ...s }));
    },
  });
}

describe('the first days guide, played without reading it', { timeout: 240_000 }, () => {
  // The autoplayer plays as one person (no seat ever joins), so the together task is left off the
  // lists as in a solo valley; hazel also plays it seated, where the task is on the lists.
  for (const [seed, seated] of [
    ['willow', false],
    ['hazel', false],
    ['hazel', true],
  ] as const) {
    // P8: the lists tick in any order, so nothing waits behind a slow task. What the autoplayer earns
    // without reading: the Ledger's lane, homes, lodge and farmland, and the Hearth's first wish, each
    // before the last day; and it files what the surveyor ticked.
    it(`ticks the lane, homes, timber, farmland and a wish by the last day in ${seed}${seated ? ', two seats' : ''}`, () => {
      const run = play(seed, seated);
      const g = run.hamlet.world.guide;
      const at = (id: string) => content.guide.steps.findIndex((s) => s.id === id);
      for (const id of ['lane-to-gate', 'first-homes', 'timber', 'farmland', 'first-wish']) {
        const t = g.doneTicks[at(id)] ?? 0;
        expect(t, id).toBeGreaterThan(0);
        expect(dayIndex(t), id).toBeLessThan(GUIDE_LAST_DAY);
      }
      expect(g.step).toBe(g.doneTicks.filter((t) => t > 0).length);
      expect(g.step).toBeGreaterThanOrEqual(5);
      expect(run.actions.some((a) => a.startsWith('task: '))).toBe(true);
      // Only a guide that finished (every task ticked or left off) wrote its Chronicle line.
      const finished = content.guide.steps.every((_, i) => (g.doneTicks[i] ?? 0) !== 0);
      expect(
        run.hamlet.world.chronicle.some((c) => c.kind === 'guide-done' || c.kind === 'guide-done-solo'),
      ).toBe(finished);
      if (finished) expect(g.over).toBe(true);
    });
  }
});
