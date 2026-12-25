import { describe, expect, it } from 'vitest';
import { content } from './index';

// The five leans (docs/build/cycle-p12-one-valley.md). The sim's test checks the ids against LEAN_IDS.
describe('P12H leans', () => {
  it('has the five leans, sorted, each known for goods that exist', () => {
    expect(content.leans.map((l) => l.id)).toEqual(['garden', 'plain', 'river', 'shrine', 'works']);
    for (const l of content.leans) {
      expect(l.goods.length, l.id).toBeGreaterThan(0);
      for (const g of l.goods) expect(content.goodIndex.has(g), `${l.id}: ${g}`).toBe(true);
      expect(content.leanById.get(l.id)).toBe(l);
    }
  });

  it('speaks in the house voice: one line each, no em dash, no exclamation', () => {
    for (const l of content.leans) {
      for (const text of [l.name, l.line, l.knownFor, l.good, l.mind, l.landmark?.visitorsLine ?? '']) {
        expect(text, l.id).not.toMatch(/\u2014|!/);
      }
      // Whoever is choosing reads these three at a time (New Valley): two short sentences each at most.
      for (const text of [l.good, l.mind]) {
        expect(text.length, `${l.id}: ${text}`).toBeLessThanOrEqual(90);
        expect(text.endsWith('.'), l.id).toBe(true);
      }
      expect(l.line.startsWith('{valley}: '), l.id).toBe(true);
      expect(l.line.length, l.id).toBeLessThanOrEqual(96);
    }
  });

  it('gives each landmark a locked piece nobody places', () => {
    const landmarks = content.leans.filter((l) => l.landmark).map((l) => l.id);
    expect(landmarks).toEqual(['garden', 'shrine']);
    for (const l of content.leans) {
      if (!l.landmark) continue;
      const d = content.decorById.get(l.landmark.decor);
      expect(d?.locked, l.id).toBe(true);
      expect(d?.tags, l.id).toContain('lean-landmark');
      expect(d?.cost, l.id).toBeUndefined();
      expect(l.landmark.visitorsPermille).toBe(500);
      expect(l.landmark.visitorsLine).toContain('{coins}');
    }
  });
});
