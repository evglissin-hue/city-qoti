// Words read on what they are painted on, by day and by lamplight, in every season: each pair of
// tokens the interface letters with keeps at least 4.5 to 1 (WCAG AA for ordinary text). The tokens
// are read from the theme itself, so a new shade is checked before anybody has to squint at it.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const theme = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
const tokens = new Map([...theme.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]));

function luminance(token: string): number {
  const hex = tokens.get(token);
  if (!hex) throw new Error(`No color --${token} in theme.css`);
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/** The pairs that fall short, with how far. */
const short = (pairs: [ink: string, ground: string][]) =>
  pairs
    .filter(([a, b]) => contrast(a, b) < 4.5)
    .map(([a, b]) => `${a} on ${b}: ${contrast(a, b).toFixed(2)}`);

const COLORED = ['hearth', 'ledger', 'sage-deep', 'ochre-deep', 'danger'];
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

describe('the contrast of the interface', () => {
  it('holds on the paper of every season', () => {
    for (const s of SEASONS) {
      const papers = [`${s}-paper`, `${s}-paper-light`, `${s}-paper-deep`];
      expect(short(papers.flatMap((p) => [['ink', p] as [string, string], ['ink-soft', p]]))).toEqual([]);
      expect(short(COLORED.map((c) => [c, `${s}-paper`]))).toEqual([]);
    }
  });

  it('holds on the same paper by lamplight, with the inks a shade deeper', () => {
    for (const s of SEASONS) {
      const papers = [`${s}-lamp-paper`, `${s}-lamp-paper-light`, `${s}-lamp-paper-deep`];
      expect(short(papers.flatMap((p) => [['ink', p] as [string, string], ['ink-soft', p]]))).toEqual([]);
      expect(short(COLORED.map((c) => [`${c}-lamp`, `${s}-lamp-paper`]))).toEqual([]);
    }
  });

  it('holds on the enamel signs, by day and by lamplight', () => {
    for (const lamp of ['', '-lamp']) {
      const plates = [`enamel${lamp}`, `enamel${lamp}-light`, `enamel${lamp}-deep`];
      expect(short(plates.map((p) => [`lettering${lamp}`, p]))).toEqual([]);
      expect(short([`enamel${lamp}`, `enamel${lamp}-deep`].map((p) => [`lettering${lamp}-soft`, p]))).toEqual(
        [],
      );
      expect(short([['ink', `roundel${lamp}`]])).toEqual([]);
    }
  });

  it('holds on every cover, and on the paints that carry words', () => {
    const cloths = [...tokens.keys()].filter((t) => /^cloth-(?!letter|tooling)/.test(t));
    expect(cloths.length).toBeGreaterThan(15);
    const pale = new Set(['cloth-marigold', 'cloth-gilt']);
    expect(short(cloths.map((c) => [pale.has(c) ? 'ink' : 'cloth-letter', c]))).toEqual([]);
    const lanes = ['hearth', 'ledger', 'danger'].flatMap((c) => [c, `${c}-lamp`]);
    expect(short(lanes.map((c) => ['paint-white', c]))).toEqual([]);
    expect(
      short([
        ['ink', 'paint-gold'],
        ['ink', 'paint-straw'],
        ['ink', 'paint-leaf'],
        ['ink', 'paint-sky'],
      ]),
    ).toEqual([]);
  });
});
