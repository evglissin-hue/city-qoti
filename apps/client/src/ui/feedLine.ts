// P4B: the left feed's rows are one line each: a glyph and at most eight words. The rest of the sentence
// and the hint line live in the tooltip. A row can say its own short form (`Alert.short`); the rest are
// cut at a sentence, then at a clause, and only then at the eighth word.

/** Words a feed row shows. */
export const ROW_WORDS = 8;

const count = (t: string): number => t.split(/\s+/).filter(Boolean).length;

/** The row's words: the first sentence if it is short enough, else its first clause, else eight words. */
export function brief(text: string, max = ROW_WORDS): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (count(flat) <= max) return flat;
  const sentence = flat.split(/(?<=[.!?])\s/)[0]!;
  if (count(sentence) <= max) return sentence;
  const clause = sentence.split(/[:;,] /)[0]!;
  if (count(clause) >= 3 && count(clause) <= max) return clause.replace(/[.,;:]+$/, '');
  return `${flat
    .split(' ')
    .slice(0, max)
    .join(' ')
    .replace(/[.,;:]+$/, '')}...`;
}

/** The tooltip: the whole sentence, the hint line under it, and whatever the alert said to add. */
export function rowTitle(a: { text: string; note?: string; title?: string }): string {
  if (a.title) return a.title;
  return a.note ? `${a.text}\n${a.note}` : a.text;
}
