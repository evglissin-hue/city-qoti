// P5F: homes that look lived in, the art side. Shuttered windows carry open, shut and seam codes at
// one phase per window; washing carries its line's code; weathering darkens the foot of walls and
// greens the north slope by age, and never a fresh home; the new rules dress by household, season
// and weather, seeded and the same for the same subject.
import { content } from '@qoti/content';
import { BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { anchorsFor } from './anchors';
import { resolveDressing, subjectKey, type DressingSubject } from './dressing';
import { decodeHomeGlow, seamGlow, shutterGlow, washingGlow, WASHING_LINE_MAX } from './homeCodes';
import { kitById } from './kits';
import { SURFACE } from './surface';
import { weatherGeometry } from './weathering';

function codes(g: BufferGeometry): ReturnType<typeof decodeHomeGlow>[] {
  const a = g.getAttribute('glow');
  const out: ReturnType<typeof decodeHomeGlow>[] = [];
  for (let i = 0; i < a.count; i++) {
    const c = decodeHomeGlow(a.getX(i));
    if (c) out.push(c);
  }
  return out;
}

describe('home glow codes (P5F)', () => {
  it('round-trip: shutters keep their phase, washing its line', () => {
    for (const p of [0, 0.25, 0.5, 0.99]) {
      expect(decodeHomeGlow(shutterGlow(false, p))).toMatchObject({ kind: 'open' });
      expect(decodeHomeGlow(shutterGlow(true, p))).toMatchObject({ kind: 'shut' });
      expect(decodeHomeGlow(seamGlow(p))).toMatchObject({ kind: 'seam' });
      const d = decodeHomeGlow(Math.fround(shutterGlow(true, p)));
      expect(d && 'phase' in d ? d.phase : -1).toBeCloseTo(Math.min(p, 0.999), 4);
    }
    for (const w of [0, 4, 9])
      for (const line of [0.2, 0.44, WASHING_LINE_MAX]) {
        const d = decodeHomeGlow(Math.fround(washingGlow(w, line)));
        expect(d).toMatchObject({ kind: 'washing', wash: w });
        expect(d && 'line' in d ? d.line : -1).toBeCloseTo(line, 3);
      }
    // Below the codes: panes, flames and pennants are not homes' codes.
    for (const g of [0, 0.5, 1, 2, 3, 5]) expect(decodeHomeGlow(g)).toBeNull();
  });

  it('a shuttered cottage draws each window open, shut and seamed at one phase per window', () => {
    let seen = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = kitById
        .get('cottage')!
        .build({ size: [2, 2], entrance: [1, 1], seed, params: { shutters: true } });
      const cs = codes(g);
      const open = new Set<string>();
      const shut = new Set<string>();
      const seam = new Set<string>();
      for (const c of cs) {
        if (c?.kind === 'open') open.add(c.phase.toFixed(4));
        if (c?.kind === 'shut') shut.add(c.phase.toFixed(4));
        if (c?.kind === 'seam') seam.add(c.phase.toFixed(4));
      }
      if (open.size === 0) continue;
      seen++;
      expect([...shut].sort()).toEqual([...open].sort());
      expect([...seam].sort()).toEqual([...open].sort());
      // Built twice, the same codes: both seats see the same street close up.
      const again = codes(
        kitById.get('cottage')!.build({ size: [2, 2], entrance: [1, 1], seed, params: { shutters: true } }),
      );
      expect(again).toEqual(cs);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('washing lines code every cloth, posts and line never', () => {
    for (const small of [false, true]) {
      const g = kitById.get('yard-washing-line')!.build({ seed: 3, params: { small } });
      const glow = g.getAttribute('glow');
      const surf = g.getAttribute('surface');
      let cloth = 0;
      for (let i = 0; i < glow.count; i++) {
        const c = decodeHomeGlow(glow.getX(i));
        if (surf.getX(i) === SURFACE.cloth) {
          expect(c?.kind).toBe('washing');
          cloth++;
        } else expect(c).toBeNull();
      }
      expect(cloth).toBeGreaterThan(0);
    }
  });
});

describe('weathering (P5F)', () => {
  /** A wall (plaster, 0 to 1 up) facing north, and a roof slope facing north and one facing south. */
  function sample(): BufferGeometry {
    const g = new BufferGeometry();
    const pos = [0, 0, 0, 0, 1, 0, 0, 1.5, 0, 0, 1.5, 0];
    const nor = [0, 0, -1, 0, 0, -1, 0, 0.7, -0.7, 0, 0.7, 0.7];
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new Float32BufferAttribute(new Array(12).fill(0.8), 3));
    g.setAttribute('glow', new Float32BufferAttribute([0, 0, 0, 0], 1));
    g.setAttribute(
      'surface',
      new Uint8BufferAttribute([SURFACE.plaster, SURFACE.plaster, SURFACE.tile, SURFACE.tile], 1),
    );
    return g;
  }
  const col = (g: BufferGeometry, i: number): number[] => {
    const c = g.getAttribute('color');
    return [c.getX(i), c.getY(i), c.getZ(i)];
  };

  it('leaves a fresh home alone', () => {
    const g = weatherGeometry(sample(), 0, [0, -1]);
    for (let i = 0; i < 4; i++) expect(col(g, i)).toEqual(col(sample(), i).map((v) => Math.fround(v)));
  });

  it('darkens a wall at its foot, greens the north slope, and more when old', () => {
    const settled = weatherGeometry(sample(), 1, [0, -1]);
    const old = weatherGeometry(sample(), 2, [0, -1]);
    // The foot of the wall darker than its top; old darker than settled.
    expect(col(settled, 0)[0]!).toBeLessThan(col(settled, 1)[0]!);
    expect(col(old, 0)[0]!).toBeLessThan(col(settled, 0)[0]!);
    // The north slope greener (less red than green relative to the plain color); the south untouched.
    const n = col(old, 2);
    expect(n[1]! - n[0]!).toBeGreaterThan(0);
    expect(col(old, 3)).toEqual(col(sample(), 3).map((v) => Math.fround(v)));
    // North is the world's: the same slope turned away from it takes no moss.
    const turned = weatherGeometry(sample(), 2, [0, 1]);
    expect(col(turned, 2)).toEqual(col(sample(), 2).map((v) => Math.fround(v)));
  });
});

describe('the P5F dressing rules', () => {
  const COTTAGE = anchorsFor(kitById.get('cottage')!, { size: [2, 2], entrance: [1, 1], lot: [0, -1, 2, 2] });
  const SEED = 0x5eed1e55;
  const home = (over: Partial<DressingSubject> = {}): DressingSubject => ({
    id: 41,
    def: 'cottage',
    kind: 'home',
    level: 1,
    tier: 'settler',
    season: 'summer',
    stats: { members: 3, firewood: 3 },
    ...over,
  });
  /** How many homes of 120 get a rule's piece. */
  const share = (rule: string, over: Partial<DressingSubject> = {}): number => {
    let n = 0;
    for (let id = 1; id <= 120; id++)
      if (
        resolveDressing(home({ ...over, id }), content.dressingRules, COTTAGE, SEED).some(
          (p) => p.rule === rule,
        )
      )
        n++;
    return n;
  };

  it('dresses the doorstep by season', () => {
    expect(share('home-pots', { season: 'summer' })).toBeGreaterThan(30);
    expect(share('home-pots', { season: 'winter' })).toBe(0);
    expect(share('home-pumpkins', { season: 'autumn' })).toBeGreaterThan(30);
    expect(share('home-pumpkins', { season: 'spring' })).toBe(0);
    expect(share('home-wreath', { season: 'winter' })).toBeGreaterThan(40);
    expect(share('home-wreath', { season: 'summer' })).toBe(0);
    expect(share('home-lantern', { season: 'winter' })).toBeGreaterThan(20);
  });

  it('puts boots by the door in the wet only', () => {
    expect(share('home-boots-wet', { weather: 'wet' })).toBeGreaterThan(40);
    expect(share('home-boots-wet', { weather: 'dry' })).toBe(0);
    expect(share('home-boots-wet')).toBe(0);
  });

  it('shows who lives here: toys and a swing for children, a bench for elders, a handcart for a busy family', () => {
    const kids = { stats: { members: 4, firewood: 4, children: 2 } };
    expect(share('home-toys', kids)).toBeGreaterThan(70);
    expect(share('home-swing', kids)).toBeGreaterThan(20);
    expect(share('home-toys')).toBe(0);
    expect(share('home-swing')).toBe(0);
    expect(share('home-elder-bench', { stats: { members: 2, firewood: 2, elders: 1 } })).toBeGreaterThan(70);
    expect(share('home-elder-bench')).toBe(0);
    expect(share('home-handcart', { stats: { members: 5, firewood: 5 } })).toBeGreaterThan(40);
    expect(share('home-handcart', { stats: { members: 2, firewood: 2 } })).toBe(0);
  });

  it('is seeded: the same subject gives the same plot, and the weather is in the cache key', () => {
    const s = home({
      id: 7,
      season: 'autumn',
      weather: 'wet',
      stats: { members: 4, children: 1, elders: 1 },
    });
    const a = resolveDressing(s, content.dressingRules, COTTAGE, SEED);
    const b = resolveDressing({ ...s, stats: { ...s.stats } }, content.dressingRules, COTTAGE, SEED);
    expect(a).toEqual(b);
    expect(subjectKey(s)).not.toBe(subjectKey({ ...s, weather: 'dry' }));
  });
});
