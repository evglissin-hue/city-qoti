// A card's painting (paintings.ts), drawn with the pictograms' brush on a sheet of its own. It fills
// whatever it is given, three across to two down, from a card in the hand to a thumb by the clock.
import type { JSX } from 'preact';
import { classes, outline } from '../icons';
import { PAINTINGS } from './paintings';

/** The sheet every painting is drawn on. */
export const SHEET = { w: 72, h: 48 } as const;

/** One layer: a word, its path, and the point it is turned about, if it is. */
function layer(line: string, key: number): JSX.Element[] {
  const at = line.indexOf(' ');
  const [d = '', turned] = line.slice(at + 1).split(' ^');
  const [deg, x, y] = turned?.split(',') ?? [];
  const word = line.slice(0, at);
  const path = outline(d);
  return (word === 'glow' ? ['glow'] : classes(word)).map((cls) => (
    <path key={`${key}${cls}`} class={cls} d={path} transform={deg && `rotate(${deg} ${x} ${y})`} />
  ));
}

/** Drawn once a sheet: it never changes, and there are eight on the table at a time. */
const drawn = new WeakMap<readonly string[], JSX.Element[]>();

/** A sheet's layers, back to front. */
export function painted(layers: readonly string[]): JSX.Element[] {
  let all = drawn.get(layers);
  if (!all) {
    all = layers.flatMap(layer);
    drawn.set(layers, all);
  }
  return all;
}

const BLANK: readonly string[] = [];

export function Painting({ card, class: cls }: { card: string; class?: string }) {
  return (
    <svg
      class={`painting ${cls ?? ''}`}
      viewBox={`0 0 ${SHEET.w} ${SHEET.h}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {painted(PAINTINGS[card] ?? BLANK)}
    </svg>
  );
}
