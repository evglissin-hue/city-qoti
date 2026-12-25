// A sign painter's board, lettered on a canvas: the names over the shops (layers/buildings.ts) and the words
// players write on their own buildings (layers/signs.ts), by one hand (docs/spec/17-presentation.md, Doors,
// windows and faces). A ground of coach paint with the brush still showing in it, a thin gilt line set in from
// the edge, capitals larger than their words, and a shade under every letter.

/** What a board is painted in: its ground, its letters, the shade they throw and the line round it. */
export interface BoardPaint {
  ground: number;
  letter: number;
  shade: number;
  line: number;
}

/** The pots on a sign painter's shelf. Dark grounds with cream or gilt, and two light ones with ink. */
export const BOARD_PAINTS: readonly BoardPaint[] = [
  { ground: 0x1f4a40, letter: 0xf4e7c6, shade: 0x0f2a25, line: 0xd9ac52 },
  { ground: 0x6d2a2c, letter: 0xf6e3bd, shade: 0x3a1218, line: 0xe0b45c },
  { ground: 0x27395e, letter: 0xf3e6c8, shade: 0x131d38, line: 0xd9ac52 },
  { ground: 0xf0e3c4, letter: 0x2d2a3a, shade: 0xc9a869, line: 0x8a4a3c },
  { ground: 0x4a3152, letter: 0xf2dfc0, shade: 0x281730, line: 0xd8a85a },
  { ground: 0x2c2b36, letter: 0xe9bf62, shade: 0x121118, line: 0xb98d3f },
  { ground: 0xdca63f, letter: 0x33222b, shade: 0xa9741f, line: 0x5a2f2a },
];

/** The board of building `id`: the same on both laptops. */
export function boardPaint(id: number): BoardPaint {
  const h = Math.imul((id | 0) ^ 0x3c6ef372, 0x9e3779b1) >>> 0;
  return BOARD_PAINTS[(h >>> 7) % BOARD_PAINTS.length]!;
}

const css = (hex: number, alpha = 1): string =>
  alpha >= 1
    ? `#${hex.toString(16).padStart(6, '0')}`
    : `rgba(${(hex >> 16) & 255}, ${(hex >> 8) & 255}, ${hex & 255}, ${alpha})`;

/** The face every sign in town is lettered in. */
export const SIGN_FACE = '"Sansita", "Alegreya", Georgia, serif';
const font = (size: number): string => `700 ${size}px ${SIGN_FACE}`;
/** How much larger a word's first letter stands. */
const CAP = 1.24;

/** The runs of a text: each word's first letter apart from the rest, which is smaller. */
function runsOf(text: string): { s: string; big: boolean }[] {
  const out: { s: string; big: boolean }[] = [];
  for (const word of text.split(/(\s+)/)) {
    if (!word) continue;
    if (/^\s+$/.test(word)) out.push({ s: word, big: false });
    else {
      out.push({ s: word[0]!, big: true });
      if (word.length > 1) out.push({ s: word.slice(1), big: false });
    }
  }
  return out;
}

/** Paints a board over (x, y, w, h) of the canvas and letters `text` on it, as large as it goes. */
export function paintBoard(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  paint: BoardPaint,
): void {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = css(paint.ground);
  g.fillRect(x, y, w, h);
  // The brush, laid along the board: long thin streaks, a few dark and a few light, by their own places.
  for (let i = 0; i < 26; i++) {
    const r = (k: number): number => {
      const v = Math.sin((i + 1) * 12.9898 + k * 78.233 + text.length * 3.7) * 43758.5453;
      return v - Math.floor(v);
    };
    g.fillStyle = r(3) < 0.5 ? css(paint.shade, 0.1) : css(0xffffff, 0.05);
    g.fillRect(
      x + (r(1) - 0.3) * w,
      y + r(2) * h,
      w * (0.25 + 0.5 * r(4)),
      Math.max(1, h * 0.03 * (0.4 + r(5))),
    );
  }
  // The line set in from the edge, its corners cut.
  const m = h * 0.1;
  const c = h * 0.1;
  g.strokeStyle = css(paint.line);
  g.lineWidth = Math.max(1.5, h * 0.028);
  g.beginPath();
  g.moveTo(x + m + c, y + m);
  g.lineTo(x + w - m - c, y + m);
  g.lineTo(x + w - m, y + m + c);
  g.lineTo(x + w - m, y + h - m - c);
  g.lineTo(x + w - m - c, y + h - m);
  g.lineTo(x + m + c, y + h - m);
  g.lineTo(x + m, y + h - m - c);
  g.lineTo(x + m, y + m + c);
  g.closePath();
  g.stroke();
  // The words, fitted.
  const runs = runsOf(text);
  const measure = (size: number): number => {
    let sum = 0;
    for (const r of runs) {
      g.font = font(r.big ? size * CAP : size);
      sum += g.measureText(r.s).width;
    }
    return sum;
  };
  let size = h * 0.5;
  const room = w - 2 * (m + h * 0.16);
  const wide = measure(size);
  if (wide > room) size *= room / wide;
  const long = measure(size);
  const base = y + h * 0.5 + size * 0.31;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const d = Math.max(1, size * 0.07);
  for (const [dx, dy, color] of [
    [d, d, paint.shade],
    [0, 0, paint.letter],
  ] as const) {
    g.fillStyle = css(color);
    let at = x + (w - long) / 2;
    for (const r of runs) {
      g.font = font(r.big ? size * CAP : size);
      g.fillText(r.s, at + dx, base + dy);
      at += g.measureText(r.s).width;
    }
  }
  // A diamond either side where a short name leaves the room.
  const spare = (w - long) / 2 - m - h * 0.1;
  if (spare > h * 0.42) {
    g.fillStyle = css(paint.line);
    for (const k of [-1, 1]) {
      const cx = x + w / 2 + k * (long / 2 + spare * 0.5);
      const cy = y + h * 0.5;
      const q = h * 0.075;
      g.beginPath();
      g.moveTo(cx, cy - q);
      g.lineTo(cx + q * 1.5, cy);
      g.lineTo(cx, cy + q);
      g.lineTo(cx - q * 1.5, cy);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
}

/** Runs `again` once the sign painter's face has loaded (a board lettered before it stands in Georgia). */
export function onSignFace(again: () => void): void {
  const fonts = typeof document === 'undefined' ? undefined : document.fonts;
  if (!fonts || fonts.check(font(40))) return;
  void fonts.load(font(40)).then(
    (faces) => {
      if (faces.length) again();
    },
    () => {},
  );
}
