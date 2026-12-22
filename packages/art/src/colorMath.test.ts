import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { fromHsl, mix, toHex, toHsl, toLinear } from './colorMath';
import { seeded } from './geometry';

describe('the kits color sums', () => {
  it("are three's own, to the bit", () => {
    const rnd = seeded(5);
    const hex = (): number => Math.floor(rnd() * 0x1000000);
    const a = new Color();
    const b = new Color();
    const hsl = { h: 0, s: 0, l: 0 };
    const mine = { h: 0, s: 0, l: 0 };
    for (let i = 0; i < 20000; i++) {
      const [x, y] = [hex(), hex()];
      a.setHex(x);
      b.setHex(y);
      expect(toLinear(x, [0, 0, 0])).toEqual([a.r, a.g, a.b]);
      expect(toHex(a.r, a.g, a.b)).toBe(x);
      a.getHSL(hsl);
      toHsl(x, mine);
      expect(mine).toEqual(hsl);
      const [h, s, l] = [rnd() * 3 - 1, rnd() * 1.2 - 0.1, rnd() * 1.2 - 0.1];
      expect(fromHsl(h, s, l)).toBe(new Color().setHSL(h, s, l).getHex());
      const t = rnd();
      expect(mix(x, y, t)).toBe(a.lerp(b, t).getHex());
    }
  });
});
