// The season report's lines for its undertakings (docs/spec/23-two-at-the-table.md, 6): how each of the two
// ended, and what it left behind. They are judged before the report goes out.
import { handWords, undertakingById } from '@qoti/content';
import type { SeasonReportLine, WorldState } from '../../contracts';
import { figures, sentence, wordsOf } from '../../systems/hand/words';
import { fillText } from '../hamlet';

/** A phrase with no stop at the end of it, to go before one. */
function open(line: string): string {
  return line.replace(/\.$/, '');
}

export function handLines(state: WorldState): SeasonReportLine[] {
  const out: SeasonReportLine[] = [];
  for (const u of state.hand.season?.cards ?? []) {
    const def = undertakingById.get(u.card);
    if (!def || u.kept === undefined) continue;
    const words = wordsOf(state, u, def);
    out.push({
      track: 'hand',
      text: fillText(u.kept ? handWords.report.kept : handWords.report.missed, [
        ['card', def.name],
        ['left', open(sentence(def.left[u.left ?? 0] ?? '', words))],
        ['count', open(figures(def.count, words))],
      ]),
      ...(u.by !== -1 && { seats: [u.by] }),
    });
  }
  return out;
}
