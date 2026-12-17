// P12I: the tuner's watch on standing (docs/build/cycle-p12-one-valley.md, The trade page): the day
// each good first came to be asked for by name (standing 150) and the town first known for something
// (600), and every good's standing at the end. `npm run tune` prints it under the year view, so a
// retune can see when the trade page first moves a valley away from the build before it.
import { content } from '@qoti/content';
import { askedFor, knownFor, standingOf, type WorldState } from '@qoti/sim';

export class StandingWatch {
  private asked = new Map<number, number>();
  private known = new Map<number, number>();

  /** Reads the valley at a day's end. */
  day(w: WorldState, day: number): void {
    for (let g = 0; g < content.goods.length; g++) {
      if (!this.asked.has(g) && askedFor(w, g)) this.asked.set(g, day);
    }
    for (const g of knownFor(w)) if (!this.known.has(g)) this.known.set(g, day);
  }

  /** "asked for: smoked fish day 41, butter day 55"; "known for: none". */
  lines(): string[] {
    const list = (m: Map<number, number>) =>
      [...m]
        .sort((a, b) => a[1] - b[1] || a[0] - b[0])
        .map(([g, d]) => `${content.goods[g]!.name.toLowerCase()} day ${d}`)
        .join(', ') || 'none';
    return [`asked for: ${list(this.asked)}`, `known for: ${list(this.known)}`];
  }
}

/** Every good with a standing, richest first: "standing: butter 212 (106 shipped), fish 40". */
export function standingLine(w: WorldState): string {
  const rows: [string, number, number][] = [];
  for (let g = 0; g < content.goods.length; g++) {
    const s = standingOf(w, g);
    if (s > 0) rows.push([content.goods[g]!.name.toLowerCase(), s, w.carrier.shipped[g] ?? 0]);
  }
  rows.sort((a, b) => b[1] - a[1]);
  return `standing: ${rows.map(([n, s, u]) => (s === u ? `${n} ${s}` : `${n} ${s} (${u} shipped)`)).join(', ') || 'none'}`;
}
