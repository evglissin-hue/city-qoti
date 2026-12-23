// Story letters: the whole correspondence of a story arc, rebuilt from content up to its
// current step, with the arrival ticks of the ones that came this visit. Arcs the content does not
// know yet (the C4.0 mocks) fall back to the letters the Mirror received.
import { content } from '@qoti/content';
import type { LetterView, StoryView } from '@qoti/sim';
import type { Mirror } from '../state/mirror';

export function letterKey(l: { arc: string; step: number }): string {
  return `${l.arc}:${l.step}`;
}

/**
 * A seat's name as a letter may use it after "Dear": the name its player gave, or null for a seat
 * nobody named (the sim calls it "Player 1", which nobody would put on an envelope).
 */
export function givenName(name: string | undefined): string | null {
  const given = name?.trim() ?? '';
  return given && !/^Player \d+$/.test(given) ? given : null;
}

/** Fills {town} and {seat} (the reader's name). */
export function fillLetter(text: string, town: string, reader: string): string {
  return text.split('{town}').join(town).split('{seat}').join(reader);
}

/**
 * How a letter ends, for the card's signature. A last line that is the writer's own name (in
 * full, the given name alone, or with an initial: "Pippa", "B. Ashcombe", "Mother T.") is taken off,
 * since the card signs for them; then a closing of the writer's own (a short last line ending in a
 * comma: "Slowly yours,") is taken off too and returned, so the card signs under it and adds no
 * "Yours," of its own. A letter with no closing gets the card's.
 */
export function letterEnding(
  lines: readonly string[],
  from: string,
): { body: string[]; closing: string | null } {
  const body = [...lines];
  const [given = '', ...rest] = from.split(' ');
  const family = rest.join(' ');
  const names = new Set([from, given, `${given.slice(0, 1)}. ${family}`, `${given} ${family.slice(0, 1)}.`]);
  if (body.length > 1 && names.has(body[body.length - 1]!)) body.pop();
  const last = body[body.length - 1];
  if (body.length > 1 && last !== undefined && last.endsWith(',') && last.length <= 60)
    return { body: body.slice(0, -1), closing: last };
  return { body, closing: null };
}

/** Every letter of a story so far, oldest first. */
export function lettersOf(m: Mirror, s: StoryView, reader: string): LetterView[] {
  const arc = content.storyById.get(s.arc);
  const received = m.letters.value.filter((l) => l.arc === s.arc);
  if (!arc || s.step < 0) return received;
  const town = m.settings.value.townName;
  const tickOf = (step: number) => received.find((l) => l.step === step)?.tick ?? -1;
  const out: LetterView[] = [];
  const add = (step: number, text: string) =>
    out.push({
      arc: s.arc,
      from: s.name,
      residentId: s.residentId,
      text: fillLetter(text, town, reader),
      tick: tickOf(step),
      step,
    });
  add(-1, arc.hello);
  const last = Math.min(s.step, arc.steps.length - 1);
  for (let i = 0; i <= last; i++) add(i, arc.steps[i]!.letter);
  if (s.step >= arc.steps.length) add(arc.steps.length, arc.finale.letter);
  return out;
}

/** The story a letter belongs to, from the Mirror. */
export function storyOf(m: Mirror, l: LetterView): StoryView | undefined {
  return m.stories.get(l.arc);
}

/** "Step 2 of 5", "Hello", "The last letter". */
export function stepWord(step: number, steps: number): string {
  if (step < 0) return 'A hello';
  if (steps > 0 && step >= steps) return 'The last letter';
  return `Step ${step + 1} of ${steps}`;
}

/**
 * A notice that somebody signed is a letter: its last line is a name. Returns it as the card for a letter
 * takes it, from the resident of that name when there is one, or null for a notice that is only a line.
 */
export function signedLetter(
  text: string,
  tick: number,
  residents: Iterable<{ id: number; given: string; family: string }>,
  arc = 'notice',
): LetterView | null {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const from = lines[lines.length - 1];
  if (lines.length < 2 || !from || from.length > 40 || /[.,!?]$/.test(from)) return null;
  let residentId = 0;
  for (const r of residents) if (`${r.given} ${r.family}` === from || r.given === from) residentId = r.id;
  return { arc, from, residentId, text, tick, step: -1 };
}
