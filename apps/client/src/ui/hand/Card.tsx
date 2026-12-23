// A card of the deck, both sides of it. The face is printed for this town by the sim (view/hand.ts): a
// painting, a name and the line under it, what you will like and what you will not, what is undertaken
// and what it leaves behind, on a margin in its lane's ink. The back is the same on every card there is.
import { undertakingById } from '@qoti/content';
import type { CardFace } from '@qoti/sim';
import type { JSX } from 'preact';
import { outline } from '../icons';
import { Painting } from './Painting';
import { Pip } from './pips';

/** How many lines a text takes on a card with room for `across` letters in one, broken between words. */
function linesOf(text: string, across: number): number {
  let lines = 1;
  let at = 0;
  for (const word of text.split(' ')) {
    if (at > 0 && at + 1 + word.length > across) {
      lines++;
      at = 0;
    }
    at += (at > 0 ? 1 : 0) + word.length;
  }
  return lines;
}

/** What there is under the painting for the words, and what each kind of line takes of it, in px at size 1. */
const ROOM = 284;

/**
 * Whether a card's words fit it in the print they are meant for. A long name of a place can be a line too
 * many, and then the card is set a size down, as a printer would, rather than cut. The letters to a line
 * are measured from the fonts, and err on the wordy side.
 */
export function fits(face: CardFace, name: string): boolean {
  const head = 20 * linesOf(name, 21) + 16.9 * linesOf(face.says, 37) + 17;
  const terms = 17.3 * (linesOf(face.edge, 32) + linesOf(face.snag, 32)) + 18;
  const foot = 15.8 * (linesOf(face.ask, 38) + linesOf(face.left, 35)) + 18.4;
  return head + terms + foot <= ROOM;
}

export function CardFront({ face }: { face: CardFace }): JSX.Element {
  const def = undertakingById.get(face.card);
  if (!def) return <CardBack />;
  return (
    <div class={`hand-front lane-${def.lane} ${fits(face, def.name) ? '' : 'tight'}`}>
      <div class="hand-paper">
        <div class="hand-picture">
          <Painting card={def.id} />
          <span class="hand-pips">
            {def.suits.map((s) => (
              <Pip key={s} suit={s} named />
            ))}
          </span>
        </div>
        <h3 class="hand-name">{def.name}</h3>
        <p class="hand-says">{face.says}</p>
        <div class="hand-terms">
          <p class="edge">
            <Sign good />
            {face.edge}
          </p>
          <p class="snag">
            <Sign />
            {face.snag}
          </p>
        </div>
        <div class="hand-ask">
          <p>{face.ask}</p>
          <p class="hand-left">
            <Parcel />
            {face.left}
          </p>
        </div>
      </div>
    </div>
  );
}

/** What it gives and what it costs, for the eye and for a screen reader. */
function Sign({ good }: { good?: boolean }) {
  return (
    <>
      <svg class="hand-sign" viewBox="0 0 12 12" aria-hidden="true">
        <path d={good ? 'M6 1.8v8.4M1.8 6h8.4' : 'M1.8 6h8.4'} />
      </svg>
      <span class="sr-only">{good ? 'The good of it: ' : 'The trouble with it: '}</span>
    </>
  );
}

/** Done up in paper and string: what is left behind. */
function Parcel() {
  return (
    <>
      <svg class="pictogram hand-parcel" viewBox="0 0 24 24" aria-hidden="true">
        <path class="inked of-straw" d="M3 9.4h18v11.4H3z" />
        <path class="inked of-cream" d="M2 5.6h20v4.6H2z" />
        <path class="brush of-red" d="M12 6v14.6" />
        <path class="inked of-red" d="M12 5.4C10 1.4 5.6 1.6 6 4s4 2 6 1.4c2 .6 5.6 1 6-1.4s-4-2.6-6 1.4z" />
      </svg>
      <span class="sr-only">It leaves behind: </span>
    </>
  );
}

/** The back's field, inside its keyline: a lattice of diamonds 17 across, a small seed in each. */
const [ACROSS, DOWN, STEP] = [6, 12, 17] as const;
const LATTICE = (() => {
  let d = '';
  for (let x = 0; x < ACROSS; x++)
    for (let y = 0; y < DOWN; y++)
      d += `M${9 + x * STEP} ${6 + (y + 0.5) * STEP}l${STEP / 2}-${STEP / 2} ${STEP / 2} ${STEP / 2}-${STEP / 2} ${STEP / 2}z`;
  return d;
})();
const SEEDS = (() => {
  let d = '';
  for (let x = 0; x < ACROSS; x++)
    for (let y = 0; y < DOWN; y++) d += `@${9 + (x + 0.5) * STEP},${6 + (y + 0.5) * STEP},1.4 `;
  return outline(d);
})();

/** The back: enamel, a keyline, and the four seasons on a boss in the middle of a field of seeds. */
export function CardBack(): JSX.Element {
  return (
    <div class="hand-back" aria-hidden="true">
      <svg viewBox="0 0 120 216">
        <path class="back-lattice" d={LATTICE} />
        <path class="back-seed" d={SEEDS} />
      </svg>
      <svg class="back-seal" viewBox="0 0 72 72">
        <circle class="seal-rim" cx="36" cy="36" r="33" />
        <circle class="seal-face" cx="36" cy="36" r="27.5" />
        <path class="seal-cross" d="M36 8.5v55M8.5 36h55" />
        {/* Spring's shoot, summer's sun, autumn's leaf and winter's flake, the way the year goes round. */}
        <g class="seal-marks">
          <path
            class="inked of-leaf"
            d="M24 30v-9c-5 .6-7.6-1.6-8-5.8 4.8-.2 7.6 1.8 8 5.8.4-3.6 2.4-5 6-5-.2 3.6-2.2 5.2-6 5"
          />
          <path
            class="inked of-gold"
            d="M48.5 14l1.5 3 3.2-1-1 3.2 3 1.5-3 1.5 1 3.2-3.2-1-1.5 3-1.5-3-3.2 1 1-3.2-3-1.5 3-1.5-1-3.2 3.2 1z"
          />
          <path
            class="inked of-coral"
            d="M43 57c-1-7.5 3.2-12 11.5-12.2.4 8.5-4 12.8-11.5 12.2zM41.5 58.5l8-8"
          />
          <path class="flake" d="M23.5 42.5v14M17.4 46l12.2 7M17.4 53l12.2-7" />
        </g>
        <circle class="seal-boss" cx="36" cy="36" r="4.6" />
      </svg>
    </div>
  );
}
