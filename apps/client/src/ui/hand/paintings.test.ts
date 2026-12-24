// @vitest-environment happy-dom
// The paintings are written in the pictograms' small language (ui/icons.tsx). A slip in one draws nothing,
// or a line to nowhere, and no type catches it: this draws every one, and every suit and centerpiece.
import { readFileSync } from 'node:fs';
import { suits, undertakings } from '@qoti/content';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { mount, type Mounted } from '../test/dom';
import { CardBack, CardFront, fits } from './Card';
import { Centerpiece, centerpieces } from './centerpiece';
import { Painting } from './Painting';
import { PAINTINGS } from './paintings';
import { Pip } from './pips';
import { mockFace } from '../mocks/hand';

const css = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
const sheets = css('../styles/pictograms.css') + css('./hand.css');

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

/** Only path data in it: no unread shorthand, and nothing that is not a number or a letter of a path. */
const wellFormed = (d: string) =>
  /^M/.test(d) && !/NaN|undefined|[@#^|]/.test(d) && !/[^\d\s.,\-a-zA-Z]/.test(d);

function wrongIn(root: ParentNode, name: string): string[] {
  const paths = [...root.querySelectorAll('path')];
  if (paths.length === 0) return [`${name}: nothing drawn`];
  return paths.flatMap((p) => {
    const d = p.getAttribute('d') ?? '';
    const strange = [...p.classList].filter((cls) => !sheets.includes(`.${cls}`));
    return [
      ...(wellFormed(d) ? [] : [`${name}: ${d}`]),
      ...strange.map((cls) => `${name}: .${cls}`),
      ...(/^rotate\(-?[\d.]+ [\d.]+ [\d.]+\)$/.test(p.getAttribute('transform') ?? 'rotate(0 0 0)')
        ? []
        : [`${name}: ${p.getAttribute('transform')}`]),
    ];
  });
}

describe('the paintings', () => {
  it('has one for every card, and no two alike', () => {
    expect(Object.keys(PAINTINGS).sort()).toEqual(undertakings.map((u) => u.id).sort());
    expect(new Set(Object.values(PAINTINGS).map((layers) => layers.join('|'))).size).toBe(
      undertakings.length,
    );
  });

  it('all draw, every layer a whole path in paints and strokes the stylesheet knows', async () => {
    view = await mount(
      h(
        'div',
        null,
        ...undertakings.map((u) => h('p', { id: `of-${u.id}`, key: u.id }, h(Painting, { card: u.id }))),
        ...centerpieces.map((_, season) =>
          h('p', { id: `piece-${season}`, key: season }, h(Centerpiece, { season })),
        ),
        ...suits.map((s) => h('p', { id: `suit-${s.id}`, key: s.id }, h(Pip, { suit: s.id }))),
      ),
    );
    const wrong = [...document.querySelectorAll('p')].flatMap((p) => wrongIn(p, p.id));
    expect(wrong).toEqual([]);
  });
});

describe('a card, printed', () => {
  it('has its painting, its suits, its lane and every line of it', async () => {
    const face = mockFace('dry-summer');
    view = await mount(h('div', null, h(CardFront, { face }), h(CardBack, {})));
    const front = view.root.querySelector('.hand-front')!;
    expect(front.classList).toContain('lane-hearth');
    for (const line of ['A Dry Summer', face.says, face.edge, face.snag, face.ask, face.left])
      expect(front.textContent).toContain(line);
    expect(front.querySelectorAll('.suit-pip')).toHaveLength(2);
    expect(wrongIn(view.root.querySelector('.hand-back')!, 'the back')).toEqual([]);
  });

  it('is set a size down when a long name makes a line too many', () => {
    const where = 'the Reading Nook behind the Heathergill bakery on Mill Lane';
    const face = {
      ...mockFace('swarm'),
      says: `They are by ${where}, all eleven thousand. Every morning they move on.`,
      ask: `Lead them to ${where}. They follow the thickest flowers within nine steps.`,
    };
    expect(fits(mockFace('swarm'), 'A Swarm in Town')).toBe(true);
    expect(fits(face, 'A Swarm in Town')).toBe(false);
  });
});
