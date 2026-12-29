// The painted beasts, all of them: budgets by make, whole attributes, clean paint, the year's coats.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { catNear } from './kits/cats';
import { Hide } from './kits/coat';
import { animalArt } from './kits/animals';
import { dogArt, DOG_VARIANTS, WOLF_VARIANTS, wolfArt } from './kits/dogs';
import { fowlArt } from './kits/fowl';
import { sheepArt } from './kits/sheep';
import { finish } from './making';
import { badgerArt, hedgehogPiece, otterPiece, squirrelPiece } from './kits/smallWild';
import { WILD_KINDS, wildArt } from './kits/wildlife';
import { buckAntlers, deerCoat } from './kits/wildMotion';

const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;
/** Every geometry of a set of parts, however deep it lies. */
function pieces(a: unknown, out: BufferGeometry[] = [], seen = new Set<unknown>()): BufferGeometry[] {
  if (!a || typeof a !== 'object' || seen.has(a)) return out;
  seen.add(a);
  if ((a as BufferGeometry).isBufferGeometry) out.push(a as BufferGeometry);
  else for (const v of Object.values(a)) pieces(v, out, seen);
  return out;
}

/** What a part needs to go in the figures' batches: the kit's attributes, whole, with unit normals and paint that is paint. */
function sound(g: BufferGeometry, what: string): void {
  const [p, n, c] = ['position', 'normal', 'color'].map((k) => g.getAttribute(k));
  for (const k of ['position', 'normal', 'color', 'glow', 'surface'])
    expect(g.getAttribute(k)?.count, `${what} ${k}`).toBe(p!.count);
  let bad = 0;
  for (let i = 0; i < p!.count; i++) {
    const l = Math.hypot(n!.getX(i), n!.getY(i), n!.getZ(i));
    if (!(Math.abs(l - 1) < 0.02)) bad++;
    for (const v of [p!.getX(i), p!.getY(i), p!.getZ(i), c!.getX(i), c!.getY(i), c!.getZ(i)])
      if (!Number.isFinite(v)) bad++;
    if (Math.max(c!.getX(i), c!.getY(i), c!.getZ(i)) > 1.001) bad++;
  }
  expect(bad, what).toBe(0);
}

describe('the painted beasts', () => {
  it('are whole: every part of every one, at both makes', () => {
    for (const level of ['near', 'far'] as const) {
      for (const guise of ['fleece', 'shorn', 'ram', 'lamb'] as const)
        for (const g of pieces(finish(sheepArt(1, level, guise)))) sound(g, `sheep ${guise} ${level}`);
      for (const kind of ['cow', 'pony', 'pig', 'goat'] as const)
        for (const g of pieces(animalArt(kind, 0, level))) sound(g, `${kind} ${level}`);
      for (const kind of ['hen', 'cock', 'goose', 'chick', 'gosling'] as const)
        for (const g of pieces(fowlArt(kind, 0, level))) sound(g, `${kind} ${level}`);
      for (let v = 0; v < DOG_VARIANTS; v++)
        for (const g of pieces(dogArt(v, level))) sound(g, `dog ${v} ${level}`);
      for (let v = 0; v < WOLF_VARIANTS; v++)
        for (const g of pieces(wolfArt(v, level))) sound(g, `wolf ${v} ${level}`);
      for (const kind of WILD_KINDS)
        for (const g of pieces(wildArt(kind, level))) sound(g, `${kind} ${level}`);
    }
    for (let seed = 0; seed < 12; seed++) sound(catNear(seed), `cat ${seed}`);
  });

  it('the small wild ones and the cats stay small', () => {
    // Their caps are every wild one's (900 far, 5,000 near). A badger is drawn from two of its parts four times each:
    // 4,178 near and 762 far as it stands; the others are one piece.
    for (const [near, far, most] of [
      [finish(badgerArt('near')).parts, finish(badgerArt('far')).parts, [2850, 520]],
      [finish(hedgehogPiece('near', false)), finish(hedgehogPiece('far', false)), [3100, 480]],
      [finish(hedgehogPiece('near', true)), finish(hedgehogPiece('far', true)), [3000, 450]],
      [finish(squirrelPiece('near', false)), finish(squirrelPiece('far', false)), [2450, 560]],
      [finish(squirrelPiece('near', true)), finish(squirrelPiece('far', true)), [2300, 520]],
      [finish(otterPiece('near', false)), finish(otterPiece('far', false)), [1600, 260]],
      [finish(otterPiece('near', true)), finish(otterPiece('far', true)), [2050, 450]],
    ] as const) {
      const count = (a: unknown): number => pieces(a).reduce((n, g) => n + tris(g), 0);
      expect(count(near)).toBeLessThanOrEqual(most[0]);
      expect(count(far)).toBeLessThanOrEqual(most[1]);
      expect(count(far)).toBeLessThan(count(near));
    }
    // (A cat is a still piece or two, seen from as near as a sill: measured 763 curled up in cream to 1,709 sitting
    // up in a ginger tabby's stripes.)
    for (let seed = 0; seed < 12; seed++)
      expect(tris(catNear(seed)), `cat ${seed}`).toBeLessThanOrEqual(1720);
  });

  it('wear the year: a red deer in summer, a gray one in winter, antlers that come and go', () => {
    const color = (coat: ReturnType<typeof deerCoat>): string => {
      const c = wildArt('deer', 'far', coat).body.getAttribute('color');
      let [r, g, b] = [0, 0, 0];
      for (let i = 0; i < c.count; i++) [r, g, b] = [r + c.getX(i), g + c.getY(i), b + c.getZ(i)];
      return (r / (r + g + b)).toFixed(2);
    };
    expect(deerCoat(1, 3)).not.toBe(deerCoat(3, 3));
    expect(Number(color(deerCoat(1, 3)))).toBeGreaterThan(Number(color(deerCoat(3, 3))) + 0.03);
    // Every day of the year: bare for a while, in velvet as they grow, hard and whole for the rest.
    const year = Array.from({ length: 24 }, (_, d) => buckAntlers(Math.floor(d / 6), (d % 6) + 1));
    expect(Math.max(...year.map((a) => a.grown))).toBe(1);
    expect(Math.min(...year.map((a) => a.grown))).toBeLessThan(0.1);
    expect(year.some((a) => a.velvet && a.grown < 1)).toBe(true);
    expect(year.some((a) => !a.velvet && a.grown === 1)).toBe(true);
  });
});

describe('the brushes', () => {
  it('cut a marking along its edge: no paint between the two, and no hole where they meet', () => {
    const [ground, mark] = [0x336699, 0xeecc88];
    const build = (
      marks?: { at: (p: [number, number, number]) => number; paint: number }[],
    ): BufferGeometry => new Hide(1, 10).ball([0, 0, 0], [1, 1, 1], 9, 6, ground, { marks }).build();
    const plain = build();
    const cut = build([{ at: (p) => p[1] - 0.2 + 0.1 * p[0], paint: mark }]);
    expect(tris(cut)).toBeGreaterThan(tris(plain));
    // Two hues only, whatever the shade: the ratio of blue to red tells them apart.
    const c = cut.getAttribute('color');
    const hues = new Set<string>();
    for (let i = 0; i < c.count; i++) hues.add((c.getZ(i) / c.getX(i)).toFixed(1));
    expect(hues.size).toBe(2);
    // The area is the same: what was cut was not lost.
    const area = (g: BufferGeometry): number => {
      const p = g.getAttribute('position');
      let sum = 0;
      for (let i = 0; i < p.count; i += 3) {
        const [ax, ay, az] = [
          p.getX(i + 1) - p.getX(i),
          p.getY(i + 1) - p.getY(i),
          p.getZ(i + 1) - p.getZ(i),
        ];
        const [bx, by, bz] = [
          p.getX(i + 2) - p.getX(i),
          p.getY(i + 2) - p.getY(i),
          p.getZ(i + 2) - p.getZ(i),
        ];
        sum += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2;
      }
      return sum;
    };
    expect(area(cut)).toBeCloseTo(area(plain), 4);
  });
});
