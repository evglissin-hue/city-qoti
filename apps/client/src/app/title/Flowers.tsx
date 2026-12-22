// The meadow at the front door, a flower at a time: poppies, daisies and tufts of grass in the paints
// and the pen of painting.css, for the hillock (Fingerpost.tsx) and the gate's verge (ValleyGate.tsx).
import './painting.css';

interface Spot {
  x: number;
  y: number;
  /** Its size, 1 for the hillock's. */
  s?: number;
}

const at = ({ x, y, s = 1 }: Spot) => `translate(${x} ${y}) scale(${s})`;

export function Poppy(p: Spot) {
  return (
    <g transform={at(p)}>
      <path class="np-pen" d="M0 0C1-9 0-15-1-22" stroke-width="2.2" />
      <path
        class="np-red np-pen"
        d="M-9-23C-10-31-4-34-1-31C3-35 9-31 8-23C5-19-6-19-9-23Z"
        stroke-width="2.2"
      />
      <circle class="np-eye" cx="-.5" cy="-24.5" r="2.2" />
    </g>
  );
}

export function Daisy(p: Spot) {
  return (
    <g transform={at(p)}>
      <path class="np-pen" d="M0 0V-13" stroke-width="2.2" />
      <path
        class="np-white np-pen"
        d="M0-15a4 4 0 1 0-4-5a4 4 0 1 0 1 7a4 4 0 1 0 6 0a4 4 0 1 0 1-7a4 4 0 1 0-4 5z"
        stroke-width="1.8"
      />
      <circle class="np-gold np-pen" cx="0" cy="-16.5" r="3" stroke-width="1.6" />
    </g>
  );
}

export function Tuft(p: Spot) {
  return (
    <g transform={at(p)}>
      <path class="np-pen" d="M0 0l-4-9M0 0v-12M0 0l5-8" stroke-width="2" />
    </g>
  );
}
