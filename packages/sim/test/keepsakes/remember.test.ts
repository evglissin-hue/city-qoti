// Writing a memory down: which place it belongs to, what it says, and what a place has room for.
import { KEEPSAKES, memoryKinds } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { placeById, placeDraw } from '../../src/systems/places/api';
import { remember } from '../../src/systems/keepsakes/api';
import { createTickCtx } from '../../src/turn';
import { residentName } from '../../src/view/hamlet';
import { placeView } from '../../src/view/places';
import { at, bench, benchPlace, DAY, happened, hourPass, kinds, rememberingVillage, rowOf } from './kit';

const tileAt = (x: number, z: number) => z * MAP_SIZE + x;

function adults(state: WorldState) {
  return state.residents.filter((r) => r.stage === 'adult');
}

describe('a memory', () => {
  it('names who was in it, the season and the year, and stays as it was written', () => {
    const s = rememberingVillage();
    const id = benchPlace(bench(s, 50, 58));
    const [a, b] = adults(s);
    happened(s, id, 'first-evening', [a!.id, b!.id], {});
    const [m] = rowOf(s, id).memories!;
    expect(m!.text).toContain(residentName(a!));
    expect(m!.text).toContain(residentName(b!));
    expect(m!.text).toContain('the autumn of the second year');
    expect(m!.text).not.toMatch(/[{}]/);
    expect(m!.day).toBe(DAY);
    expect(m!.tile).toBe(tileAt(50, 58));
    const written = m!.text;
    a!.given = 'Somebody';
    hourPass(s);
    expect(rowOf(s, id).memories![0]!.text).toBe(written);
  });

  it('says a name in full once and by its first part after that', () => {
    const s = rememberingVillage();
    const [a] = adults(s);
    for (let day = 0; day < 60; day += 12) {
      s.tick = at(DAY + day, 12);
      const id = benchPlace(bench(s, 46 + day / 3, 58));
      happened(s, id, 'wish', [a!.id], { thing: 'somewhere to sit' });
      const text = rowOf(s, id).memories![0]!.text;
      expect(text.split(residentName(a!)).length).toBe(2);
    }
  });

  it('uses every wording of a kind before it says one again', () => {
    const s = rememberingVillage();
    const seen = new Set<string>();
    const says = memoryKinds.find((m) => m.kind === 'picnic')!.says;
    for (let i = 0; i < says.length; i++) {
      s.tick = at(DAY + 12 * i, 12);
      const id = benchPlace(bench(s, 46 + 4 * i, 58));
      happened(s, id);
      seen.add(rowOf(s, id).memories![0]!.text.replace(/the \w+ of the \w+ year/g, ''));
    }
    expect(seen.size).toBe(says.length);
  });

  it('belongs to the nearest place within reach of a tile, and to none beyond it', () => {
    const s = rememberingVillage();
    const near = benchPlace(bench(s, 50, 58));
    bench(s, 50, 63);
    happened(s, tileAt(52, 58));
    expect(kinds(s, near)).toEqual(['picnic']);
    const ctx = createTickCtx(s);
    expect(remember(s, ctx, tileAt(50, 58 - KEEPSAKES.reach - 20), 'tea', [], { n: 5 })).toBe(false);
    expect(s.keepsakes.written).toBe(1);
  });

  it('is one of a kind a season at a place, and a kind that rests is kept once in a while anywhere', () => {
    const s = rememberingVillage();
    const a = benchPlace(bench(s, 50, 58));
    const b = benchPlace(bench(s, 56, 58));
    const ctx = createTickCtx(s);
    expect(remember(s, ctx, a, 'raid-turned', [], { who: 'Ada', other: 'Bo', n: 6 })).toBe(true);
    expect(remember(s, ctx, a, 'raid-turned', [], { who: 'Ada', other: 'Bo', n: 6 })).toBe(false);
    expect(remember(s, ctx, b, 'raid-turned', [], { who: 'Ada', other: 'Bo', n: 6 })).toBe(true);
    // A picnic is anybody's: one town-wide in its nine days.
    expect(remember(s, ctx, a, 'picnic', [], { n: 6 })).toBe(true);
    expect(remember(s, ctx, b, 'picnic', [], { n: 6 })).toBe(false);
    s.tick = at(DAY + 9, 12);
    expect(remember(s, ctx, b, 'picnic', [], { n: 6 })).toBe(true);
    // A kind nobody has written is nobody's memory.
    expect(remember(s, ctx, a, 'nothing-much', [])).toBe(false);
  });

  it('is one of five: a sixth sends out the lightest, the oldest of equals, and gives way itself if it is lighter', () => {
    const s = rememberingVillage();
    const id = benchPlace(bench(s, 50, 58));
    const words = { who: 'Ada', other: 'Bo', thing: 'Blossom Fair', n: 6 };
    for (const kind of ['picnic', 'tea', 'festival', 'high-water', 'raid-turned'])
      happened(s, id, kind, [], words);
    const ctx = createTickCtx(s);
    expect(remember(s, ctx, id, 'newcomers', [], words)).toBe(false);
    expect(kinds(s, id)).toEqual(['picnic', 'tea', 'festival', 'high-water', 'raid-turned']);
    happened(s, id, 'proposal', [], words);
    expect(kinds(s, id)).toEqual(['tea', 'festival', 'high-water', 'raid-turned', 'proposal']);
    expect(KEEPSAKES.most).toBe(5);
  });

  it('draws people: three points each, at once, on the card and in the draw folk go by', () => {
    const s = rememberingVillage();
    const id = benchPlace(bench(s, 50, 58));
    const before = placeDraw(s, placeById(s, id)!);
    expect(placeById(s, id)!.parts.memories).toBeUndefined();
    happened(s, id);
    happened(s, id, 'tea');
    expect(placeDraw(s, placeById(s, id)!)).toBe(before + 2 * KEEPSAKES.draw);
    const v = placeView(s, placeById(s, id)!);
    expect(v.parts.memories).toBe(2 * KEEPSAKES.draw);
    expect(v.memories!.map((m) => m.kind)).toEqual(['picnic', 'tea']);
    // A valley just loaded reads the same.
    const copy = deserialize(serialize(s));
    expect(hashState(copy)).toBe(hashState(s));
    expect(placeDraw(copy, placeById(copy, id)!)).toBe(before + 2 * KEEPSAKES.draw);
  });

  it('is told to the town as it is written, with the spot to look at', () => {
    const s = rememberingVillage();
    const id = benchPlace(bench(s, 50, 58));
    const ctx = createTickCtx(s);
    remember(s, ctx, id, 'picnic', [], { n: 12 });
    const said = ctx.events.find((e) => e.e === 'notify' && e.kind === 'memory');
    expect(said).toMatchObject({ kind: 'memory', at: [50, 58] });
    expect(ctx.events.some((e) => e.e === 'places.updated')).toBe(true);
  });

  it('comes with a letter the first time in a valley’s life, signed by somebody, and never again', () => {
    const s = rememberingVillage(['Ada']);
    const id = benchPlace(bench(s, 50, 58));
    const letters = (kind: string) => {
      const ctx = createTickCtx(s);
      remember(s, ctx, id, kind, [], { n: 12 });
      return ctx.events.flatMap((e) => (e.e === 'notify' && e.kind === 'letter' ? [e.text] : []));
    };
    const [letter] = letters('picnic');
    expect(letter).toContain('the bench at the edge of town');
    expect(letter).not.toMatch(/[{}\u2014!]/);
    const from = letter!.split('\n').at(-1)!;
    expect(s.residents.some((r) => residentName(r) === from)).toBe(true);
    expect(letters('tea')).toEqual([]);
  });
});
