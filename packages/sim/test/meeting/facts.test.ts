// What a brief says (docs/spec/23-two-at-the-table.md, 5): true, filled, and enough of it. Read off a real
// village of a hundred and seventy (the version 14 fixture) on a morning, and off small towns built for
// the readings that one has nothing to say to.
import { content, MEETING, petitionById, petitions, READINGS, type ReadingId } from '@qoti/content';
import { beforeAll, describe, expect, it } from 'vitest';
import { MAP_SIZE, PENNIES_PER_COIN, TICKS_PER_DAY } from '../../src/constants';
import type { Resident, WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { findById } from '../../src/state/entities';
import { deserialize } from '../../src/state/serialize';
import { priceOf } from '../../src/systems/market/api';
import { type Choice, choosePetition, meets, ready } from '../../src/systems/meeting/choose';
import { type Asking, firstNames, readFact, spotWords } from '../../src/systems/meeting/facts';
import { readTown, type Town } from '../../src/systems/meeting/town';
import { countWord, fillWords, type Words } from '../../src/systems/meeting/words';
import { residentName } from '../../src/view/hamlet';
import v14 from '../golden/v14-grown-village.json';
import { meetingVillage } from './kit';

let grown: Town;
beforeAll(() => {
  const state = deserialize(base64ToBytes(v14.save));
  // The save was made in the middle of a day: read it as the next morning would, with last evening closed.
  state.tick = Math.ceil(state.tick / TICKS_PER_DAY) * TICKS_PER_DAY;
  grown = readTown(state);
});

const WORDS: ReadonlyMap<string, readonly string[]> = new Map(READINGS.map(([id, w]) => [id, w]));

/** Everything a petition could say of a town, each fact all three ways. */
function said(t: Town, c: Choice): { id: ReadingId; words: Words; lines: string[] }[] {
  return c.def.sides.flatMap((side, i) => {
    const [by, against] = i === 0 ? c.pair.people : ([...c.pair.people].reverse() as [Resident, Resident]);
    const known: Words = [
      ['town', t.state.settings.townName],
      ['by', residentName(by)],
      ['against', residentName(against)],
      ...spotWords(t, c.spot),
    ];
    return side.facts.flatMap((f) => {
      const words = readFact(f.reads, { t, by, against, spot: c.spot });
      return words
        ? [
            {
              id: f.reads,
              words,
              lines: f.says.map((line) => firstNames(fillWords(line, words, known), known)),
            },
          ]
        : [];
    });
  });
}

/** One reading of a small village, after `change`, by two people who live in it. */
function read(id: ReadingId, change: (state: WorldState, a: Resident, b: Resident) => void): Words | null {
  const state = meetingVillage();
  const [a, b] = state.residents.filter((r) => r.stage === 'adult') as [Resident, Resident];
  change(state, a, b);
  const t = readTown(state);
  return readFact(id, { t, by: a, against: b, spot: undefined } satisfies Asking);
}

describe('the grown village', () => {
  it('can hear nearly all of them, and has three things to say for either side of each', () => {
    const heard = petitions.filter((p) => meets(grown, p)).map((p) => ready(grown, p)!);
    expect(heard.length).toBeGreaterThanOrEqual(12);
    for (const c of heard)
      for (const [i, brief] of c.briefs.entries()) {
        expect(brief, c.def.sides[i]!.custom).toHaveLength(MEETING.facts);
        expect(new Set(brief).size).toBe(MEETING.facts);
      }
  });

  it('begins with one made to begin with', () => {
    expect(choosePetition(grown)!.def.id).toBe(MEETING.first[0]);
  });

  it('fills every sentence, hands over the words each reading says it does, and keeps them short', () => {
    for (const p of petitions) {
      const c = ready(grown, p);
      if (!c) continue;
      for (const { id, words, lines } of said(grown, c)) {
        expect(
          words.map(([k]) => k),
          id,
        ).toEqual(WORDS.get(id));
        for (const line of lines) {
          expect(line, id).not.toMatch(
            /[{}]|undefined|NaN|(^|[^\w-])(no|one|0|1) (people|families|elders|children)\b/i,
          );
          expect(line.length, line).toBeLessThanOrEqual(230);
        }
      }
    }
  });

  it('tells the truth: counts are the counts', () => {
    const { state } = grown;
    const by = grown.grown[0]!;
    const a: Asking = { t: grown, by, against: grown.grown[1]!, spot: undefined };
    const n = (id: ReadingId): unknown => readFact(id, a)?.find(([k]) => k === 'n')?.[1];
    expect(n('children')).toBe(grown.people.filter((r) => r.stage === 'child').length);
    expect(n('elders')).toBe(grown.people.filter((r) => r.stage === 'elder').length);
    expect(n('night-owls')).toBe(grown.grown.filter((r) => r.traits.includes('night-owl')).length);
    expect(n('families')).toBe(state.households.filter((h) => h.homeId !== 0).length);
    expect(n('guide')).toBe(state.nature.guide.length);
    expect(n('tavern')).toBe(grown.tavern!.last);
    expect(n('vegetables')).toBe(state.economy.yesterday.produced[content.goodIndex.get('vegetables')!]);
    expect(n('stood')).toBe(state.evenings.tonight.stood);
    // Whoever it names is somebody else, and is one.
    const [, name] = readFact('elders', a)!.find(([k]) => k === 'a')!;
    expect(grown.people.find((r) => residentName(r) === name)?.stage).toBe('elder');
  });

  it('is brought by people it belongs to, who have a couple of hearts for the town', () => {
    for (const p of petitions) {
      const c = ready(grown, p);
      if (!c) continue;
      for (const r of c.pair.people) expect(r.bond, `${p.id}: ${residentName(r)}`).toBeGreaterThanOrEqual(2);
      expect(c.pair.between, p.id).toBeDefined();
    }
  });
});

describe('what a small village has to say', () => {
  it('nothing about a count of one, a price that has not moved, or a night nobody was out', () => {
    expect(read('fishers', () => {})).toBeNull();
    expect(read('loaf-price', (s) => (s.market.prices[content.goodIndex.get('bread')!] = 200))).toBeNull();
    expect(read('tavern', () => {})).toBeNull();
    expect(read('against-at-tavern', () => {})).toBeNull();
    expect(read('raid', () => {})).toBeNull();
    expect(read('cold-last-winter', () => {})).toBeNull();
  });

  it('that the one who wants the tavern shut was in it', () => {
    const words = read('against-at-tavern', (s, _a, b) => {
      const id = s.places.find((p) => p.id.startsWith('host:'))!.id;
      b.roundDay = 5;
      b.round = [{ place: id, kind: 'sit', tile: 0, draw: 50, flags: 3, arrived: 1 }];
    });
    expect(words).toEqual([['place', 'the tavern']]);
  });

  it('who has nobody, and since when; and who has not seen a friend', () => {
    const words = read('friendless', (s) => {
      for (const h of s.households) h.arrivedDay = 0;
    });
    expect(words?.map(([k]) => k)).toEqual(['n', 'a', 'days']);
    expect(words![2]![1]).toBe(6);
    const apart = read('friends-not-met', (s, a) => {
      const other = s.residents.find((r) => r.stage === 'adult' && r.householdId !== a.householdId)!;
      a.friends = [{ id: other.id, level: 2, points: 40, lastMet: 1 }];
      other.friends = [{ id: a.id, level: 2, points: 40, lastMet: 1 }];
    });
    expect(apart![2]).toEqual(['days', 5]);
  });

  it('what went over the hill, what is in the purses, and what the loaf costs now', () => {
    const raid = read('raid', (s) => {
      s.threats.history = [
        { tick: 2 * TICKS_PER_DAY, band: 'small', side: 'n', stolen: 12, captured: 0, repelled: false },
      ];
    });
    expect(raid).toEqual([
      ['days', 4],
      ['n', 12],
    ]);
    const purses = read('purses', (s) => {
      for (const h of s.households) h.savings = 300;
      s.households[0]!.savings = 90 * PENNIES_PER_COIN;
      s.households[1]!.savings = 0;
    });
    expect(purses!.slice(1)).toEqual([
      ['rich', '90 coins'],
      ['poor', 'nothing'],
    ]);
    const loaf = read('loaf-price', (s) => (s.market.prices[content.goodIndex.get('bread')!] = 320));
    expect(loaf).toEqual([
      ['now', '3.20 coins'],
      ['usual', '2 coins'],
    ]);
  });

  it('what is in the storehouse and in no shop, when somebody asked for it', () => {
    const honey = content.goodIndex.get('honey')!;
    const words = read('stuck-in-store', (s) => {
      for (const b of s.buildings) b.rt?.store.fill(0);
      s.market.demand = content.goods.map(() => 0);
      s.market.demand[honey] = 2;
      s.buildings.find((b) => b.def === 'storehouse')!.rt!.store[honey] = 9;
    });
    expect(words!.slice(0, 2)).toEqual([
      ['good', 'honey'],
      ['n', 9],
    ]);
    expect(words![2]![1]).toBeGreaterThanOrEqual(4);
  });

  it('that the one baker has less put by than most of the people they feed', () => {
    const state = meetingVillage();
    const baker = state.residents.find((r) => findById(state.buildings, r.jobId)?.trade === 'baker')!;
    for (const h of state.households) h.savings = 5000;
    findById(state.households, baker.householdId)!.savings = 800;
    const t = readTown(state);
    const c = ready(t, petitionById.get('bread')!)!;
    expect(findById(state.buildings, c.pair.people[1].jobId)?.trade).toBe('baker');
    const words = readFact('by-purse', { t, by: baker, against: c.pair.people[0], spot: undefined });
    expect(words).toEqual([
      ['coins', '8 coins'],
      ['n', state.households.length - 1],
    ]);
    expect(priceOf(state, content.goodIndex.get('bread')!)).toBeGreaterThan(0);
  });

  it('finds the old tree by the lane and knows which street it is in', () => {
    const state = meetingVillage();
    // Two trees by lane A: a birch where few go, an oak where many do.
    const lane = 50 * MAP_SIZE;
    state.map.tree[lane + MAP_SIZE + 90] = 2 * 8 + 3;
    state.map.tree[lane + MAP_SIZE + 60] = 1 * 8 + 3;
    state.streets = [{ id: 9001, anchor: lane + 40, name: 'Mill Lane' }];
    state.map.footfallDay[lane + 60] = 40;
    for (const r of state.residents) r.traits = ['practical', 'romantic'];
    const c = ready(readTown(state), petitionById.get('oak-or-lane')!)!;
    expect(c.spot!.tile).toBe(lane + MAP_SIZE + 60);
    expect(spotWords(readTown(state), c.spot)).toEqual([
      ['street', 'Mill Lane'],
      ['tree', 'oak'],
    ]);
  });
});

describe('the words themselves', () => {
  it('writes a count as a word up to twenty, and at the head of a sentence up to ninety-nine', () => {
    expect(countWord(0)).toBe('no');
    expect(fillWords('{N} of {n}, and {N} more', [['n', 41]])).toBe('Forty-one of 41, and Forty-one more');
    expect(fillWords('{N} loads', [['n', 482]])).toBe('482 loads');
    expect(fillWords('{Place} and {place}', [['place', 'the tavern']])).toBe('The tavern and the tavern');
    expect(fillWords('{nobody}', [])).toBe('{nobody}');
  });

  it('names somebody in full once, and by their first name after that', () => {
    expect(
      firstNames("Ivy Alderley lives by it. Ivy Alderley's side is the north.", [['by', 'Ivy Alderley']]),
    ).toBe("Ivy Alderley lives by it. Ivy's side is the north.");
  });
});
