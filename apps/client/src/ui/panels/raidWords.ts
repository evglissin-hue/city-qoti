// P12A (Eyes on the street): what the raid's bar and its result card say about the spots that hold on
// a raid night (RaidView.held, RaidResultView.held). Nobody here names a partner, so the solo valley
// reads the same lines.
import type { RaidHeldView } from '@qoti/sim';

const NUMBER_WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

function numberWord(n: number): string {
  return NUMBER_WORD[n] ?? String(n);
}

function neighbors(n: number): string {
  return `${numberWord(n)} ${n === 1 ? 'neighbor' : 'neighbors'}`;
}

function cap(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

function door(h: RaidHeldView): boolean {
  return h.id.startsWith('door:');
}

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The bar's line while the raid runs, or null when nothing holds. */
export function heldLine(held: readonly RaidHeldView[] | undefined): string | null {
  if (!held || held.length === 0) return null;
  const total = held.reduce((n, h) => n + h.folk, 0);
  if (held.length === 1) {
    const h = held[0]!;
    return door(h)
      ? `Holding at ${h.name}: ${neighbors(h.folk)}, arms folded.`
      : `Holding at ${h.name}: ${neighbors(h.folk)} and a lantern.`;
  }
  if (held.length <= 3)
    return `Holding at ${joinNames(held.map((h) => h.name))}: ${neighbors(total)} out in the lantern light.`;
  return `Holding at ${numberWord(held.length)} spots: ${neighbors(total)} out in the lantern light.`;
}

/** The result card's fact: where held, or null when nowhere did. */
export function heldFact(held: readonly RaidHeldView[] | undefined): string | null {
  if (!held || held.length === 0) return null;
  return cap(joinNames(held.map((h) => `${h.name} (${h.folk})`)));
}

/** The result card's aside about the evening out, or null when nowhere held. */
export function heldAside(held: readonly RaidHeldView[] | undefined): string | null {
  if (!held || held.length === 0) return null;
  const total = held.reduce((n, h) => n + h.folk, 0);
  const end = held.every(door)
    ? 'Nobody was hurt, and the door has opinions about it now.'
    : 'Nobody was hurt, and the story already has a lantern in it.';
  return `${cap(neighbors(total))} stayed out through the worst of it. ${end}`;
}
