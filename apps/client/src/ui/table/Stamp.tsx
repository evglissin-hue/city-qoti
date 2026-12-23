// The stamp that lands on a line of the card when it is done: a round date stamp cut in rubber, with
// the hour across the middle and whose doing it was round the rim, inked in the seat's own color (or
// both, half and half). Rubber never prints whole, so a few specks and a dry edge are left out of the
// ink, never the same twice running. Drawn once; the thump is a CSS animation (table.css).
import type { StampWords } from './reading';

/** A small whole number from a line's id, the same on both screens. */
export function hashOf(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 65_521;
  return h;
}

/** How far a stamp is turned, in degrees: nobody stamps a card quite straight. */
export function tiltOf(id: string): number {
  const h = hashOf(id);
  return (h % 2 ? 1 : -1) * (5 + (h % 11));
}

/** Specks the rubber missed, on a 64 by 64 stamp: [x, y, r]. Turned by the line's id, so no two match. */
// prettier-ignore
const SPECKS: readonly (readonly [number, number, number])[] = [
  [9, 22, 1.1], [14, 48, 1.5], [21, 11, 0.9], [27, 55, 1.2], [33, 7, 1.3], [41, 58, 0.9], [47, 14, 1.6],
  [54, 26, 1.0], [57, 41, 1.4], [23, 33, 0.7], [38, 29, 0.8], [44, 37, 0.7], [30, 39, 0.6], [50, 50, 1.1],
  [18, 27, 0.6], [35, 34, 0.6],
];

export function Stamp({ id, words, landing = false }: { id: string; words: StampWords; landing?: boolean }) {
  const h = hashOf(id);
  const key = `stamp-${h}`;
  const [first, second] = words.inks;
  const ink = second ? `url(#${key}-inks)` : 'currentColor';
  const who = words.who.length > 14 ? `${words.who.slice(0, 13)}.` : words.who;
  return (
    <span
      class={`card-stamp ${landing ? 'landing' : ''} ${first ? '' : 'plain'}`}
      style={{ '--tilt': `${tiltOf(id)}deg`, ...(first && { '--seat': first }) }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" style={{ fill: 'none', stroke: ink }}>
        <defs>
          {second && (
            <linearGradient id={`${key}-inks`} gradientUnits="userSpaceOnUse" x1="0" x2="64" y1="0" y2="0">
              <stop offset="0.44" style={{ 'stop-color': 'var(--seat-ink)' }} />
              <stop offset="0.56" style={{ 'stop-color': `color-mix(in srgb, ${second} 72%, var(--ink))` }} />
            </linearGradient>
          )}
          <path id={`${key}-over`} d="M12.6 32 A19.4 19.4 0 0 1 51.4 32" />
          <path id={`${key}-under`} d="M7.4 32 A24.6 24.6 0 0 0 56.6 32" />
          <mask id={`${key}-rubber`} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
            <rect width="64" height="64" style={{ fill: 'white', stroke: 'none' }} />
            <g transform={`rotate(${(h * 37) % 360} 32 32)`} style={{ fill: 'black', stroke: 'none' }}>
              {SPECKS.map(([x, y, r], i) => (
                <circle key={i} cx={x} cy={y} r={r} />
              ))}
              {/* The dry edge: the side the hand did not lean on. */}
              <path
                d="M2 20 A32 32 0 0 1 20 2"
                style={{ fill: 'none', stroke: 'black', 'stroke-width': 3.2, 'stroke-dasharray': '1.4 2.2' }}
              />
            </g>
          </mask>
        </defs>
        <g mask={`url(#${key}-rubber)`}>
          <circle cx="32" cy="32" r="29.6" style={{ 'stroke-width': 2.5 }} />
          <circle cx="32" cy="32" r="26.6" style={{ 'stroke-width': 0.9 }} />
          <path d="M6 24.4 H58 M6 40.4 H58" style={{ 'stroke-width': 1.3 }} />
          <text class="stamp-rim" font-size="8" style={{ fill: ink }}>
            <textPath href={`#${key}-over`} startOffset="50%">
              DONE
            </textPath>
          </text>
          {who && (
            <text class="stamp-rim who" font-size="8" style={{ fill: ink }}>
              <textPath href={`#${key}-under`} startOffset="50%">
                {who}
              </textPath>
            </text>
          )}
          <text class="stamp-hour" x="32" y="37.4" font-size="15.5" style={{ fill: ink }}>
            {words.hour}
          </text>
        </g>
      </svg>
    </span>
  );
}
