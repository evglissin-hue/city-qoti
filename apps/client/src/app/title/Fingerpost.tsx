// The country fingerpost the menu is painted on: a timber post planted in a painted hillock, with
// the choices for arms. An arm's board is cut to its point in pixels (title.css), so an arm can be as
// tall as its words and still keep its point and its ink line.
import { Glyph } from '../../ui/icons';

/** An arm's painted board: the pen's line, the paint, and the keyline set in from the edge. */
export function Board() {
  return (
    <span class="tf-board" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

/** The cream boss that bolts an arm to the post, with the arm's mark on it. */
export function Boss({ mark }: { mark: string }) {
  return (
    <span class="tf-boss roundel" aria-hidden="true">
      <Glyph id={mark} />
    </span>
  );
}

/** The post itself, behind the arms: a turned cap, then timber all the way down into the grass. */
export function Post() {
  return (
    <div class="tf-post" aria-hidden="true">
      <svg class="tf-post-cap" viewBox="0 0 48 40" width="48" height="40">
        <path
          class="np-red np-pen"
          d="M24 3a8 8 0 0 1 8 8c0 3-1.6 5.4-4 6.8h-8c-2.4-1.4-4-3.8-4-6.8a8 8 0 0 1 8-8z"
          stroke-width="2.4"
        />
        <path class="np-pen" d="M19.6 9.4c.5-1.6 1.5-2.6 3-3" stroke-width="1.8" />
        <path class="np-cream np-pen" d="M17 17.8h14v5H17z" stroke-width="2.4" />
        <path class="np-timber np-pen" d="M8 30.6 14 22.8h20l6 7.8v5.6H8z" stroke-width="2.4" />
      </svg>
      <span class="tf-post-shaft" />
    </div>
  );
}

const POPPIES = [
  [36, 92, 1],
  [150, 74, 0.86],
  [212, 88, 1.05],
  [330, 104, 0.8],
] as const;
const DAISIES = [
  [70, 108, 1],
  [178, 112, 0.9],
  [262, 104, 1],
  [392, 122, 0.8],
] as const;
const TUFTS = [
  [18, 96],
  [96, 82],
  [128, 96],
  [240, 92],
  [300, 104],
  [364, 116],
  [436, 128],
] as const;

/** The painted foreground: the hillock the post stands in, in flower. */
export function Hillock() {
  return (
    <svg class="tf-hillock" viewBox="0 0 520 150" aria-hidden="true" focusable="false">
      <path class="np-moss np-pen" d="M-10 154V92C70 58 180 62 280 88S440 132 530 154Z" stroke-width="3" />
      <path class="np-leaf np-pen" d="M-10 160V116C60 86 160 96 250 116S400 146 470 160Z" stroke-width="3" />
      {TUFTS.map(([x, y], i) => (
        <path key={i} class="np-pen" d={`M${x} ${y}l-4-9M${x} ${y}v-12M${x} ${y}l5-8`} stroke-width="2" />
      ))}
      {POPPIES.map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <path class="np-pen" d="M0 0C1-9 0-15-1-22" stroke-width="2.2" />
          <path
            class="np-red np-pen"
            d="M-9-23C-10-31-4-34-1-31C3-35 9-31 8-23C5-19-6-19-9-23Z"
            stroke-width="2.2"
          />
          <circle class="np-eye" cx="-.5" cy="-24.5" r="2.2" />
        </g>
      ))}
      {DAISIES.map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <path class="np-pen" d="M0 0V-13" stroke-width="2.2" />
          <path
            class="np-white np-pen"
            d="M0-15a4 4 0 1 0-4-5a4 4 0 1 0 1 7a4 4 0 1 0 6 0a4 4 0 1 0 1-7a4 4 0 1 0-4 5z"
            stroke-width="1.8"
          />
          <circle class="np-gold np-pen" cx="0" cy="-16.5" r="3" stroke-width="1.6" />
        </g>
      ))}
    </svg>
  );
}
