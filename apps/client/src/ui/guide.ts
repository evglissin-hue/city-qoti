// The first days guide on screen (docs/spec/17-presentation.md, The first hour). Pure helpers its cards read:
// each seat's list, the notes, where the off-screen chip may sit, when the clock waits for the welcome, and the
// words the guide uses outside what content says. What the card asks for at any moment is ui/firstDays/coach.ts. No
// DOM writes here.
import { content } from '@qoti/content';
import type { GuideTaskView, GuideView, Lens } from '@qoti/sim';
import { givenName } from './letters';

export const guideCopy = {
  /** New valley checkbox and the Settings line. */
  show: 'Show me the ropes',
  showHint: 'a County surveyor points things out for the first few days',
  settingsLine: 'Show the founding guide',
  settingsHint: 'Just for you; your partner keeps theirs.',
  /** The Settings line in a solo valley, where there is no partner to keep theirs. */
  settingsHintSolo: 'Put it away or bring it back any time.',
  /** The postcard. */
  welcomeTo: (town: string) => `Welcome to ${town}`,
  welcomeFrom: 'A postcard from the County surveyor',
  signed: 'Tobias Merriweather, County Surveyor',
  start: 'Show me how',
  skip: 'I know my way',
  skipHint: 'He can be called back from Settings.',
  /** On the postcard of each of a pair: which half of the list is theirs. */
  half: {
    hearth: "There is a list each. Yours is the Hearth's: paths, flowers and somewhere to sit.",
    ledger: "There is a list each. Yours is the Ledger's: lanes, land and larder.",
  } as Record<Lens, string>,
  /** The card. */
  heading: 'First days',
  count: (done: number, of: number) => `${done} of ${of}`,
  pill: (done: number, of: number) => `First days ${done}/${of}`,
  /** The line about the partner: what they are at, or that they have done all of theirs. */
  partner: (name: string, at?: string) => (at ? `${name}: ${at}` : `${name}: all done`),
  takeMe: 'Take me there',
  /** The button under an evening: along with whoever is off. */
  goWith: (name: string) => `Go along with ${name}`,
  showWhere: 'Show me where',
  why: 'Why?',
  list: 'The whole list',
  letter: 'Read his letter',
  underWay: 'Under way',
  /** The line on the day's card about a list that is waiting, and what it says to whoever rests on it. */
  waitsFor: (title: string) => `waiting on "${title}"`,
  waitsHint: "The surveyor's list, which has nothing to ask for just now.",
  paces: (n: number) => (n === 1 ? 'One pace to go.' : `${n} paces to go.`),
  paused: 'The clock is stopped. Press play, and it will come along.',
  fold: 'Fold the card',
  unfold: 'Open the card',
  ticked: (titles: string[]) => joinAnd(titles),
  lane: { hearth: 'Hearth', ledger: 'Ledger', both: 'Both of you' } as Record<GuideView['lens'], string>,
  /** The pointer's paper labels. */
  over: { hearth: 'Over to the Hearth', ledger: 'Over to the Ledger' } as Record<Lens, string>,
  play: 'Press play',
  thisOne: 'This one',
  inHere: 'In here',
  overHere: 'Over here',
  /** The notes. */
  welcome: 'The welcome',
  farewell: 'The surveyor signs off',
  open: 'Read the letter',
  close: 'Back to it',
  done: 'Thank you, Tobias',
} as const;

function joinAnd(xs: string[]): string {
  if (xs.length < 2) return xs[0] ?? '';
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** Lens accents, as the lens switch draws them (ui/lenses.ts). */
export const LANE_INK: Record<GuideView['lens'], string> = {
  hearth: 'var(--hearth)',
  ledger: 'var(--ledger)',
  both: 'linear-gradient(90deg, var(--hearth) 50%, var(--ledger) 50%)',
};

/** Whether this seat sees the guide at all: open (or saying goodbye) and not hidden by this seat. */
export function guideShown(g: GuideView | null, seat: number): g is GuideView {
  if (!g || g.hidden[seat]) return false;
  return !g.over || g.id === 'farewell';
}

/**
 * The tasks on a list, in the order this kind of valley takes them up; skipped ones off. A pair has a half each, by
 * lens, with what they do together on both (ui/firstDays/partner.ts); without a lens it is the whole of it.
 */
export function guideList(g: GuideView, lens?: Lens): GuideTaskView[] {
  return (g.tasks ?? [])
    .filter((t) => !t.skipped && (!lens || t.lens === lens || t.lens === 'both'))
    .sort((a, b) => (a.place ?? 0) - (b.place ?? 0));
}

/** Done and total on a list. */
export function listCount(list: readonly GuideTaskView[]): { done: number; of: number } {
  return { done: list.filter((t) => t.done).length, of: list.length };
}

/**
 * The view with the together task back on the lists once a partner has joined (the sim lists it from
 * that moment, but a view only arrives with the next tick): `seats` is how many seats ever joined.
 */
export function withPartner(g: GuideView, seats: number): GuideView {
  if (seats < 2 || g.over || !g.tasks?.some((t) => t.lens === 'both' && t.skipped)) return g;
  const tasks = g.tasks.map((t): GuideTaskView => {
    if (t.lens !== 'both' || !t.skipped) return t;
    const { skipped: _, ...rest } = t;
    return rest;
  });
  return { ...g, tasks, of: tasks.filter((t) => !t.skipped).length };
}

/** The other lens. */
export function otherLens(lens: Lens): Lens {
  return lens === 'hearth' ? 'ledger' : 'hearth';
}

/**
 * A note's letter text (with `{town}` and `{seat}` unfilled) and its P.S. In a solo valley (`solo`)
 * the surveyor writes to the one founder: see `soloLetter`.
 */
export function noteText(
  id: string,
  g: GuideView,
  solo = false,
): { letter: string; hint: string; title?: string } {
  const voice = (letter: string) => (solo ? soloLetter(id, letter) : letter);
  if (id === 'farewell') return { letter: voice(g.letter), hint: '' };
  if (id === 'welcome') return { letter: voice(content.guide.welcome ?? ''), hint: '' };
  const step = content.guide.steps.find((s) => s.id === id);
  const task = g.tasks?.find((t) => t.id === id);
  return {
    letter: voice(step?.letter ?? ''),
    hint: task?.hint ?? step?.hint ?? '',
    ...((task?.title ?? step?.title) && { title: task?.title ?? step?.title }),
  };
}

/**
 * A guide letter as a solo valley reads it. The letters are written to a pair ("Dear both,"), and a
 * solo valley has one founder who keeps both lists: the welcome has words of its own for that, and
 * every other letter opens to the founder instead. A letter with no salutation is left as written.
 */
export function soloLetter(id: string, letter: string): string {
  const def = content.guide;
  if (id === 'welcome' && def.welcomeSolo) return def.welcomeSolo;
  if (!def.salutationSolo) return letter;
  const lines = letter.split('\n');
  if (!/^dear\b/i.test(lines[0]?.trim() ?? '')) return letter;
  return [def.salutationSolo, ...lines.slice(1)].join('\n');
}

/**
 * Who the surveyor writes to in a solo valley: the founder by name, or "founder" for a seat nobody
 * named (the sim calls it "Player 1", which no surveyor would put on an envelope). `typed` is the
 * name on this device's profile: a new valley's welcome opens a turn or two before the seat takes
 * it, and the letter should not read "Dear founder," for that moment.
 */
export function founderName(name: string | undefined, typed?: string): string {
  return givenName(name) ?? givenName(typed) ?? 'founder';
}

/** What he says as a valley opens, by the kind it is, with the town's name in it. */
export function helloFor(lean: string | undefined, town: string): string {
  const { hello } = content.guide;
  return (hello?.[lean ?? 'ordinary'] ?? hello?.ordinary ?? '').split('{town}').join(town);
}

/** What he says as he ticks one off: a different thing each time, in turn. */
export function remark(done: number): string {
  const said = content.guide.ticked ?? [];
  return said.length === 0 ? '' : said[(Math.max(1, done) - 1) % said.length]!;
}

/**
 * The clock waits for the welcome: seat 0, the welcome unread in this browser, the valley in
 * its first game hour and running at 1. Anything else (a later hour, a partner's speed) is left be.
 */
export function holdsClock(o: {
  seat: number;
  welcomeRead: boolean;
  tick: number;
  speed: number;
  ticksPerHour: number;
}): boolean {
  return o.seat === 0 && !o.welcomeRead && o.tick < o.ticksPerHour && o.speed === 1;
}

/** A screen rectangle, client pixels. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the off-screen chip sits: its center, and the way its caret points (radians, screen axes). */
export interface ChipPlace {
  x: number;
  y: number;
  angle: number;
}

type Side = 'top' | 'bottom' | 'left' | 'right';

const CHIP_GAP = 8;

/**
 * The off-screen chip's place: at the edge of `frame` (the screen less the top bar) the
 * true direction from the frame's middle to `target` meets, slid along that edge to the nearest
 * spot clear of every `blocked` rect (the toolbar, the minimap, the corner buttons, the card, the
 * feed). When that edge has no room, the next nearest edge. `size` is the chip's.
 */
export function edgeChip(
  target: { x: number; y: number },
  size: { w: number; h: number },
  frame: Rect,
  blocked: readonly Rect[],
): ChipPlace {
  const x0 = frame.x + size.w / 2;
  const x1 = frame.x + frame.w - size.w / 2;
  const y0 = frame.y + size.h / 2;
  const y1 = frame.y + frame.h - size.h / 2;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const dx = target.x - cx;
  const dy = target.y - cy;
  // Where the ray from the middle leaves the inner frame.
  const tx = dx > 0 ? (x1 - cx) / dx : dx < 0 ? (x0 - cx) / dx : Infinity;
  const ty = dy > 0 ? (y1 - cy) / dy : dy < 0 ? (y0 - cy) / dy : Infinity;
  const t = Math.min(tx, ty);
  const hit = { x: cx + dx * (Number.isFinite(t) ? t : 0), y: cy + dy * (Number.isFinite(t) ? t : 0) };
  const first: Side = tx < ty ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'bottom' : 'top';
  // Try the hit edge, then the others by how near their closest point is to the hit.
  const sides: Side[] = (['top', 'bottom', 'left', 'right'] as Side[])
    .map((s) => {
      const p = sideClamp(s, hit, x0, x1, y0, y1);
      return { s, d: s === first ? -1 : Math.abs(p.x - hit.x) + Math.abs(p.y - hit.y) };
    })
    .sort((a, b) => a.d - b.d)
    .map((e) => e.s);
  for (const s of sides) {
    const horizontal = s === 'top' || s === 'bottom';
    const lo = horizontal ? x0 : y0;
    const hi = horizontal ? x1 : y1;
    const fixed = s === 'top' ? y0 : s === 'bottom' ? y1 : s === 'left' ? x0 : x1;
    const want = horizontal ? hit.x : hit.y;
    const half = horizontal ? size.w / 2 : size.h / 2;
    const across = horizontal ? size.h / 2 : size.w / 2;
    // The stretches of this edge a chip's center may not use.
    const cuts: [number, number][] = [];
    for (const r of blocked) {
      const a0 = horizontal ? r.y : r.x;
      const a1 = horizontal ? r.y + r.h : r.x + r.w;
      if (a1 + CHIP_GAP <= fixed - across || a0 - CHIP_GAP >= fixed + across) continue;
      const b0 = horizontal ? r.x : r.y;
      const b1 = horizontal ? r.x + r.w : r.y + r.h;
      cuts.push([b0 - half - CHIP_GAP, b1 + half + CHIP_GAP]);
    }
    const at = nearestFree(want, lo, hi, cuts);
    if (at === null) continue;
    const x = horizontal ? at : fixed;
    const y = horizontal ? fixed : at;
    return { x, y, angle: Math.atan2(target.y - y, target.x - x) };
  }
  return { x: hit.x, y: hit.y, angle: Math.atan2(target.y - hit.y, target.x - hit.x) };
}

function sideClamp(s: Side, p: { x: number; y: number }, x0: number, x1: number, y0: number, y1: number) {
  const cx = Math.min(x1, Math.max(x0, p.x));
  const cy = Math.min(y1, Math.max(y0, p.y));
  if (s === 'top') return { x: cx, y: y0 };
  if (s === 'bottom') return { x: cx, y: y1 };
  if (s === 'left') return { x: x0, y: cy };
  return { x: x1, y: cy };
}

/** The point in [lo, hi] nearest `want` outside every cut, or null when the cuts cover it all. */
function nearestFree(want: number, lo: number, hi: number, cuts: [number, number][]): number | null {
  if (hi < lo) return null;
  const sorted = [...cuts].sort((a, b) => a[0] - b[0]);
  const free: [number, number][] = [];
  let from = lo;
  for (const [a, b] of sorted) {
    if (b <= from) continue;
    if (a > from) free.push([from, Math.min(a, hi)]);
    from = Math.max(from, b);
    if (from >= hi) break;
  }
  if (from < hi) free.push([from, hi]);
  let best: number | null = null;
  for (const [a, b] of free) {
    if (b < a) continue;
    const p = Math.min(b, Math.max(a, want));
    if (best === null || Math.abs(p - want) < Math.abs(best - want)) best = p;
  }
  return best;
}

/** The step's letter as lines: the salutation, the body, and the signature last. */
export function letterParts(text: string): { salutation: string; body: string[]; signature: string } {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const salutation = lines[0] && /^dear\b/i.test(lines[0]) ? lines.shift()! : 'Dear both,';
  const signature = lines.length > 1 ? lines.pop()! : '';
  return { salutation, body: lines, signature };
}
