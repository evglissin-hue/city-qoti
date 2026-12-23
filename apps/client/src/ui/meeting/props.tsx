// The things in the meeting room, drawn in the interface's paints and pen (styles/pictograms.css): the
// nail, a hand and the worn place it goes, the stamp, the wax, and what hangs on the wall. Plain SVG.
import type { JSX } from 'preact';

/** Four fingers and a thumb, each a line down its middle and how thick: a right hand, palm down. */
const FINGERS: readonly (readonly [d: string, w: number])[] = [
  ['M36 92 32.5 40', 13],
  ['M47.5 90 47.5 28', 13.6],
  ['M59.5 92 62.5 36', 13],
  ['M69.5 100 76.5 57', 11.4],
  ['M36 124C28 118 18 106 13.5 92', 14],
];
const PALM = 'M29.5 88C36 82 66 82 74 93c2.6 14-.4 32-7.6 46-6 4.4-24.6 4.4-30.4 0C30 128 27.6 104 29.5 88z';

function Shape({ grow, cls }: { grow: number; cls: string }) {
  return (
    <g class={cls}>
      {FINGERS.map(([d, w]) => (
        <path key={d} d={d} stroke-width={w + grow} />
      ))}
      <path class="palm" d={PALM} stroke-width={grow} />
    </g>
  );
}

/**
 * A hand laid flat, seen from its owner's chair, the arm coming from the bottom of the picture; `left`
 * turns it over to the other one. The cuff is their shirt, the sleeve their seat's color.
 */
export function Hand({ left, color }: { left: boolean; color: string }) {
  return (
    <svg class="hand-art pictogram" viewBox="0 0 100 330" aria-hidden="true">
      <g transform={left ? 'matrix(-1 0 0 1 100 0)' : undefined}>
        <path class="hand-shade" d="M8 98c10 26 22 40 30 46l-6 190h54l-10-192c8-16 9-40 6-58z" />
        <path class="inked of-skin" d="M37 132h29l2 26H35z" />
        <Shape grow={3} cls="hand-ink" />
        <Shape grow={0} cls="hand-skin" />
        <path
          class="fine"
          d="M41.6 84v-9M53.6 83v-9M65.4 86l.8-8M31.2 47.5c1.6-1.4 3.6-1.4 5 0M45.2 35.5c1.6-1.4 3.8-1.4 5.2 0M59.8 43.5c1.6-1.3 3.7-1.2 5.1.2M73.6 64c1.4-1 3.2-.8 4.5.5"
        />
        <path class="inked sleeve" style={{ '--paint': color }} d="M31 172h40l12 160H19z" />
        <path class="fine" d="M66.5 190l5.5 60M35 196l-5 70" />
        <path class="inked of-white" d="M30.6 154c12-3.4 29-3.4 41 0l2 21c-13-3.6-31.6-3.6-45 0z" />
        <circle class="inked of-gold" cx="66" cy="164.6" r="2.4" />
      </g>
    </svg>
  );
}

/** The place worn in the table by all the hands before: where one goes. */
export function HandPlace({ left }: { left: boolean }) {
  return (
    <svg class="hand-place" viewBox="0 0 100 150" aria-hidden="true">
      <g transform={left ? 'matrix(-1 0 0 1 100 0)' : undefined}>
        <Shape grow={3.4} cls="place-edge" />
        <Shape grow={0} cls="place-worn" />
      </g>
    </svg>
  );
}

/** The hall's stamp: a turned handle on a brass foot. */
export function Stamp() {
  return (
    <svg class="stamp-art pictogram" viewBox="0 0 64 104" aria-hidden="true">
      <path
        class="inked of-bark"
        d="M32 4c9 0 14.4 6.4 13.4 14.6-.8 6.6-6 9.6-7 15.4-.8 5 1.6 9 3 14.4H22.6c1.4-5.4 3.8-9.4 3-14.4-1-5.8-6.2-8.8-7-15.4C17.6 10.4 23 4 32 4z"
      />
      <path class="hi" d="M24.4 12.6c-1 2.6-.6 5.6 1 8" />
      <path class="inked of-gold" d="M20 48h24l3 9H17z" />
      <path class="inked of-gold" d="M12 57h40v13H12z" />
      <path class="inked of-bark" d="M10 70h44l2 8H8z" />
      <path class="hi" d="M16 61.4h12" />
    </svg>
  );
}

const WAX =
  'M50 6c9-1 11 6 19 8s15 1 18 9-1 12 2 20 8 12 4 20-11 6-16 12-5 14-14 16-12-5-21-4-16 6-23 0-3-13-7-20-12-9-12-18 8-10 10-18 0-15 8-19 14 1 20-2 6-3 12-4z';

/** Red wax with the town's letter in it. */
export function Wax({ letter, small }: { letter: string; small?: boolean }) {
  return (
    <svg class={`wax pictogram ${small ? 'small' : ''}`} viewBox="0 0 100 100" aria-hidden="true">
      <path class="inked of-red" d={WAX} />
      <circle class="wax-ring" cx="50" cy="50" r="27" />
      <text class="wax-letter" transform="translate(50 62) scale(1.25)" text-anchor="middle">
        {letter}
      </text>
      <path class="wax-light" d="M25 36c3-8 9-12 16-13" />
    </svg>
  );
}

export function Nail() {
  return (
    <svg class="nail pictogram" viewBox="0 0 24 24" aria-hidden="true">
      <circle class="nail-shade" cx="13.6" cy="15" r="7" />
      <circle class="inked of-slate" cx="12" cy="12" r="6.6" />
      <path class="hi" d="M8.6 11c.4-1.6 1.4-2.6 2.8-3" />
    </svg>
  );
}

/** A tall window, with the evening or the day in it and whatever is falling. */
export function Window({
  sky,
  season,
  snow,
}: {
  sky: 'day' | 'dusk' | 'night';
  season: number;
  snow: boolean;
}) {
  const crown = ['of-leaf', 'of-moss', 'of-gold', 'of-stone'][season] ?? 'of-leaf';
  return (
    <svg class={`hall-window pictogram ${sky}`} viewBox="0 0 120 190" aria-hidden="true">
      <path class="inked of-wood" d="M4 186V48a56 44 0 0 1 112 0v138z" />
      <path class="pane" d="M14 176V50a46 35 0 0 1 92 0v126z" />
      {sky === 'night' && <path class="flat of-straw" d="M84 40a10 10 0 1 0 8 15 8.6 8.6 0 0 1-8-15z" />}
      <path class="far-hill" d="M14 128q26-20 50-9t42-6v63H14z" />
      <path class="inked of-bark" d="M40 146h5v18h-5z" />
      <path
        class={`inked ${crown}`}
        d="M42 100c12 0 19 8 19 18 6 3 9 8 8 15-1 9-8 14-17 14H33c-9 0-16-6-16-14 0-7 3-11 8-14 0-11 6-19 17-19z"
      />
      <path class="near-hill" d="M14 156q44-16 92-2v22H14z" />
      {snow && (
        <path
          class="flakes"
          d="M28 70v.1M52 56v.1M78 74v.1M94 92v.1M36 96v.1M66 88v.1M84 112v.1M24 118v.1M58 116v.1"
        />
      )}
      <path class="line bars" d="M60 15v161M14 74h92M14 124h92" />
      <path class="inked of-wood" d="M0 176h120v10H0z" />
    </svg>
  );
}

/** Coats on their pegs, one for everybody in the room, in their own color. */
export function Pegs({ coats }: { coats: readonly { color: string; here: boolean }[] }) {
  return (
    <svg class="pegs pictogram" viewBox="0 0 150 150" aria-hidden="true">
      <path class="inked of-wood" d="M6 10h138v12H6z" />
      {coats.slice(0, 2).map(({ color, here }, i) => {
        const x = 24 + i * 66;
        return (
          <g key={i} transform={`translate(${x} 0)`}>
            <path class="line" d="M17 22v8" />
            <circle class="inked of-gold" cx="17" cy="21" r="4.4" />
            {here && (
              <>
                <path
                  class="inked"
                  style={{ '--paint': color }}
                  d="M7 38c4-5 16-5 20 0l11 12-4 22 3 60H-3l3-60-4-22z"
                />
                <path class="fine" d="M17 40v90M7 38c2 6 6 9 10 10 4-1 8-4 10-10M1 74l4-20M33 74l-4-20" />
                <path class="flat of-gold" d="M20.6 62v.1M20.6 80v.1M20.6 98v.1" />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** The hall clock, telling the valley's time. */
export function HallClock({ hour, minute }: { hour: number; minute: number }): JSX.Element {
  const m = minute * 6;
  const h = (hour % 12) * 30 + minute / 2;
  return (
    <svg class="hall-clock pictogram" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="inked of-bark" cx="50" cy="50" r="44" />
      <circle class="inked of-white" cx="50" cy="50" r="34" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} class="fine" d="M50 20v5" transform={`rotate(${i * 30} 50 50)`} />
      ))}
      <path class="line" d="M50 54V32" transform={`rotate(${h} 50 50)`} />
      <path class="line" d="M50 55V25" transform={`rotate(${m} 50 50)`} />
      <circle class="flat of-ink" cx="50" cy="50" r="2.6" />
    </svg>
  );
}
