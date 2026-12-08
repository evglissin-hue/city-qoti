import { BuildingStatus } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { SIGN_BITS, STATUS_ORDER } from '../render/signs';
import { STATUS_WORDS } from './hamlet';
import { SIGN_FIX, signTroubles, specificLine, topTrouble, troubleOf } from './signWords';

const built = (status: number) => ({ stage: 'built', rt: { status } });
const site = (status: number) => ({ stage: 'construction', rt: { status } });

describe('the words on a sign', () => {
  it('every status bit has short words and a fix, in plain words with no em dash', () => {
    for (const [bit, words] of STATUS_WORDS) {
      const t = troubleOf(bit);
      expect(t.words).toBe(words);
      expect(t.fix.length, `${words} has a fix`).toBeGreaterThan(10);
      expect(t.fix).toMatch(/[.]$/);
      expect(t.fix).not.toMatch(/—/);
    }
    expect(SIGN_FIX.map(([b]) => b).sort()).toEqual(STATUS_WORDS.map(([b]) => b).sort());
  });

  it('every bit a sign can draw has its picture in the atlas', () => {
    for (const bit of STATUS_ORDER) {
      if (!(SIGN_BITS & bit)) continue;
      expect(troubleOf(bit).icon).toBeGreaterThanOrEqual(0);
    }
  });

  it('puts the most pressing trouble first, as the sign does', () => {
    const t = signTroubles(
      built(BuildingStatus.noWorkers | BuildingStatus.noRoad | BuildingStatus.outputFull),
    );
    expect(t.map((x) => x.words)).toEqual([
      'No road at the door',
      'Nobody works here yet',
      'Output is piling up',
    ]);
  });

  it('a site shows only its waits; a built place never shows them, nor a pause', () => {
    expect(
      signTroubles(site(BuildingStatus.waitingBuilders | BuildingStatus.noRoad)).map((x) => x.bit),
    ).toEqual([BuildingStatus.waitingBuilders]);
    expect(topTrouble(built(BuildingStatus.waitingMaterials | BuildingStatus.paused))).toBeNull();
  });

  it("takes the sim's own line only when it says more than the words", () => {
    const input = troubleOf(BuildingStatus.missingInput);
    expect(specificLine(['Nobody works here yet', 'Waiting for flour'], input)).toBe('Waiting for flour.');
    expect(specificLine(['Waiting for inputs'], input)).toBeNull();
    expect(specificLine(undefined, input)).toBeNull();
    const road = troubleOf(BuildingStatus.noRoad);
    expect(specificLine(['No road at the door'], road)).toBeNull();
    const builders = troubleOf(BuildingStatus.waitingBuilders);
    expect(
      specificLine(['Waiting for 4 planks', 'Waiting for a builder: they work from 8:00 to 19:00'], builders),
    ).toBe('Waiting for a builder: they work from 8:00 to 19:00.');
  });
});
