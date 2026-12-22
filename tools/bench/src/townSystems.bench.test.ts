import { describe, expect, it } from 'vitest';
import { TOWN_SYSTEMS_SCENES } from './townSystems.bench';

describe('the Town systems’ bench scenes', () => {
  it('are listed one a line, sorted by id, with unique ids', () => {
    const ids = TOWN_SYSTEMS_SCENES.map((s) => s.id);
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('time the patterns pass at Town scale, and report a line', { tags: ['long'] }, () => {
    const result = TOWN_SYSTEMS_SCENES.find((s) => s.id === 'patterns')!.run();
    expect(result.lines).toHaveLength(1);
    expect(result.report).toHaveProperty('medianMs');
  });
});
