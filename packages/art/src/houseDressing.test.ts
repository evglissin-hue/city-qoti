// P9H: house dressing, the art side. A home's players' choice (`DressingSubject.dressing`) turns the
// seasonal sets on and off: absent is the household's whim exactly as before, plain wears nothing
// seasonal, door the doorstep set always, front the eaves and windows too. The new pieces stand on
// the ground in kit space, their flames stay small (P9A's class check, no exceptions), and the
// winter garland's lanterns are lights.
import { content, type DressingSeason } from '@qoti/content';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { anchorsFor } from './anchors';
import {
  eavesLineOf,
  resolveDressing,
  subjectKey,
  validateDressingRules,
  type DressingSubject,
} from './dressing';
import { kitById } from './kits';
import { EAVES_KINDS, eavesHooks } from './kits/homes';

const COTTAGE = anchorsFor(kitById.get('cottage')!, { size: [2, 2], entrance: [1, 1], lot: [0, -1, 2, 2] });
const SEED = 0x5eed1e55;
const SEASONS: readonly DressingSeason[] = ['spring', 'summer', 'autumn', 'winter'];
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
const rules = (s: DressingSubject): string[] =>
  resolveDressing(s, content.dressingRules, COTTAGE, SEED).map((p) => p.rule);
const SETS = new Map(content.dressingRules.filter((r) => r.set).map((r) => [r.id, r.set!]));

describe('house dressing (P9H)', () => {
  it('the shipped table is sound', () => {
    expect(validateDressingRules(content.dressingRules, (id) => kitById.has(id))).toEqual([]);
    // Every season has a front set and a doorstep set.
    for (const season of SEASONS) {
      const of = (set: string) =>
        content.dressingRules.filter(
          (r) => r.set === set && (!r.who.season || r.who.season.includes(season)),
        );
      expect(of('door').length, season).toBeGreaterThan(0);
      expect(of('front').length, season).toBeGreaterThan(0);
    }
  });

  it('absent is the household whim, unchanged: no front set, and every other piece where it was', () => {
    for (const season of SEASONS)
      for (let id = 1; id <= 60; id++) {
        const whim = resolveDressing(home({ id, season }), content.dressingRules, COTTAGE, SEED);
        expect(whim.some((p) => SETS.get(p.rule) === 'front')).toBe(false);
        // The rules outside the sets land exactly where they land under any choice.
        for (const dressing of ['plain', 'door', 'front'] as const) {
          const chosen = resolveDressing(
            home({ id, season, dressing }),
            content.dressingRules,
            COTTAGE,
            SEED,
          );
          const strip = (list: typeof whim) => list.filter((p) => !SETS.has(p.rule));
          expect(strip(chosen)).toEqual(strip(whim));
        }
      }
  });

  it('plain wears nothing seasonal; door the whole doorstep set; front the eaves and windows too', () => {
    for (const season of SEASONS)
      for (let id = 1; id <= 30; id++) {
        expect(rules(home({ id, season, dressing: 'plain' })).filter((r) => SETS.has(r))).toEqual([]);
        const door = new Set(rules(home({ id, season, dressing: 'door' })));
        const front = new Set(rules(home({ id, season, dressing: 'front' })));
        for (const r of content.dressingRules) {
          if (!r.set || (r.who.season && !r.who.season.includes(season))) continue;
          expect(door.has(r.id), `${r.id} door ${season}`).toBe(r.set === 'door');
          expect(front.has(r.id), `${r.id} front ${season}`).toBe(true);
        }
      }
  });

  it('a candle in each front window in winter, one per sill', () => {
    const sills = COTTAGE.sills?.length ?? 0;
    expect(sills).toBeGreaterThan(0);
    const got = rules(home({ season: 'winter', dressing: 'front' })).filter(
      (r) => r === 'home-window-candles',
    );
    expect(got.length).toBe(sills);
  });

  it('the choice is part of the cache key', () => {
    expect(subjectKey(home())).not.toBe(subjectKey(home({ dressing: 'front' })));
    expect(subjectKey(home({ dressing: 'door' }))).not.toBe(subjectKey(home({ dressing: 'front' })));
  });

  it('the new pieces stand on their ground, and every flame is a small one', () => {
    const builds: [string, BufferGeometry][] = [
      ['yard-corn', kitById.get('yard-corn')!.build({})],
      ['yard-window-candle', kitById.get('yard-window-candle')!.build({})],
    ];
    for (const kind of EAVES_KINDS)
      for (const width of [0.6, 1.6, 2.7])
        for (const lod of ['high', 'low'] as const)
          builds.push([
            `garland ${kind} ${width} ${lod}`,
            kitById.get('yard-eaves-garland')!.build({ lod, params: { kind, width } }),
          ]);
    for (const [id, g] of builds) {
      g.computeBoundingBox();
      expect(g.boundingBox!.min.y, id).toBeGreaterThanOrEqual(-0.001);
      const pos = g.getAttribute('position');
      const glow = g.getAttribute('glow');
      // Flames: every glow-2 triangle's box is a few hundredths of a tile at most.
      for (let t = 0; t < pos.count; t += 3) {
        if (Math.abs(glow.getX(t) - 2) > 0.01) continue;
        const xs = [0, 1, 2].map((k) => pos.getX(t + k));
        const ys = [0, 1, 2].map((k) => pos.getY(t + k));
        const zs = [0, 1, 2].map((k) => pos.getZ(t + k));
        const span = (a: number[]) => Math.max(...a) - Math.min(...a);
        const sides = [span(xs), span(ys), span(zs)].sort((a, b) => b - a);
        expect(sides[0]! * sides[1]!, id).toBeLessThan(0.002);
      }
    }
  });

  it('the winter garland lights its lanterns; the other kinds light nothing', () => {
    const kit = kitById.get('yard-eaves-garland')!;
    for (const kind of EAVES_KINDS) {
      const lights = kit.anchors?.({ params: { kind, width: 2.2 } }).lights ?? [];
      if (kind === 'evergreen') {
        expect(lights.length).toBeGreaterThan(1);
        expect(lights.length).toBeLessThanOrEqual(eavesHooks({ width: 2.2 }).length);
      } else expect(lights).toEqual([]);
    }
    expect(kitById.get('yard-window-candle')!.anchors?.({}).lights?.length).toBe(1);
  });
});

describe('the eaves line (P9H)', () => {
  it('finds the front eaves of every home kit, a storey or two up, across most of the front', () => {
    for (const [id, size, entrance] of [
      ['cottage', [2, 2], [1, 1]],
      ['house', [2, 3], [1, 2]],
      ['townhouse', [2, 2], [1, 1]],
      ['herbalists-cottage', [2, 2], [1, 1]],
    ] as const)
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const g = kitById
          .get(id)!
          .build({ size: [size[0], size[1]], entrance: [entrance[0], entrance[1]], seed });
        const line = eavesLineOf(g, size[0]);
        expect(line, `${id} ${seed}`).not.toBeNull();
        expect(line!.y, `${id} ${seed}`).toBeGreaterThan(0.5);
        expect(line!.y, `${id} ${seed}`).toBeLessThan(2.6);
        expect(line!.x1 - line!.x0, `${id} ${seed}`).toBeGreaterThan(1);
        // The wall is the front one, near the plot's street edge.
        expect(line!.z, `${id} ${seed}`).toBeGreaterThan(size[1] - 0.8);
      }
  });

  it('a bare plot has no eaves', () => {
    expect(eavesLineOf(kitById.get('yard-pots')!.build({}), 1)).toBeNull();
  });
});
