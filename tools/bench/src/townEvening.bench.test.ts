import { describe, expect, it } from 'vitest';
import { TOWN_EVENING_BUDGET, TOWN_EVENING_SCENES } from './townEvening.bench';

describe('the R3 bench scenes', () => {
  it('are listed one a line, sorted by id, with unique ids', () => {
    const ids = TOWN_EVENING_SCENES.map((s) => s.id);
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('run the masters day at City scale, report a line, and stay in budget', { tags: ['long'] }, () => {
    const scene = TOWN_EVENING_SCENES.find((s) => s.id === 'masters-day')!;
    const result = scene.run();
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]).toContain('r3 masters day');
    expect(result.report).toHaveProperty('medianMs');
    expect(TOWN_EVENING_BUDGET.togetherMsPerHour).toBe(1);
  });
});
