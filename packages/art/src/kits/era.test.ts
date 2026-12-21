// The era as a parameter set on the shared parts: what a kit reads from `params.era` and its
// style, what the Age of Steam turns a wall, a roof and a window into, and the row contract in
// both eras (a home's walls stand at `rowEaves(kit, storeys, era)`, which is what its neighbors
// are told).
import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { palette } from '../palette';
import { ShapeBuilder } from '../geometry';
import { kitById } from './index';
import { bindEra, eraOf, eraRoof, eraSet, eraSetOf, eraWall, eraWindow, steamFlavor } from './era';
import { kitBuilder, type WindowStyle } from './parts';
import { eraRise, ROW_NATIVE_STOREYS, rowEaves, rowEra } from './rows';
import type { KitBuildOptions } from './types';

const ROW_HOMES = ['cottage', 'house', 'townhouse', 'shop', 'merchant-house'] as const;
const OLD_STYLES = ['timber', 'brick', 'stone', 'plaster'];
const STEAM_STYLES = ['terrace', 'crescent'];

const steam = (style?: string, seed = 1): KitBuildOptions => ({
  seed,
  params: { era: 'steam', ...(style ? { style } : {}) },
});

function optsOf(
  id: string,
  params: Record<string, string | number | boolean>,
  seed = 3,
  lod: 'high' | 'low' = 'high',
): KitBuildOptions {
  const deep = id === 'house' || id === 'shop';
  return { size: [2, deep ? 3 : 2], entrance: [1, deep ? 2 : 1], seed, lod, params };
}

const build = (id: string, o: KitBuildOptions): BufferGeometry => kitById.get(id)!.build(o);
const positions = (g: BufferGeometry): number[] => Array.from(g.getAttribute('position').array);

function maxY(g: BufferGeometry): number {
  g.computeBoundingBox();
  return g.boundingBox!.max.y;
}

describe('the era a kit draws in', () => {
  it('is the Old Age unless the renderer or a Steam style says otherwise', () => {
    expect(eraOf(undefined)).toBe('old');
    expect(eraOf({})).toBe('old');
    expect(eraOf({ params: { style: 'brick' } })).toBe('old');
    expect(eraOf({ params: { era: 'old', style: 'terrace' } })).toBe('old');
    expect(eraOf({ params: { era: 'steam' } })).toBe('steam');
    // The Bright Age has no set of its own yet: it draws as Steam, never as the Old Age.
    expect(eraOf({ params: { era: 'bright' } })).toBe('steam');
    // A Steam style drawn alone (the gallery, a portrait) is its own era.
    expect(eraOf({ params: { style: 'terrace' } })).toBe('steam');
    expect(eraOf({ params: { style: 'Crescent' } })).toBe('steam');
    expect(rowEra({ params: { era: 'steam' } })).toBe('steam');
    expect(rowEra({ params: { style: 'brick' } })).toBe('old');
  });

  it('has no parameter set in the Old Age, so the shared parts draw as they always did', () => {
    expect(eraSetOf(undefined)).toBeNull();
    expect(eraSetOf({ params: { style: 'brick' } })).toBeNull();
    expect(eraSet(bindEra(new ShapeBuilder(), { params: { style: 'stone' } }))).toBeUndefined();
    expect(eraSet(kitBuilder({ seed: 2 }))).toBeUndefined();
    expect(eraSet(kitBuilder(steam('terrace')))?.era).toBe('steam');
  });

  it('reads the Old Age district styles by their matcher names, and the Steam ones as themselves', () => {
    expect(steamFlavor('terrace')).toBe('terrace');
    expect(steamFlavor('crescent')).toBe('crescent');
    expect(steamFlavor('brick')).toBe('brick');
    expect(steamFlavor('market-brick')).toBe('brick');
    expect(steamFlavor('garden')).toBe('plaster');
    expect(steamFlavor('hill')).toBe('stone');
    expect(steamFlavor('riverside')).toBe('timber');
    expect(steamFlavor(undefined)).toBe('mix');
    expect(steamFlavor(7)).toBe('mix');
  });
});

describe("the Age of Steam's parameter set", () => {
  it('is fixed by the style and the seed', () => {
    for (const style of [...STEAM_STYLES, ...OLD_STYLES, undefined])
      for (const seed of [1, 2, 3])
        expect(eraSetOf(steam(style, seed))).toEqual(eraSetOf(steam(style, seed)));
  });

  it('builds a Brick Terrace of brick and a Stucco Crescent of stucco, both under slate', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const terrace = eraSetOf(steam('terrace', seed))!;
      const crescent = eraSetOf(steam('crescent', seed))!;
      expect(terrace.masonry).toBe('brick');
      expect(terrace.roofMaterial).toBe('slate');
      expect(terrace.shutters).toBe(false);
      expect(crescent.masonry).toBe('stucco');
      expect(crescent.roofMaterial).toBe('slate');
      expect(crescent.shutters).toBe(false);
    }
  });

  it('varies a street: more than one wall color and door color over a run of seeds', () => {
    for (const style of STEAM_STYLES) {
      const sets = Array.from({ length: 24 }, (_, i) => eraSetOf(steam(style, i + 1))!);
      expect(new Set(sets.map((s) => s.wallColor)).size, style).toBeGreaterThan(3);
      expect(new Set(sets.map((s) => s.door)).size, style).toBeGreaterThan(2);
    }
  });

  it("keeps the player's own swatches", () => {
    const own = { era: 'steam', style: 'terrace', wall: 'sage', roof: 'slate', accent: 'red' };
    const set = eraSetOf({ seed: 4, params: own })!;
    expect(set.ownWall).toBe(true);
    expect(set.wallColor).toBe(palette.plasterSage);
    // A chosen paint is stucco, a chosen brick is brick, in any style.
    expect(set.masonry).toBe('stucco');
    expect(eraSetOf(steam('terrace', 4))!.ownWall).toBe(false);
    const brick = eraSetOf({ seed: 4, params: { era: 'steam', style: 'crescent', wall: 'brick' } })!;
    expect(brick.masonry).toBe('brick');
    expect(brick.wallColor).toBe(palette.brick);
    const thatch = eraSetOf({ seed: 4, params: { era: 'steam', style: 'terrace', roofMaterial: 'thatch' } })!;
    expect(thatch.roofMaterial).toBe('thatch');
    expect(thatch.ownRoofMaterial).toBe(true);
    expect(eraRoof(thatch, 'thatch', 0xc0a060)).toEqual({ material: 'thatch', color: 0xc0a060 });
  });
});

describe('what the era turns the shared parts into', () => {
  const terrace = eraSetOf(steam('terrace', 5))!;
  const mixed = eraSetOf(steam('brick', 5))!;

  it('leaves everything alone in the Old Age', () => {
    expect(eraWall(undefined, 'timber', 0x123456)).toEqual({ material: 'timber', color: 0x123456 });
    expect(eraRoof(undefined, 'thatch', 0x654321)).toEqual({ material: 'thatch', color: 0x654321 });
    const style: WindowStyle = { frame: 0xffffff, shutter: 0x335544, box: false, flowers: [] };
    expect(eraWindow(undefined, style, 0.2, 0.2)).toEqual({ style, w: 0.2, h: 0.2 });
  });

  it("turns timber frame, limewash, boards and logs into the building's masonry", () => {
    for (const m of ['timber', 'plaster', 'weatherboard', 'log'] as const) {
      const w = eraWall(terrace, m, 0xeeeeee);
      expect(w.material, m).toBe('brick');
      expect(w.color, m).toBe(terrace.wallColor);
    }
  });

  it('lays slate where thatch and shingle were, and all of a terrace under one roof', () => {
    expect(eraRoof(terrace, 'thatch', 0xc0a060)).toEqual({ material: 'slate', color: terrace.roofColor });
    expect(eraRoof(terrace, 'tile', 0xb5532f)).toEqual({ material: 'slate', color: terrace.roofColor });
    expect(eraRoof(mixed, 'thatch', 0xc0a060).material).toBe(mixed.roofMaterial);
    // Outside the two Steam styles a roof already of tile or slate keeps its own.
    expect(eraRoof(mixed, 'tile', 0xb5532f)).toEqual({ material: 'tile', color: 0xb5532f });
    expect(eraRoof(mixed, 'slate', 0x556070)).toEqual({ material: 'slate', color: 0x556070 });
  });

  it('glazes a sash: taller than wide, painted frames, no shutters on brick', () => {
    const w = eraWindow(terrace, { frame: 0x334455, shutter: 0x225533, box: false, flowers: [] }, 0.2, 0.2);
    expect(w.style.sash).toBeDefined();
    expect(w.style.frame).toBe(terrace.paint);
    expect(w.style.shutter).toBeNull();
    expect(w.h).toBeGreaterThan(w.w);
    // A window a kit already drew for the era, and an arched one, are left alone.
    const own: WindowStyle = { frame: 0x112233, shutter: null, box: false, flowers: [], sash: true };
    expect(eraWindow(terrace, own, 0.2, 0.3).style).toBe(own);
    const arched: WindowStyle = { frame: 0x112233, shutter: null, box: false, flowers: [], arch: true };
    expect(eraWindow(terrace, arched, 0.2, 0.3)).toEqual({ style: arched, w: 0.2, h: 0.3 });
  });
});

describe('the row homes in both eras', () => {
  it('draw the Old Age exactly as before when told the era outright', () => {
    for (const id of ROW_HOMES)
      for (const style of OLD_STYLES)
        for (const lod of ['high', 'low'] as const) {
          const plain = positions(build(id, optsOf(id, { style }, 3, lod)));
          const told = positions(build(id, optsOf(id, { style, era: 'old' }, 3, lod)));
          expect(told, `${id} ${style} ${lod}`).toEqual(plain);
        }
  });

  it('draw a different home in the Age of Steam, in an Old Age style too', () => {
    for (const id of ROW_HOMES)
      for (const style of OLD_STYLES) {
        const old = positions(build(id, optsOf(id, { style })));
        const later = positions(build(id, optsOf(id, { style, era: 'steam' })));
        expect(later, `${id} ${style}`).not.toEqual(old);
      }
  });

  it('build taller floors in the Age of Steam, by the same rise a whole floor on every kit', () => {
    expect(eraRise('old')).toBe(0);
    expect(eraRise(undefined)).toBe(0);
    expect(eraRise('steam')).toBeGreaterThan(0);
    for (const id of ROW_HOMES) {
      expect(rowEaves(id, undefined, 'old'), id).toBe(rowEaves(id));
      // A half storey is a knee wall under the roof, the same in any age.
      for (const storeys of [1, 1.5, 2, 2.5, 3, 3.5, 4])
        expect(rowEaves(id, storeys, 'steam')!, `${id} ${storeys}`).toBeCloseTo(
          rowEaves(id, storeys)! + Math.floor(storeys) * eraRise('steam'),
          6,
        );
    }
  });

  it('stand as tall as rowEaves says in the Age of Steam, at every storeys value and style', () => {
    for (const id of ROW_HOMES)
      for (const style of [...STEAM_STYLES, ...OLD_STYLES]) {
        const params = { style, era: 'steam' };
        const native = maxY(build(id, optsOf(id, params)));
        for (const storeys of [1, 2, 3, 4]) {
          const rise = maxY(build(id, optsOf(id, { ...params, storeys }))) - native;
          const want = rowEaves(id, storeys, 'steam')! - rowEaves(id, undefined, 'steam')!;
          expect(rise, `${id} ${style} ${storeys}`).toBeCloseTo(want, 2);
        }
      }
  });

  it('draw the native storeys exactly as an absent value, in the Age of Steam too', () => {
    for (const id of ROW_HOMES)
      for (const style of STEAM_STYLES)
        for (const lod of ['high', 'low'] as const) {
          const params = { style, era: 'steam' };
          const absent = positions(build(id, optsOf(id, params, 3, lod)));
          const native = positions(
            build(id, optsOf(id, { ...params, storeys: ROW_NATIVE_STOREYS[id]! }, 3, lod)),
          );
          expect(native, `${id} ${style} ${lod}`).toEqual(absent);
        }
  });

  it('keep a Steam home between its party walls, whatever it stood as before', () => {
    for (const id of ROW_HOMES)
      for (const style of [...STEAM_STYLES, ...OLD_STYLES])
        for (const seed of [1, 2, 3, 4]) {
          // Neighbors of its own kind and height on both sides: one roofline, nothing to step.
          const party = rowEaves(id, undefined, 'steam')!;
          const join = { joinL: id, joinR: id, partyL: party, partyR: party };
          const o = optsOf(id, { style, era: 'steam', ...join }, seed);
          const pos = build(id, o).getAttribute('position');
          const label = `${id} ${style} seed ${seed}`;
          let lo = Infinity;
          let hi = -Infinity;
          for (let i = 0; i < pos.count; i++) {
            // The stack shared on a party wall starts 0.1 under the eaves and straddles the wall.
            // Doorstep things stand at the foot and may lean on a neighbor's wall.
            if (pos.getY(i) > party - 0.11 || pos.getY(i) < 0.7) continue;
            lo = Math.min(lo, pos.getX(i));
            hi = Math.max(hi, pos.getX(i));
          }
          // A downpipe on the front corner aside, as in the Old Age.
          expect(lo, label).toBeGreaterThanOrEqual(-0.1);
          expect(hi, label).toBeLessThanOrEqual(o.size![0] + 0.1);
        }
  });

  it('keep every home at four floors or fewer in height', () => {
    for (const id of ROW_HOMES)
      for (const style of STEAM_STYLES) {
        const four = rowEaves(id, 4, 'steam')!;
        expect(rowEaves(id, 6, 'steam'), `${id} ${style}`).toBe(four);
      }
  });
});
