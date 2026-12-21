// Words for numbers a reader should not have to decode: a share of the town and an evening's score.
// The score runs 0 to 100 with staying in worth 20 (docs/spec/19-evenings.md); on its own it means
// nothing to someone reading a newspaper, so it reads as how folk came home.

/** "about a third", "nearly all": a share of a whole, given in percent, to the nearest plain fraction. */
export function shareWord(percent: number): string {
  if (percent <= 0) return 'none';
  if (percent >= 100) return 'all';
  if (percent >= 88) return 'nearly all';
  if (percent < 6) return 'hardly any';
  const steps: [number, string][] = [
    [10, 'about a tenth'],
    [20, 'about a fifth'],
    [25, 'about a quarter'],
    [33.3, 'about a third'],
    [50, 'about half'],
    [66.7, 'about two thirds'],
    [75, 'about three quarters'],
  ];
  let best = steps[0]!;
  for (const s of steps) if (Math.abs(s[0] - percent) < Math.abs(best[0] - percent)) best = s;
  return best[1];
}

/**
 * How an evening went, from its average score, as the end of a sentence that starts with who went
 * out: "90 of 128 grown-ups went out, and folk came home in good spirits". `one` is the town's single
 * grown-up ("The town's one grown-up went out and came home singing"). The turns are where the top
 * bar's evening words turn.
 */
export function eveningMood(average: number, one = false): string {
  if (average < 35) return one ? 'came home early' : 'most came home early';
  if (average < 50) return one ? 'had an ordinary sort of evening' : 'it was an ordinary sort of evening';
  if (average < 65) return one ? 'came home pleased enough' : 'folk came home pleased enough';
  if (average < 80) return one ? 'came home in good spirits' : 'folk came home in good spirits';
  return one ? 'came home singing' : 'half the town came home singing';
}
