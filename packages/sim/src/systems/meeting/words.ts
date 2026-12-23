// How a petition's sentences are filled (content/petitions.ts): `{n}` by its name, `{N}` with a capital.
// A count is a word up to twenty and a figure past it; at the head of a sentence, where a figure looks
// like a slip, a word up to ninety-nine.
export type Words = readonly (readonly [name: string, value: string | number])[];

const ONES =
  'no one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(
    ' ',
  );
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');

export function countWord(n: number): string {
  return ONES[n] ?? String(n);
}

function headWord(n: number): string {
  if (n <= 20 || n > 99) return countWord(n);
  const tens = TENS[Math.floor(n / 10) - 2]!;
  return n % 10 === 0 ? tens : `${tens}-${ONES[n % 10]!}`;
}

export function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The sentence with its words in. The first list that knows a name has it; one nobody knows stays put, for a test to find. */
export function fillWords(text: string, ...lists: Words[]): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const small = name.charAt(0).toLowerCase() + name.slice(1);
    for (const words of lists) {
      for (const [k, v] of words) {
        if (k !== small) continue;
        if (small === name) return typeof v === 'number' ? countWord(v) : v;
        return capital(typeof v === 'number' ? headWord(v) : v);
      }
    }
    return whole;
  });
}
