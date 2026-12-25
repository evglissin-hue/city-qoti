// Where the card on the table fits. It lies beside the toolbar in the lower left corner; on a narrow
// window it lies over the toolbar instead, and over the map too where the two would meet; and while a
// tool's tray or an open book needs the corner it folds down to its marks. The toolbar is measured when
// it changes size, never on a frame.
import { useLayoutEffect, useState } from 'preact/hooks';

/** The corner's margins, the gap the card keeps from the toolbar, and the widths it can take, in px at size 1. */
export const CORNER = { left: 14, bottom: 12, gap: 13, most: 300, least: 252 } as const;

export interface Rect {
  left: number;
  top: number;
}

export interface Room {
  /** The card's width in px. */
  width: number;
  /** Its distance from the window's lower edge in px. */
  bottom: number;
  /** A tray stands where the card would lie. */
  covered: boolean;
  /** The window is so narrow that the card lies over the toolbar and starts out folded. */
  narrow: boolean;
  /** Under such a tray: how far from the window's lower edge a thing lies that lies on the tray, in px. */
  onTray?: number;
}

/** What there is to go by: the window, the toolbar's row, the tray over it, the map, and the interface's size. */
export interface Measured {
  w: number;
  h: number;
  row: Rect | null;
  tray: Rect | null;
  map?: Rect | null;
  scale: number;
}

export function roomFor({ w, h, row, tray, map, scale }: Measured): Room {
  const most = CORNER.most * scale;
  // Nothing laid out (a test's window): all the room there is.
  if (!row || (row.left === 0 && row.top === 0))
    return { width: most, bottom: CORNER.bottom, covered: false, narrow: false };
  const beside = row.left - CORNER.left - CORNER.gap;
  const narrow = beside < CORNER.least * scale;
  const width = Math.round(narrow ? Math.min(most, w - CORNER.left * 2) : Math.min(most, beside));
  // Over the toolbar, or over whichever of the map and the toolbar stands higher where they would meet.
  const under = map && map.left < CORNER.left + width + 6 ? Math.min(row.top, map.top) : row.top;
  const bottom = Math.round(narrow ? h - under + CORNER.gap - 3 : CORNER.bottom);
  const covered = !!tray && (narrow || tray.left < CORNER.left + width + 6);
  const onTray = covered && { onTray: Math.round(h - tray.top + CORNER.gap - 3) };
  return { width, bottom, covered, narrow, ...onTray };
}

const same = (a: Room, b: Room) =>
  a.width === b.width &&
  a.bottom === b.bottom &&
  a.covered === b.covered &&
  a.narrow === b.narrow &&
  a.onTray === b.onTray;

function measure(bar: HTMLElement | null): Measured {
  const rect = (el: Element | null | undefined): Rect | null => {
    const r = el?.getBoundingClientRect();
    return r && r.width > 0 ? { left: r.left, top: r.top } : null;
  };
  const row = bar?.querySelector(':scope > .toolbar-row');
  const tray = bar && [...bar.children].find((c) => c !== row && !c.classList.contains('kinds'));
  const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale'));
  return {
    w: innerWidth,
    h: innerHeight,
    row: rect(row),
    tray: rect(tray),
    map: rect(document.querySelector('[data-testid="minimap"]')),
    scale: Number.isFinite(scale) && scale > 0 ? scale : 1,
  };
}

/** The room for the card now, kept current as the toolbar or the window changes size. */
export function useTableRoom(): Room {
  const [room, setRoom] = useState<Room>(() => roomFor(measure(document.querySelector('.toolbar'))));
  useLayoutEffect(() => {
    const bar = document.querySelector<HTMLElement>('.toolbar');
    const read = () => {
      const next = roomFor(measure(bar));
      setRoom((was) => (same(was, next) ? was : next));
    };
    read();
    addEventListener('resize', read);
    const watcher = bar && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null;
    if (bar) watcher?.observe(bar);
    return () => {
      removeEventListener('resize', read);
      watcher?.disconnect();
    };
  }, []);
  return room;
}
