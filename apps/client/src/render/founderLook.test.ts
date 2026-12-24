import { describe, expect, it } from 'vitest';
import { founderLook, isWarm } from './founderLook';

const hexOf = (l: ReturnType<typeof founderLook>, kind: string): number | undefined =>
  l.extras.find((x) => x.kind === kind)?.color.getHex();

describe('the two of you', () => {
  it('look the same every evening, and are told apart by the scarf', () => {
    const a = founderLook(0, 'Ada', 0xd9822b, false);
    expect(founderLook(0, 'Ada', 0xd9822b, false)).toEqual(a);
    expect(hexOf(a, 'longscarf')).toBe(0xd9822b);
    expect(a.extras.map((x) => x.kind)).toEqual(['coat', 'longscarf', 'hat:felt', 'lantern']);
  });

  it('wear a coat the scarf shows on, and never the same one', () => {
    for (const one of [0xd9822b, 0x3f7fbf, 0xc0504d, 0x4f8f5a])
      for (const two of [0xd9822b, 0x3f7fbf, 0xc0504d, 0x4f8f5a]) {
        const a = hexOf(founderLook(0, 'Ada', one, false), 'coat')!;
        const b = hexOf(founderLook(1, 'Bo', two, false), 'coat')!;
        expect(a).not.toBe(b);
        expect(isWarm(a)).toBe(!isWarm(one));
        expect(isWarm(b)).toBe(!isWarm(two));
      }
  });

  it('put on wool for the snow, and one of them an oilskin hat for the rain', () => {
    expect(founderLook(0, 'Ada', 0xd9822b, true).extras.some((x) => x.kind === 'hat:knit')).toBe(true);
    expect(founderLook(1, 'Bo', 0x3f7fbf, false, true).extras.some((x) => x.kind === 'hat:souwester')).toBe(
      true,
    );
  });
});
