// The garden's year: a cherry flowers on bare wood, an apple among its leaves; fruit sets green, colors, hangs
// and comes down; every tree has its own hour in it; and the shader is told the same days.
import { describe, expect, it } from 'vitest';
import {
  cardSize,
  GARDEN,
  GARDEN_FIRST,
  GARDEN_GROWTH_GLSL,
  GARDEN_KIND_GLSL,
  GARDEN_YEAR,
  leafOn,
  ripeness,
} from './gardenYear';

const LEAF = 0;
const PETAL = 1;
const FRUIT = 2;
const TWIG = 3;
const WINDFALL = 10;
/** The mean size of a kind's cards of one thing on a day, over many trees and many cards. */
function mean(k: number, what: number, day: number): number {
  let sum = 0;
  let n = 0;
  for (let s = 0.05; s < 1; s += 0.1)
    for (let rank = 0.03; rank < 1; rank += 0.05) {
      sum += cardSize(k, s, what, rank, leafOn(k, s, day), day, 1);
      n++;
    }
  return sum / n;
}

describe('the garden year', () => {
  it('has a row for each kind, in the order of its number', () => {
    GARDEN_YEAR.forEach((g, i) => expect(GARDEN[g.name]).toBe(GARDEN_FIRST + i));
    expect(GARDEN_YEAR.length).toBe(Object.keys(GARDEN).length);
  });

  it('opens a cherry, a pear and a plum on bare wood, and an apple among its first leaves', () => {
    for (const k of [GARDEN.cherry, GARDEN.pear, GARDEN.plum]) {
      const day = k === GARDEN.plum ? 1.25 : 1.75;
      expect(mean(k, PETAL, day), `flower ${k}`).toBeGreaterThan(0.7);
      expect(mean(k, LEAF, day), `leaf ${k}`).toBeLessThan(0.15);
    }
    expect(mean(GARDEN.apple, PETAL, 3)).toBeGreaterThan(0.7);
    expect(mean(GARDEN.apple, LEAF, 3)).toBeGreaterThan(0.6);
    // And it is over before summer.
    for (const k of [GARDEN.apple, GARDEN.cherry, GARDEN.pear, GARDEN.plum])
      expect(mean(k, PETAL, 6.25)).toBe(0);
  });

  it('is in leaf all summer and bare all winter, but for box', () => {
    for (const { name, leaf } of GARDEN_YEAR) {
      const k = GARDEN[name];
      expect(mean(k, LEAF, 9), name).toBeGreaterThan(0.95);
      expect(mean(k, LEAF, 20), name).toBeCloseTo(leaf ? 0 : 1, 5);
      expect(mean(k, TWIG, 20), name).toBeCloseTo(leaf ? 1 : 0, 5);
    }
  });

  it('sets fruit green, colors it, hangs it and drops it, and what drops is gone in days', () => {
    expect(mean(GARDEN.apple, FRUIT, 6)).toBe(0);
    expect(mean(GARDEN.apple, FRUIT, 13)).toBeGreaterThan(0.9);
    expect(ripeness(GARDEN.apple, 8, 0.5)).toBeLessThan(0.1);
    expect(ripeness(GARDEN.apple, 13.25, 0.5)).toBeGreaterThan(0.95);
    expect(mean(GARDEN.apple, WINDFALL, 13)).toBe(0);
    expect(mean(GARDEN.apple, WINDFALL, 16)).toBeGreaterThan(0.4);
    expect(mean(GARDEN.apple, FRUIT, 17.5)).toBe(0);
    expect(mean(GARDEN.apple, WINDFALL, 21)).toBe(0);
    // Cherries are summer's, apples autumn's.
    expect(mean(GARDEN.cherry, FRUIT, 8)).toBeGreaterThan(0.8);
    expect(mean(GARDEN.cherry, FRUIT, 11)).toBe(0);
  });

  it('gives every tree its own hour', () => {
    const day = 2;
    const on = [0.1, 0.3, 0.55, 0.8].map((s) => leafOn(GARDEN.apple, s, day).toFixed(3));
    expect(new Set(on).size).toBeGreaterThan(2);
  });

  it('tells the shader the same days', () => {
    for (const { bloom, fruit, leaf } of GARDEN_YEAR) {
      const vec = (d: readonly number[]): string =>
        `vec4(${d.map((x) => (Number.isInteger(x) ? `${x}.0` : String(x))).join(', ')})`;
      expect(GARDEN_KIND_GLSL).toContain(vec(fruit));
      expect(GARDEN_GROWTH_GLSL).toContain(vec(bloom));
      if (leaf) expect(GARDEN_GROWTH_GLSL).toContain(vec(leaf));
    }
  });
});
