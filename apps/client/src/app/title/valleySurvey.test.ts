import { defaultSettings, generateValley, LEAN_IDS, type LeanId } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { measure, SURVEYED, surveyOf, type Surveyed } from './valleySurvey';

const SEEDS = ['hazel', 'willow', 'ember', 'b2', 'q7', 'moss'];
const valley = (seed: string, lean?: LeanId) => generateValley(seed, { ...defaultSettings(), lean });

/** The middle of the marks a kind of valley gets for each thing, over a handful of seeds. */
function typical(lean?: LeanId): Record<Surveyed, number> {
  const all = SEEDS.map((s) => surveyOf(valley(s, lean)));
  const middle = (k: Surveyed) => all.map((s) => s[k]).sort((a, b) => a - b)[Math.floor(all.length / 2)]!;
  return Object.fromEntries(SURVEYED.map((k) => [k, middle(k)])) as Record<Surveyed, number>;
}

describe('the survey on the New Valley cards', () => {
  it('counts what is there within a walk of the hall, the same every time, in marks of one to five', () => {
    for (const lean of [undefined, ...LEAN_IDS]) {
      const v = valley('hazel', lean);
      expect(surveyOf(v)).toEqual(surveyOf(valley('hazel', lean)));
      for (const k of SURVEYED) {
        expect(measure(v)[k], `${lean} ${k}`).toBeGreaterThanOrEqual(0);
        expect(surveyOf(v)[k], `${lean} ${k}`).toBeGreaterThanOrEqual(1);
        expect(surveyOf(v)[k], `${lean} ${k}`).toBeLessThanOrEqual(5);
      }
    }
  });

  it('shows on the marks what each kind of valley is for, against an ordinary one', () => {
    const ordinary = typical();
    expect(typical('river').water).toBeGreaterThanOrEqual(ordinary.water + 2);
    expect(typical('plain').soil).toBeGreaterThan(ordinary.soil);
    expect(typical('plain').soil).toBe(5);
    expect(typical('works').stone).toBeGreaterThanOrEqual(ordinary.stone + 2);
    expect(typical('works').woods).toBeGreaterThanOrEqual(ordinary.woods);
    expect(typical('garden').water).toBeGreaterThan(ordinary.water);
    // And an ordinary valley is just that: nowhere empty, and at the top of nothing.
    for (const k of SURVEYED) {
      expect(ordinary[k], k).toBeGreaterThan(1);
      expect(ordinary[k], k).toBeLessThan(5);
    }
  });
});
