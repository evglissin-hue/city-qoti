import { describe, expect, it } from 'vitest';
import { TABLE_SCENES } from './table.bench';

describe('the bench scenes of what two people play together', () => {
  it('are listed one a line, sorted by id, with unique ids', () => {
    const ids = TABLE_SCENES.map((s) => s.id);
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('time what is looked at after a command, and report a line', { tags: ['long'] }, () => {
    const result = TABLE_SCENES.find((s) => s.id === 'commands')!.run();
    expect(result.lines).toHaveLength(1);
    expect(result.report).toHaveProperty('afterMs');
  });
});
