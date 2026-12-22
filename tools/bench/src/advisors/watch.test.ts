// The day of the Town's trial, as a pair that means to weather it spends it: the Watch at the three doors
// the gang wants, a watchtower on order by the richest, and the town turned out for a fourth.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { content } from '@qoti/content';
import { deserialize, frontOf, richestStores, seasonAt, TICKS_PER_HOUR, TRIAL_RAIDERS } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { base64ToBytes } from '../../../../packages/sim/src/state/base64';
import { resumedTown, runTicks, type Hamlet } from '../hamlet';
import { Planner } from '../planner';
import { trialByRaid, watch, WATCH_TOWN } from './watch';

const GROWN = new URL('../../../../packages/sim/test/golden/v13-willow-day60.json', import.meta.url);

/** The grown Village as a Town at eight on its trial's day, in its third year, with a Watch of six. */
function trialDay(): Hamlet {
  const h = resumedTown(
    deserialize(
      base64ToBytes((JSON.parse(readFileSync(fileURLToPath(GROWN), 'utf8')) as { save: string }).save),
    ),
  );
  const w = h.world;
  // The save is of a day's end, 23:00.
  runTicks(h, 9 * TICKS_PER_HOUR);
  w.settings.threat = 'standard';
  w.charter.rank = 'town';
  const { season, year, day } = seasonAt(w.tick);
  expect(year).toBeGreaterThan(0);
  w.trial = {
    kind: 'raid',
    charter: 'town',
    season: season as 0 | 1 | 2 | 3,
    year,
    status: 'running',
    measured: [],
  };
  w.threats.scheduled = {
    season: season as 0 | 1 | 2 | 3,
    year,
    day,
    side: 'n',
    band: 'medium',
    strength: TRIAL_RAIDERS,
    telegraphTick: w.tick - 1,
    signs: ['tracks'],
  };
  w.projects.turnOut = { active: null, lastSeason: -1 };
  w.watch.members = w.residents
    .filter((r) => r.stage === 'adult')
    .slice(0, WATCH_TOWN)
    .map((r) => r.id);
  w.watch.target = WATCH_TOWN;
  w.watch.posture = [];
  return h;
}

describe("the watch advisor on the trial's day", () => {
  it("knows the trial's season for this one", () => {
    const w = trialDay().world;
    expect(trialByRaid(w)).toBe(true);
    w.trial!.year += 1;
    expect(trialByRaid(w)).toBe(false);
  });

  it('posts the Watch at the three doors the gang wants, orders a tower and calls the town out', () => {
    const h = trialDay();
    const w = h.world;
    watch.create(new Planner(h)).visit({ afternoon: false });
    const doors = richestStores(w, 3).map(frontOf);
    expect(doors).toHaveLength(3);
    expect(w.watch.posture).toEqual(doors);
    expect(w.projects.turnOut.active?.kind).toBe('raid');
  });

  it("leaves the turn-out's door to the turn-out, though it has become the richest by the afternoon", () => {
    const h = trialDay();
    const w = h.world;
    const advisor = watch.create(new Planner(h));
    advisor.visit({ afternoon: false });
    const posts = [...w.watch.posture];
    // The neighbors keep the richest door the Watch has not taken. A cartload comes in at it.
    const fourth = richestStores(w, 4)[3]!;
    const cloth = content.goodIndex.get('cloth')!;
    fourth.rt!.store[cloth] = fourth.rt!.store[cloth]! + 400;
    expect(richestStores(w, 1)[0]!.id).toBe(fourth.id);
    advisor.visit({ afternoon: true });
    expect(w.watch.posture).toEqual(posts);
    expect(w.watch.posture).not.toContain(frontOf(fourth));
  });
});
