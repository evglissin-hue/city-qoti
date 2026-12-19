// P7J: the County Show over the autoplayer's first show (docs/build/cycle-p7j-county-show.md, the
// dead-end hunt): a decent village earns at least one rosette, and nobody wins everything.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { showRun } from './show';

describe('the County Show, played', () => {
  it('judges the first summer and a decent hamlet earns a rosette, not every first', () => {
    const def = content.show!;
    // The first show is on the tenth day (summer day 4); play through it.
    const rows = showRun('willow', 6 + def.day);
    expect(rows).toHaveLength(1);
    const r = rows[0]!;
    expect(r.year).toBe(0);
    expect(r.classes.map((c) => c.cls)).toEqual(def.classes.map((c) => c.id));
    expect(r.classes.filter((c) => c.rosette > 0).length).toBeGreaterThanOrEqual(1);
    expect(r.classes.every((c) => c.rosette === 4)).toBe(false);
  }, 240_000);
});
