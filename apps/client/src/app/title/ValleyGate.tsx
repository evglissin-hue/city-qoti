// What stands between the title and the valley while it opens: the valley gate, in a lane between two
// hedges, with the game's name over it. It is shut while we knock and swings open once the valley is
// being unpacked, so the wait has something to watch and the words on the plate are true.
import type { ComponentChildren } from 'preact';
import { Daisy, Poppy, Tuft } from './Flowers';
import { titleLight } from './shared';
import { NamePainting } from './Wordmark';
import './painting.css';
import './valleyGate.css';

/** A round hedge bush: where it stands and how big. */
const HEDGE = [
  [70, 700, 1.2],
  [210, 716, 1.1],
  [345, 706, 1],
  [462, 718, 0.86],
  [978, 718, 0.86],
  [1096, 706, 1],
  [1232, 716, 1.1],
  [1374, 700, 1.2],
] as const;

const TREES = [
  [170, 500, 1.25, 'np-leaf'],
  [286, 470, 0.9, 'np-rose'],
  [400, 508, 0.8, 'np-moss'],
  [1040, 500, 0.85, 'np-moss'],
  [1150, 462, 1, 'np-rose'],
  [1286, 494, 1.3, 'np-leaf'],
] as const;

/** What grows on the verge. */
const VERGE = [
  ['tuft', 64, 826, 1.7],
  ['poppy', 118, 850, 1.7],
  ['daisy', 196, 838, 1.6],
  ['tuft', 262, 868, 1.7],
  ['poppy', 330, 832, 1.4],
  ['daisy', 408, 862, 1.7],
  ['tuft', 470, 826, 1.5],
  ['daisy', 968, 838, 1.5],
  ['tuft', 1030, 860, 1.7],
  ['poppy', 1092, 836, 1.5],
  ['tuft', 1168, 826, 1.6],
  ['daisy', 1236, 858, 1.7],
  ['poppy', 1312, 846, 1.8],
  ['tuft', 1388, 830, 1.7],
] as const;

function Lane() {
  return (
    <>
      <path
        class="np-lane np-pen"
        d="M470 960C560 820 640 740 652 660C662 596 640 560 676 520C690 505 712 500 726 502C708 520 716 548 736 580C764 624 782 650 800 690C830 760 910 840 1010 960Z"
        stroke-width="4"
      />
      <path
        class="np-pen vg-rut"
        d="M640 920C690 820 712 750 708 690C704 640 690 590 704 540"
        stroke-width="3.4"
      />
    </>
  );
}

export function ValleyGate({
  open = false,
  leaving = false,
  children,
}: {
  /** The valley is here and being unpacked: the gate stands open. */
  open?: boolean;
  /** The valley is on screen behind it: the picture fades and takes no more clicks. */
  leaving?: boolean;
  children?: ComponentChildren;
}) {
  return (
    <div
      class={`valley-gate${open ? ' is-open' : ''}${leaving ? ' is-leaving' : ''}`}
      data-light={titleLight()}
      aria-hidden={leaving}
    >
      <svg
        class="vg-scene"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <clipPath id="gate-near">
            <path d="M-200 777H1640V1100H-200Z" />
          </clipPath>
        </defs>
        <path class="np-sky" d="M-200-200H1640V1100H-200Z" />
        <circle class="np-gold np-pen vg-sun" cx="1130" cy="196" r="62" stroke-width="4" />
        <g class="vg-clouds">
          <path
            class="np-white np-pen"
            d="M172 214c-40 0-46-52-6-56 0-44 66-54 84-18 34-18 70 10 58 42 34 6 28 54-10 52-20 10-52 8-66-6-14 6-46 4-60-14Z"
            stroke-width="4"
          />
          <path
            class="np-white np-pen"
            d="M1244 330c-26 0-30-34-4-37 0-29 43-35 55-12 22-12 46 7 38 28 22 4 18 35-7 34-13 6-34 5-43-4-9 4-30 3-39-9Z"
            stroke-width="3.6"
          />
        </g>
        <path
          class="np-far np-pen"
          d="M-200 470C80 330 300 372 520 440S980 360 1180 398 1500 430 1640 380V1100H-200Z"
          stroke-width="4"
        />
        <path
          class="np-mid np-pen"
          d="M-200 560C60 470 330 474 560 540S900 556 1100 506 1500 498 1640 540V1100H-200Z"
          stroke-width="4"
        />
        {TREES.map(([x, y, s, paint], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
            <path class="np-bark np-pen" d="M-7 0h14v44H-7z" stroke-width="4" />
            <circle class={`${paint} np-pen`} cx="0" cy="-24" r="42" stroke-width="4" />
            <path class="vg-light" d="M-22-38a28 28 0 0 1 20-13" />
          </g>
        ))}
        <path
          class="np-leaf np-pen"
          d="M-200 640C120 580 420 612 720 640S1320 584 1640 640V1100H-200Z"
          stroke-width="4"
        />
        {/* The lane, through the gate and away over the hill. */}
        <Lane />
        {HEDGE.map(([x, y, s], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
            <path
              class="np-moss np-pen"
              d="M-92 76C-112 30-92-24-46-34C-32-66 26-72 44-40C88-44 112 14 92 76Z"
              stroke-width="4.2"
            />
            <path class="vg-light" d="M-62 0a40 40 0 0 1 24-20M10-44a26 26 0 0 1 18 6" />
          </g>
        ))}
        {/* The gate's far post is behind it, the hinge post before. */}
        <g class="vg-leaf">
          <path
            class="np-cream np-pen"
            d="M560 596h316v17H560zM560 632h316v17H560zM560 668h316v17H560zM560 704h316v17H560z"
            stroke-width="4"
          />
          <path class="np-cream np-pen" d="M566 716 862 596l8 16L574 732z" stroke-width="4" />
          <path class="np-cream np-pen" d="M556 578h20v156h-20zM862 578h20v156h-20z" stroke-width="4" />
        </g>
        <path class="np-timber np-pen" d="M524 560h36v224h-36z" stroke-width="4.4" />
        <path class="np-red np-pen" d="M516 562 542 534l26 28z" stroke-width="4.4" />
        <path class="np-timber np-pen" d="M880 560h36v224h-36z" stroke-width="4.4" />
        <path class="np-red np-pen" d="M872 562 898 534l26 28z" stroke-width="4.4" />
        {/* The verge on either side of the lane, over the feet of the hedges and the posts. */}
        <path
          class="np-leaf np-pen"
          d="M-200 772C80 752 380 766 591 778C556 820 512 880 470 960H-200ZM1640 772C1360 752 1050 766 849 778C892 832 950 884 1010 960H1640Z"
          stroke-width="4"
        />
        <g clip-path="url(#gate-near)">
          <Lane />
        </g>
        {VERGE.map(([kind, x, y, s], i) =>
          kind === 'poppy' ? (
            <Poppy key={i} x={x} y={y} s={s} />
          ) : kind === 'daisy' ? (
            <Daisy key={i} x={x} y={y} s={s} />
          ) : (
            <Tuft key={i} x={x} y={y} s={s} />
          ),
        )}
      </svg>
      <div class="vg-front">
        <NamePainting />
        <div class="vg-plate">{children}</div>
      </div>
    </div>
  );
}
