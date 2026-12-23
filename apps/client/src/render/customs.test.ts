// What the town meeting leaves in the street, planned over a real grown village: every custom there is
// shows somewhere, on ground it can stand on, at the hours it is out, and the people in it turn up when
// they should and not otherwise.
import { bathingTreads, BATHING_TREAD } from '@qoti/art';
import { customById, petitions } from '@qoti/content';
import { buildView, DAYS_PER_SEASON, type Meeting, type MeetingView } from '@qoti/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import v14 from '../../../../packages/sim/test/golden/v14-grown-village.json';
import { base64ToBytes } from '../../../../packages/sim/src/state/base64';
import { deserialize } from '../../../../packages/sim/src/state/serialize';
import { meetingFixture } from '../app/meetingFixture';
import { Mirror } from '../state/mirror';
import {
  bathingPlaces,
  boardAt,
  isOut,
  layOn,
  planCustoms,
  roomToSpare,
  SHOWN_IN,
  SHOWS,
  type CustomReads,
  type CustomsPlan,
  type SkyReads,
} from './customs';
import { customPoses, planParts, resetCustomPoses, stagedCustomDoing } from './customPoses';
import { tickAt } from './moments';
import type { ExtraFigure, PoseFrame } from './poses';

/** The grown village with every petition it can hear settled one way. */
function village(side: 0 | 1): Mirror {
  const state = deserialize(base64ToBytes(v14.save));
  meetingFixture(state, `settled:${side}`);
  const m = new Mirror();
  m.load(buildView(state));
  return m;
}

const reads = (m: Mirror): CustomReads => m as unknown as CustomReads;
const size = (p: CustomsPlan): number =>
  p.placed.length + p.strips.length + p.lines.length + p.cloths.length + p.steps.length + p.hens.length;

let towns: [Mirror, Mirror];
beforeAll(() => {
  towns = [village(0), village(1)];
});

describe('every custom can be seen', () => {
  it('in the plan, or in the module that already draws what it bends, and never in neither', () => {
    for (const p of petitions)
      for (const s of p.sides)
        expect(SHOWS[s.custom] !== undefined || SHOWN_IN[s.custom] !== undefined, s.custom).toBe(true);
    for (const id of [...Object.keys(SHOWS), ...Object.keys(SHOWN_IN)])
      expect(customById.has(id), `${id} is a custom`).toBe(true);
  });

  it('in the grown village, each one that was settled there', () => {
    let seen = 0;
    for (const m of towns)
      for (const c of m.meeting.value!.settled) {
        if (!SHOWS[c.id]) continue;
        // No inn there, and so no lamp over its door; and nothing for a candle but somebody's empty bed.
        if (c.id === 'strangers-at-the-inn') continue;
        expect(size(planCustoms(reads(m), [c.id])), c.id).toBeGreaterThan(0);
        seen++;
      }
    expect(seen).toBeGreaterThan(18);
  });

  it('the same on both screens', () => {
    for (const m of towns) expect(planCustoms(reads(m))).toEqual(planCustoms(reads(m)));
  });
});

describe('where things stand', () => {
  it('is never inside a wall, up a tree or under water', () => {
    const free = new Set([
      'clothes',
      'ladder',
      'linePost',
      'snowman',
      'stoneRing',
      'stump',
      'wattleRun',
      'wayStone',
    ]);
    for (const m of towns)
      for (const p of planCustoms(reads(m)).placed) {
        if (!free.has(p.piece)) continue;
        const [x, z] = [Math.floor(p.x), Math.floor(p.z)];
        expect(m.occupant(x, z), `${p.piece} at ${x}, ${z}`).toBe(0);
        expect(m.water(x, z), `${p.piece} at ${x}, ${z}`).toBe(0);
        if (p.piece !== 'stoneRing') expect(m.tree(x, z), `${p.piece} at ${x}, ${z}`).toBe(0);
      }
  });

  it('gives two farms two runs for their hens, and keeps the hens inside them', () => {
    const p = planCustoms(reads(towns[1]), ['hens-behind-fences']);
    const runs = p.placed.map((q) => `${Math.floor(q.x)},${Math.floor(q.z)}`);
    expect(runs.length).toBeGreaterThan(1);
    expect(new Set(runs).size).toBe(runs.length);
    for (const [i, y] of p.hens.entries()) {
      const at = p.placed[i]!;
      expect(y.rect[0]).toBeGreaterThan(at.x - 0.55);
      expect(y.rect[2]).toBeLessThan(at.x + 0.55);
    }
  });

  it('puts a candle only where there is a bed to spare', () => {
    const m = towns[0];
    const p = planCustoms(reads(m), ['strangers-asked-in']);
    expect(p.placed.length).toBeLessThanOrEqual(roomToSpare(reads(m)).length);
    expect(p.glows).toHaveLength(p.placed.length);
  });

  it('lays the bathing steps on the bank they are on: down to the water, and not under the turf', () => {
    // A bank that is flat, then falls away the steeper the nearer the river, as the drawn ones do.
    const bank = (d: number): number => (d < 0.2 ? 0.5 : 0.5 - (d - 0.2) ** 2 * 1.1);
    const water = -0.06;
    const { back, top, drop } = layOn(bank, water);
    const [deep, down] = BATHING_TREAD;
    const n = bathingTreads(drop);
    expect(top).toBeCloseTo(bank(back), 5);
    // The water's edge is a step's depth from the last step but one.
    let shore = 0;
    while (bank(shore) > water) shore += 0.01;
    expect(Math.abs(back + (n - 1) * deep - shore)).toBeLessThan(deep * 1.5);
    for (let k = 1; k < n; k++) expect(bank(back + deep * (k + 0.5)) - (top - k * down)).toBeLessThan(0.09);
  });
});

describe('when things are out', () => {
  const sky = (over: Partial<SkyReads>): SkyReads => ({
    hour: 12,
    season: 0,
    day: 1,
    snow: 0,
    wet: 0,
    ...over,
  });

  it('is by night, on the sixth day, while snow lies, or on a warm dry afternoon', () => {
    expect(isOut('always', sky({ hour: 3 }))).toBe(true);
    expect([1, 12, 20].map((hour) => isOut('night', sky({ hour })))).toEqual([true, false, true]);
    expect([5, 6].map((day) => isOut('sixth', sky({ day })))).toEqual([false, true]);
    expect(isOut('sixth', sky({ day: 6, hour: 22 }))).toBe(false);
    expect([0, 0.8].map((snow) => isOut('snow', sky({ snow })))).toEqual([false, true]);
    expect([0, 1, 2, 3].map((season) => isOut('warm', sky({ season, hour: 15 })))).toEqual([
      false,
      true,
      false,
      false,
    ]);
    expect(isOut('warm', sky({ season: 1, hour: 15, wet: 0.8 }))).toBe(false);
  });
});

/** A petition up in the village, brought by two people who live there. */
function posted(m: Mirror, over: Partial<MeetingView> = {}): Meeting {
  const [a, b] = [...m.residents.values()].filter((r) => r.stage === 'adult');
  const def = petitions[0]!;
  const now = {
    petition: def.id,
    season: 9,
    posted: 54,
    opens: 56,
    closes: 58,
    sides: def.sides.map((s, i) => ({
      custom: s.custom,
      by: (i ? b : a)!.id,
      name: 'A B',
      temper: 'warm',
      asks: '',
      facts: [],
    })),
    dealt: [],
    hands: [],
    words: [],
  } as unknown as Meeting;
  m.meeting.value = { now, settled: [], open: true, ...over };
  return now;
}

describe('the board outside the hall', () => {
  it('stands on open ground by the door from the first petition on, with what is on it now', () => {
    const m = village(0);
    const tick = tickAt(56, 15);
    const settled = m.meeting.value!.settled;
    expect(boardAt(reads(m), tick)!.papers).toBe('none');
    const now = posted(m);
    const up = boardAt(reads(m), tick)!;
    expect(up.papers).toBe('up');
    expect(m.occupant(Math.floor(up.x), Math.floor(up.z))).toBe(0);
    const hall = [...m.buildings.values()].find((b) => b.def === 'town-hall')!;
    expect(Math.hypot(up.x - hall.x - 2, up.z - hall.z - 2)).toBeLessThan(8);
    // Settled: the one that won has the wax, until the season turns.
    const row = { ...settled[0]!, id: now.sides[1].custom, petition: now.petition };
    m.meeting.value = { now: null, open: false, settled: [row], last: now };
    expect(boardAt(reads(m), tick)!.papers).toBe('sealed-1');
    expect(boardAt(reads(m), tick + DAYS_PER_SEASON * 4800)!.papers).toBe('none');
    m.meeting.value = { now: null, open: false, settled: [] };
    expect(boardAt(reads(m), tick)).toBeNull();
  });
});

describe('the people in it', () => {
  const scenes = (m: Mirror, tick: number): string[] => [
    ...new Set(
      planParts(reads(m), tick)
        .filter((p) => tick >= p.from && tick < p.to)
        .map((p) => p.scene),
    ),
  ];

  it('stand outside the hall while it is open, and only then', () => {
    const m = village(0);
    posted(m);
    m.meeting.value = { ...m.meeting.value!, settled: [] };
    expect(scenes(m, tickAt(56, 13))).toEqual([]);
    expect(scenes(m, tickAt(56, 16))).toEqual(['hall']);
    expect(scenes(m, tickAt(56, 23))).toEqual([]);
    m.meeting.value = { ...m.meeting.value!, open: false };
    expect(scenes(m, tickAt(56, 16))).toEqual([]);
  });

  it('dance to a fiddle until eleven, swim on a summer afternoon, and line up on the sixth morning', () => {
    const [warm, market] = towns;
    warm.weather.value = { ...warm.weather.value!, today: 'clear' };
    market.weather.value = { ...market.weather.value!, today: 'clear' };
    // Day 51 is in a spring and 55 in a summer; 59 is the last of a season.
    expect(scenes(warm, tickAt(51, 22))).toEqual(['fiddle']);
    expect(scenes(warm, tickAt(51, 23.5))).toEqual([]);
    expect(scenes(warm, tickAt(51, 15))).toEqual([]);
    expect(scenes(warm, tickAt(55, 15))).toEqual(['swim']);
    expect(scenes(market, tickAt(59, 10))).toEqual(['market']);
    expect(scenes(market, tickAt(58, 10))).toEqual([]);
    warm.weather.value = { ...warm.weather.value, today: 'rain' };
    expect(scenes(warm, tickAt(55, 15))).toEqual([]);
    expect(bathingPlaces(reads(warm)).length).toBeGreaterThan(3);
  });

  it('are residents the sim has indoors, the two who brought it at their own ends of the board', () => {
    const m = village(0);
    const now = posted(m);
    m.meeting.value = { ...m.meeting.value!, settled: [] };
    m.tick.value = tickAt(56, 16);
    resetCustomPoses();
    const brought: number[] = now.sides.map((s) => s.by);
    const out = [...m.residents.keys()].filter((id) => !brought.includes(id)).slice(0, 55);
    const f: PoseFrame = { mirror: m, now: 100, outdoors: new Set(out) };
    expect(customPoses.frame(f)).toBe(true);
    const extras: ExtraFigure[] = [];
    customPoses.extras!(f, extras);
    expect(extras.length).toBeGreaterThan(6);
    expect(new Set(extras.map((e) => e.id)).size).toBe(extras.length);
    for (const e of extras) {
      expect(out).not.toContain(e.id);
      expect(customPoses.pose(e.id, 0, 0, f)).not.toBeNull();
      expect(stagedCustomDoing(e.id)).toBe('Outside the hall, with an opinion');
    }
    const ids = extras.map((e) => e.id);
    for (const id of brought) expect(ids).toContain(id);
    // One of them is called away: somebody else has the place, and nobody is in two.
    const gone = ids.find((id) => !brought.includes(id))!;
    const next: ExtraFigure[] = [];
    customPoses.extras!({ ...f, outdoors: new Set([...out, gone]) }, next);
    expect(next.map((e) => e.id)).not.toContain(gone);
    expect(stagedCustomDoing(gone)).toBeNull();
    resetCustomPoses();
  });
});
