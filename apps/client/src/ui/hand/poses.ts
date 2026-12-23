// Where every card on the table lies. All eight of a deal are on it from the first moment to the last, and
// each has a pose: in a hand, across the table in the other's fan, on a pile going over, put by, laid face
// down, turned up. A choice only changes poses and the stylesheet moves the cards between them, so
// a pass is two piles crossing and the turn-over two cards turning, however the clicks came in.
import type { Table } from './tableState';
import { toPass } from './tableState';

/** A card as it lies: its middle in px from the table's corner, its turn, its size, which side is up. */
export interface Pose {
  x: number;
  y: number;
  /** Degrees. */
  turn: number;
  /** Times its printed size. */
  size: number;
  up: boolean;
  /** Which lies over which. */
  over: number;
  /** Where it is, for the stylesheet and for whoever clicks it. */
  at: 'hand' | 'fan' | 'pile' | 'kept' | 'theirs' | 'laid' | 'season' | 'drawer';
  /** Its place in a run of cards that move together, for one to start after another. */
  nth: number;
}

/** A card's printed size, in rem: long, as the cards for telling fortunes are. */
export const CARD = { w: 15, h: 28.4 } as const;

/** The table's measures for a window: the cards' sizes and the lines they lie along. */
export interface Stage {
  w: number;
  h: number;
  /** A card's printed size in px. */
  cw: number;
  ch: number;
  /** One rem in px. */
  rem: number;
  /** How deep the far side is: what the other player's things lie in. */
  far: number;
  /** The size of a card in my hand, and the gap between two. */
  hand: number;
  gap: number;
  /** The middle of my hand, and of the table. */
  handX: number;
  /** Whether what I keep lies in a column beside my hand (or, on a narrow table, over its right end). */
  column: boolean;
}

/** The narrowest table, in rem, with room for a column beside four cards, and with room for a broad one. */
const COLUMN_FROM = 74;
const BROAD_FROM = 98;

export function stageFor(w: number, h: number, rem: number): Stage {
  const cw = CARD.w * rem;
  const ch = CARD.h * rem;
  const column = w >= COLUMN_FROM * rem;
  const gap = 0.8 * rem;
  const beside = w >= BROAD_FROM * rem ? 15.5 * rem : column ? 11.5 * rem : 0;
  const far = Math.max(11 * rem, Math.min(16.5 * rem, h * 0.31));
  const across = (w - beside - 2.6 * rem - 3 * gap) / (4 * cw);
  const down = (h - far - 0.7 * rem) / ch;
  const hand = Math.max(0.5, Math.min(1.45, across, down));
  return { w, h, cw, ch, rem, far, hand, gap, handX: (w - beside) / 2, column };
}

/** The middle of a run of `n` things, `step` apart, for the one at `i`. */
const along = (middle: number, step: number, i: number, n: number): number =>
  middle + (i - (n - 1) / 2) * step;

/** A little of each card's own crookedness: the same card always lies the same way. */
export function lean(card: string, most = 2.4): number {
  let h = 7;
  for (let i = 0; i < card.length; i++) h = (Math.imul(h, 33) + card.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 100) / 50 - 1) * most;
}

/** What I keep lies in a column by my right hand, each over the one before. */
function keptPose(s: Stage, card: string, i: number): Pose {
  const size = s.w >= BROAD_FROM * s.rem ? 0.84 : s.column ? 0.6 : 0.36;
  const w = s.cw * size;
  const h = s.ch * size;
  const x = s.column ? s.w - w / 2 - 1.5 * s.rem : s.w - w / 2 - 1.2 * s.rem - (2 - i) * w * 0.86;
  const top = s.column ? s.h - s.ch * s.hand - 0.4 * s.rem : s.far - h - 0.4 * s.rem;
  const y = top + h / 2 + (s.column ? i * Math.min(h * 0.62, (s.ch * s.hand - h) / 2) : 0);
  return { x, y, turn: lean(card), size, up: true, over: 10 + i, at: 'kept', nth: i };
}

/** The cards on a pile: squared up, but not by a machine. */
function pilePose(x: number, y: number, size: number, card: string, i: number): Pose {
  return {
    x: x + i * 2.4,
    y: y - i * 2.4,
    turn: lean(card, 3.2),
    size,
    up: false,
    over: 30 + i,
    at: 'pile',
    nth: i,
  };
}

/**
 * A card laid down, face down: before whoever laid it while the other is still choosing, and then both of
 * them side by side in the middle of the table, the same way round on both screens, about to be turned.
 */
export function laidPose(s: Stage, side: 0 | 1, card: string, both = true, near = true): Pose {
  const size = both ? 0.66 * s.hand : near ? 0.52 * s.hand : (s.far * 0.72) / s.ch;
  return {
    x: s.w / 2 + (both ? (side === 0 ? -1 : 1) * (s.cw * size * 0.5 + 0.8 * s.rem) : 0),
    y: both ? s.h * 0.47 : near ? s.far + (s.h - s.far) * 0.34 : s.far * 0.46,
    turn: lean(card, 3),
    size,
    up: false,
    over: 40 + side,
    at: 'laid',
    nth: 0,
  };
}

export interface Lifts {
  /** The card of mine that is up, and the one of theirs (a place in their fan). */
  mine: string | null;
  theirs: number | null;
  /** Nobody is in the other chair: their cards lie where they were dealt. */
  away?: boolean;
}

/** The three places on the cloth for what I keep, for the stitching round them. */
export function keptPlaces(s: Stage): Pose[] {
  return [0, 1, 2].map((i) => ({ ...keptPose(s, '', i), turn: 0 }));
}

/** Every card of a draft where it lies, for the seat on `side`. */
export function draftPoses(
  t: Table,
  dealt: readonly string[],
  side: 0 | 1,
  s: Stage,
  up: Lifts,
): Map<string, Pose> {
  const out = new Map<string, Pose>();
  const laying = t.round === 4;
  // The last round has nothing beside the hand, which lies in the middle of the table.
  const mid = laying ? s.w / 2 : s.handX;
  // Both are laid: whatever was not goes back in the drawer before the two are turned over.
  const over = laying && t.mine.picked !== null && t.theirs.picked !== null;

  // Mine: the hand, or what is left of it once I have chosen.
  const going = toPass(t.mine);
  const held = t.mine.picked === null ? t.mine.hand : [];
  const step = s.cw * s.hand + s.gap;
  const low = s.h - (s.ch * s.hand) / 2 - 0.35 * s.rem;
  held.forEach((c, i) => {
    const off = i - (held.length - 1) / 2;
    const lifted = up.mine === c;
    out.set(c, {
      x: along(mid, step, i, held.length),
      y: low + off * off * 0.12 * s.rem - (lifted ? 1.15 * s.rem : 0),
      turn: lifted ? 0 : off * 0.8,
      size: s.hand,
      up: true,
      over: lifted ? 60 : 20 + i,
      at: 'hand',
      nth: i,
    });
  });
  t.mine.kept.forEach((c, i) => out.set(c, keptPose(s, c, i)));
  if (t.mine.picked !== null) {
    out.set(
      t.mine.picked,
      laying ? laidPose(s, side, t.mine.picked, over, true) : keptPose(s, t.mine.picked, t.mine.kept.length),
    );
    going.forEach((c, i) => {
      if (over) return;
      if (laying) {
        // The two I did not lay sink to the table's edge, where I can still take them up again.
        const pose = { x: along(mid, step, i, going.length), y: s.h + s.ch * s.hand * 0.2 };
        out.set(c, { ...pose, turn: lean(c), size: s.hand, up: true, over: 20 + i, at: 'hand', nth: i });
      } else out.set(c, pilePose(s.handX, s.far + (s.h - s.far) * 0.44, 0.5 * s.hand, c, i));
    });
  }

  // Theirs: a fan of backs, held up on the far side.
  const small = (s.far * 0.66) / s.ch;
  const back = s.cw * small;
  const theirHeld = t.theirs.picked === null ? t.theirs.hand : [];
  theirHeld.forEach((c, i) => {
    if (up.away) {
      out.set(c, { ...pilePose(mid, s.far * 0.44, small, c, i), at: 'fan' });
      return;
    }
    const off = i - (theirHeld.length - 1) / 2;
    const lifted = up.theirs === i;
    out.set(c, {
      x: mid + off * back * 0.66,
      y: s.far * 0.3 - off * off * 0.16 * s.rem + (lifted ? 1.5 * s.rem : 0),
      turn: 180 - off * 7,
      size: small,
      up: false,
      over: 2 + i,
      at: 'fan',
      nth: i,
    });
  });
  const aside = (c: string, i: number): Pose => ({
    x: mid + back * 2.1 + i * back * 0.34,
    y: s.far * 0.32 + (i % 2) * 0.3 * s.rem,
    turn: 180 + lean(c, 5),
    size: small * 0.82,
    up: false,
    over: 8 + i,
    at: 'theirs',
    nth: i,
  });
  t.theirs.kept.forEach((c, i) => out.set(c, aside(c, i)));
  if (t.theirs.picked !== null) {
    out.set(
      t.theirs.picked,
      laying
        ? laidPose(s, side === 0 ? 1 : 0, t.theirs.picked, over, false)
        : aside(t.theirs.picked, t.theirs.kept.length),
    );
    toPass(t.theirs).forEach((c, i) => {
      if (over) return;
      out.set(
        c,
        laying ? { ...aside(c, i + 1), at: 'theirs' } : pilePose(s.handX, s.far * 0.5, small * 0.9, c, i),
      );
    });
  }

  // And whatever has gone back in the drawer.
  for (const c of dealt) if (!out.has(c)) out.set(c, drawerPose(s, c));
  return out;
}

/** In the drawer the deck lives in, at the table's left end: dealt from there, and put back there. */
export function drawerPose(s: Stage, card: string): Pose {
  return {
    x: -s.cw * 0.4,
    y: s.far * 0.9,
    turn: -70 + lean(card, 12),
    size: 0.4,
    up: false,
    over: 1,
    at: 'drawer',
    nth: 0,
  };
}

/** The season's two where they lie for the rest of it: large, face up, each with room beside it for its slip. */
export function seasonPoses(cards: readonly string[], s: Stage): { pose: Pose; slip: SlipBox }[] {
  const head = Math.min(7.6 * s.rem, s.h * 0.17);
  const gap = 1.1 * s.rem;
  const slipW = Math.min(18.5 * s.rem, Math.max(12.5 * s.rem, s.w * 0.2));
  const size = Math.max(
    0.5,
    Math.min(1.25, (s.h - head - 1.6 * s.rem) / s.ch, (s.w - 4 * gap - 2 * slipW - 2 * s.rem) / (2 * s.cw)),
  );
  const w = s.cw * size;
  const h = s.ch * size;
  const pair = w + gap * 0.6 + slipW;
  const n = cards.length;
  const y = head + (s.h - head - 0.8 * s.rem) / 2;
  return cards.map((c, i) => {
    const left = along(s.w / 2, pair + 1.7 * gap, i, n) - pair / 2;
    return {
      pose: {
        x: left + w / 2,
        y,
        turn: lean(c, 1.1),
        size,
        up: true,
        over: 40 + i,
        at: 'season' as const,
        nth: 0,
      },
      slip: { left: left + w + gap * 0.6, top: y - h / 2 + 0.9 * s.rem, width: slipW, most: h - 1.8 * s.rem },
    };
  });
}

/** Where the slip beside a card of the season lies, in px. */
export interface SlipBox {
  left: number;
  top: number;
  width: number;
  /** The tallest it may be before it is read by scrolling. */
  most: number;
}
