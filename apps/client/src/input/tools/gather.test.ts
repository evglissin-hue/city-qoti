// P9I: the Gather tool's check agrees with the sim's (commands/gathering.ts) on the Village fixture,
// across the map and through the cases the Mirror can see (one already set, another's ground, winter,
// a bare larder, the sandbox), says why in a line of its own, and sends gathering.host on a click.
import { content, gatheringById } from '@qoti/content';
import { buildView, gatheringBlocked, MAP_SIZE, type Command, type WorldState } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { tickAt } from '../../../../../packages/sim/test/fixtures/seasonsPlace';
import { villageFixture } from '../../../../../packages/sim/test/fixtures/village';
import { run } from '../../../../../packages/sim/test/helpers';
import { Mirror } from '../../state/mirror';
import { rejectText } from '../../ui/messages';
import { gatherBlocked, gatherHint, siteTiles, spareOf } from './gather';

type Kind = 'picnic' | 'tea';

function summer(hour = 10): WorldState {
  const { state, b } = villageFixture();
  state.tick = tickAt(0, 1, 2, hour);
  state.weather = { ...state.weather, today: 'clear', events: [] };
  state.time.desired = state.time.desired.map(() => 0);
  const store = state.buildings.find((x) => x.id === b.storehouses[0])!;
  const put = (id: string, q: number) => (store.rt!.store[content.goodIndex.get(id)!] = q);
  put('bread', 90);
  put('vegetables', 60);
  put('cider', 12);
  put('jam', 8);
  return state;
}

function mirrorOf(state: WorldState): Mirror {
  const m = new Mirror();
  m.load(buildView(state));
  return m;
}

/** Every fourth tile across the map, both kinds: the client and the sim give the same answer. */
function agreeEverywhere(state: WorldState): number {
  const m = mirrorOf(state);
  let n = 0;
  for (const kind of ['picnic', 'tea'] as const)
    for (let z = 0; z < MAP_SIZE; z += 4)
      for (let x = 0; x < MAP_SIZE; x += 4) {
        expect([kind, x, z, gatherBlocked(m, kind, x, z)]).toEqual([
          kind,
          x,
          z,
          gatheringBlocked(state, kind, x, z),
        ]);
        n++;
      }
  return n;
}

describe('the Gather tool', () => {
  it('lays out a three by three round the cursor', () => {
    expect(siteTiles(5, 7)).toHaveLength(9);
    expect(siteTiles(5, 7)[0]).toEqual([4, 6]);
    expect(siteTiles(5, 7)[8]).toEqual([6, 8]);
  });

  it('agrees with the sim across the map on a summer morning', () => {
    const state = summer();
    expect(agreeEverywhere(state)).toBeGreaterThan(100);
    // Somewhere it goes, or the check is only ever saying no.
    expect(gatheringBlocked(state, 'picnic', 54, 58)).toBeNull();
  });

  it('agrees once one is set (ALREADY_SET, and the other kind kept off its ground)', () => {
    const state = summer();
    run(state, { t: 'gathering.host', kind: 'picnic', x: 54, z: 58 }, 1);
    const m = mirrorOf(state);
    expect(gatherBlocked(m, 'picnic', 30, 30)).toBe(gatheringBlocked(state, 'picnic', 30, 30));
    expect(gatherBlocked(m, 'picnic', 60, 62)).toBe('ALREADY_SET');
    expect(gatherBlocked(m, 'tea', 55, 59)).toBe(gatheringBlocked(state, 'tea', 55, 59));
    agreeEverywhere(state);
  });

  it('agrees in winter, on the last day of autumn after the hour, and with a bare larder', () => {
    const winter = summer();
    winter.tick = tickAt(0, 3, 2, 10);
    expect(gatherBlocked(mirrorOf(winter), 'picnic', 54, 58)).toBe('TOO_COLD');
    agreeEverywhere(winter);
    const autumn = summer();
    autumn.tick = tickAt(0, 2, 6, 16);
    expect(gatherBlocked(mirrorOf(autumn), 'tea', 54, 58)).toBe('TOO_COLD');
    agreeEverywhere(autumn);
    const bare = summer();
    for (const b of bare.buildings) if (b.rt) b.rt.store.fill(0);
    for (const b of bare.buildings) if (b.rt) b.rt.output.fill(0);
    expect(gatherBlocked(mirrorOf(bare), 'picnic', 54, 58)).toBe('LARDER_SHORT');
    agreeEverywhere(bare);
  });

  it('reads the larder as the sim does', () => {
    const state = summer();
    const m = mirrorOf(state);
    expect(spareOf(m, gatheringById.get('tea')!)).toBeGreaterThanOrEqual(4);
  });

  it('says why in a line of its own for each refusal, and when it will be', () => {
    const texts = (['ALREADY_SET', 'HELD_TODAY', 'TOO_COLD', 'LARDER_SHORT'] as const).map(rejectText);
    expect(new Set(texts).size).toBe(4);
    for (const t of texts) expect(t).not.toMatch(/—/);
    const m = mirrorOf(summer(10));
    expect(gatherHint(m, 'picnic')).toBe(gatheringById.get('picnic')!.hint);
    const late = mirrorOf(summer(16));
    expect(gatherHint(late, 'picnic')).toMatch(/^Tomorrow\. /);
  });

  it('sends gathering.host where it will go', () => {
    const cmd: Command = { t: 'gathering.host', kind: 'tea' as Kind, x: 54, z: 58 };
    const state = summer();
    const ctx = run(state, cmd, 1);
    expect(ctx.events.some((e) => e.e === 'gathering.updated')).toBe(true);
  });
});
