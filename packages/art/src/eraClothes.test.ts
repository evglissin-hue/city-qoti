// The Age of Steam's clothes: who wears a waistcoat, a bonnet or a boater, and that an Old Age look
// is what it always was.
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { extraGeometry, HAT_KINDS, residentLook, type ResidentLookInput } from './kits/residents';

const people = (over: Partial<ResidentLookInput> = {}): ResidentLookInput[] =>
  Array.from({ length: 400 }, (_, i) => ({
    species: 'rabbit',
    look: i * 13 + 5,
    id: i + 1,
    family: `Family ${i % 40}`,
    ...over,
  }));
const hatOf = (i: ResidentLookInput): string | undefined =>
  residentLook(i)
    .extras.find((e) => e.kind.startsWith('hat:'))
    ?.kind.slice(4);
const share = (list: ResidentLookInput[], test: (i: ResidentLookInput) => boolean): number =>
  list.filter(test).length / list.length;
const bounds = (g: BufferGeometry): { min: number[]; max: number[] } => {
  g.computeBoundingBox();
  return { min: g.boundingBox!.min.toArray(), max: g.boundingBox!.max.toArray() };
};

describe("the Age of Steam's clothes", () => {
  it('leaves an Old Age look exactly as it was', () => {
    for (const p of people().slice(0, 120)) {
      expect(residentLook({ ...p, era: 'old' })).toEqual(residentLook(p));
      expect(hatOf(p)).not.toBe('bonnet');
      expect(hatOf(p)).not.toBe('boater');
    }
  });

  it('puts most men in a waistcoat, and nearly all the better off', () => {
    const men = people().filter((p) => !residentLook(p).woman);
    const vested = (era?: string, tier?: string) =>
      share(men, (p) => residentLook({ ...p, ...(era && { era }), ...(tier && { tier }) }).vest);
    expect(vested('steam')).toBeGreaterThan(vested() + 0.2);
    expect(vested('steam')).toBeGreaterThan(0.55);
    // Merchants and patrons go about in a coat, which hides it: craftsfolk show it.
    expect(vested('steam', 'craftsfolk')).toBeGreaterThan(0.75);
    // Whoever wore one before still does.
    for (const p of men)
      if (residentLook(p).vest) expect(residentLook({ ...p, era: 'steam' }).vest).toBe(true);
  });

  it('gives many bare-headed women a bonnet and some men a boater, and leaves a working hat alone', () => {
    const all = people({ era: 'steam' });
    const women = all.filter((p) => residentLook(p).woman);
    const men = all.filter((p) => !residentLook(p).woman);
    const bonnets = share(women, (p) => hatOf(p) === 'bonnet');
    const boaters = share(men, (p) => hatOf(p) === 'boater');
    expect(bonnets).toBeGreaterThan(0.3);
    expect(bonnets).toBeLessThan(0.6);
    expect(boaters).toBeGreaterThan(0.12);
    expect(boaters).toBeLessThan(0.4);
    expect(men.some((p) => hatOf(p) === 'bonnet')).toBe(false);
    expect(women.some((p) => hatOf(p) === 'boater')).toBe(false);
    // A hat worn before is kept: the era's hats are for the bare-headed.
    for (const p of people()) {
      const before = hatOf(p);
      if (before) expect(hatOf({ ...p, era: 'steam' })).toBe(before);
    }
    for (const p of people({ era: 'steam', job: 'bakery' }).slice(0, 60)) expect(hatOf(p)).toBe('baker');
    for (const p of people({ era: 'steam', tier: 'patron' }).slice(0, 60)) expect(hatOf(p)).toBe('top');
    // Children dress as children do, and a story character as themselves.
    for (const p of people({ era: 'steam', stage: 'child' }).slice(0, 80)) {
      expect(hatOf(p)).not.toBe('bonnet');
      expect(hatOf(p)).not.toBe('boater');
    }
    for (const p of people({ story: true }).slice(0, 40))
      expect(residentLook({ ...p, era: 'steam' }).extras).toEqual(residentLook(p).extras);
    // The Bright Age keeps these clothes until it has its own.
    expect(residentLook({ ...all[3]!, era: 'bright' })).toEqual(residentLook(all[3]!));
  });

  it('draws the two hats at every level, each a hat on the head and unlike the rest', () => {
    expect(HAT_KINDS).toContain('bonnet');
    expect(HAT_KINDS).toContain('boater');
    expect([...HAT_KINDS]).toEqual([...HAT_KINDS].sort());
    const straw = bounds(extraGeometry('hat:straw'));
    for (const kind of ['hat:bonnet', 'hat:boater'] as const) {
      const full = extraGeometry(kind);
      const near = extraGeometry(kind, 'near');
      const simple = extraGeometry(kind, 'simple');
      const tris = (g: BufferGeometry): number =>
        (g.index ? g.index.count : g.getAttribute('position').count) / 3;
      expect(tris(full), kind).toBeGreaterThan(20);
      expect(tris(near), kind).toBeGreaterThanOrEqual(tris(full));
      expect(tris(simple), kind).toBeLessThanOrEqual(tris(full));
      const b = bounds(full);
      // On the head, like the straw hat, and no wider than it.
      expect(b.min[1]!, kind).toBeGreaterThan(straw.min[1]! - 0.01);
      expect(b.max[1]!, kind).toBeLessThan(straw.max[1]! + 0.012);
      expect(b.max[0]!, kind).toBeLessThanOrEqual(straw.max[0]! + 1e-6);
    }
    // A boater's crown is flat and low; a bonnet reaches further forward than back.
    const boater = bounds(extraGeometry('hat:boater'));
    const bonnet = bounds(extraGeometry('hat:bonnet'));
    expect(boater.max[1]!).toBeLessThan(bonnet.max[1]!);
    const mid = (straw.min[2]! + straw.max[2]!) / 2;
    expect(bonnet.max[2]! - mid).toBeGreaterThan(mid - bonnet.min[2]! + 0.002);
  });
});
