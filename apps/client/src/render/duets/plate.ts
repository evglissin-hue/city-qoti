// The words on a plate, cut with a chisel (docs/spec/23-two-at-the-table.md, 8, Afterward): what was done, by
// whom, and the day. Drawn once on a canvas and laid over the board the kit planed for them: each letter a
// dark cut with the light on its lower edge, so it reads as cut and not as printed.
import type { DuetDone, SeatView } from '@qoti/sim';
import { DAYS_PER_SEASON, SEASON_NAMES, SEASONS_PER_YEAR } from '@qoti/sim';
import { duetById } from '@qoti/content';
import { CanvasTexture, SRGBColorSpace } from 'three';

/** The two names as they are cut: "Ada & Bo". */
export function plateNames(done: DuetDone, seats: readonly Pick<SeatView, 'seat' | 'name'>[]): string {
  const names = done.seats.map((s) => seats.find((x) => x.seat === s)?.name.trim() || `Player ${s + 1}`);
  if (done.helper) names.push(done.helper);
  return names.join(' & ');
}

/** "Spring 3, Year 1". */
export function plateDate(day: number): string {
  const season = Math.floor(day / DAYS_PER_SEASON);
  return `${SEASON_NAMES[season % SEASONS_PER_YEAR]} ${(day % DAYS_PER_SEASON) + 1}, Year ${Math.floor(season / SEASONS_PER_YEAR) + 1}`;
}

/** What a plate says, top to bottom: the act's line, the names, the day. */
export function plateLines(
  done: DuetDone,
  seats: readonly Pick<SeatView, 'seat' | 'name'>[],
): [string, string, string] {
  return [duetById.get(done.act)?.plaque ?? '', plateNames(done, seats), plateDate(done.day)];
}

export interface Cut {
  /** The cut itself, and the light on its lower edge. */
  dark: string;
  light: string;
  sign: string;
  print: string;
}

const PX = 1000;

/** A plate's lettering on a clear ground, `w` by `h` tiles. */
export function plateTexture(
  lines: readonly [string, string, string],
  w: number,
  h: number,
  cut: Cut,
): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = Math.round(PX * w);
  c.height = Math.round(PX * h);
  const g = c.getContext('2d');
  if (g) letter(g, c.width, c.height, lines, cut);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function letter(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  [what, who, when]: readonly [string, string, string],
  cut: Cut,
): void {
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const room = w * 0.88;
  /** The largest size a line fits its room at, and it cut there. */
  const line = (text: string, y: number, size: number, font: string, spacing = 0): void => {
    let px = size;
    const set = (): void => {
      g.font = `${font.replace('$', `${px}px`)}`;
      if ('letterSpacing' in g)
        (g as unknown as { letterSpacing: string }).letterSpacing = `${spacing * px}px`;
    };
    set();
    while (px > 12 && g.measureText(text).width > room) {
      px -= 2;
      set();
    }
    // The light falls from above, so it catches the far side of the cut: below the letter.
    g.fillStyle = cut.light;
    g.fillText(text, w / 2, y + Math.max(1.5, px * 0.035));
    g.fillStyle = cut.dark;
    g.fillText(text, w / 2, y);
  };
  line(what.toUpperCase(), h * 0.27, h * 0.105, `700 $ ${cut.sign}`, 0.05);
  line(who, h * 0.6, h * 0.27, `700 $ ${cut.sign}`);
  line(when, h * 0.83, h * 0.12, `italic 500 $ ${cut.print}`);
  // A rule either side of the date, as a letter-cutter fills a line.
  const half = g.measureText(when).width / 2 + h * 0.06;
  g.fillStyle = cut.dark;
  for (const side of [-1, 1])
    g.fillRect(w / 2 + side * half + (side < 0 ? -w * 0.12 : 0), h * 0.79, w * 0.12, Math.max(2, h * 0.007));
}
