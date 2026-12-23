// The river, the wood and the hill, each sitting for its portrait. Landscapes first: look a second time and
// there is somebody in them, as in the old engravings where a headland is a man asleep. The likeness is all in
// the lids, the mouth and the light, so one drawing carries every mood a regard can have (`wildMoods`), from
// black to glad.
import type { WildPower } from '@qoti/sim';

/** The moods, worst to best, as the content names them. */
export const FACES = ['black', 'sulking', 'cool', 'even', 'easy', 'fond', 'glad'] as const;
export type Face = (typeof FACES)[number];

/** -3 (black) to 3 (glad). */
export function warmth(face: string): number {
  const at = FACES.indexOf(face as Face);
  return at < 0 ? 0 : at - 3;
}

const TITLES: Record<WildPower, string> = { river: 'The river', wood: 'The wood', hill: 'The hill' };

export function Portrait({ power, face, class: cls }: { power: WildPower; face: string; class?: string }) {
  const m = warmth(face);
  return (
    <svg
      class={`wild-portrait face-${face} of-the-${power} ${cls ?? ''}`}
      viewBox="0 0 220 140"
      role="img"
      aria-label={TITLES[power]}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect class="w-sky" width="220" height="140" />
      <Weather m={m} />
      {power === 'river' ? <River m={m} /> : power === 'wood' ? <Wood m={m} /> : <Hill m={m} />}
    </svg>
  );
}

/** The light it sits in: a sun coming out, an even day, a sky about to break. */
function Weather({ m }: { m: number }) {
  if (m >= 1)
    return (
      <>
        {m >= 2 && <circle class="w-glow" cx="170" cy="30" r={m === 3 ? 40 : 30} />}
        <circle class="w-sun" cx="170" cy="30" r={m === 3 ? 17 : 14} />
        <path class="w-cloud" d="M22 32c3-7 12-8 16-3 5-4 13-1 13 5 5 0 7 6 3 8H20c-6-1-5-9 2-10z" />
      </>
    );
  if (m >= -1)
    return (
      <>
        <path class="w-cloud" d="M136 26c4-9 16-10 21-3 7-5 17-1 17 7 7 0 9 8 4 10h-44c-8-1-7-12 2-14z" />
        {m === -1 && (
          <path class="w-cloud" d="M34 20c4-7 14-8 18-2 6-4 14-1 14 6 6 0 8 7 3 9H32c-7-1-6-11 2-13z" />
        )}
      </>
    );
  return (
    <>
      <path
        class="w-storm"
        d="M-6 0H226v24c-10 9-24 5-29-1-6 10-24 11-31 2-9 9-26 8-31-1-8 8-24 8-30-1-7 9-25 9-32 0-7 8-22 8-29 0-8 9-30 10-50 0z"
      />
      {m === -3 && (
        <path
          class="w-rain"
          d="M20 34l-6 18M46 38l-6 18M74 35l-6 18M104 38l-6 18M134 35l-6 18M160 38l-6 18M190 35l-6 18M212 38l-6 18M32 56l-4 12M88 58l-4 12M148 57l-4 12M204 58l-4 12"
        />
      )}
    </>
  );
}

/** The bend below the town: two slow eddies, and the current running round under them. */
function River({ m }: { m: number }) {
  // How far the lids are down over the eddies, and which way the current's long stroke turns up.
  const lid = m <= -2 ? 5.2 : m === -1 ? 3.4 : m >= 2 ? 1 : 2;
  const brow = m < 0 ? -m * 2.1 : 0;
  const mouth = m * 2.6;
  return (
    <>
      <path class="w-far" d="M-4 66C20 46 48 44 74 52c22-14 52-16 76-4 24-10 50-6 74 8v26H-4z" />
      <path class="w-mid" d="M-4 74c36-10 74-12 112-8 40 4 78 2 116-4v80H-4z" />
      <path
        class="w-water"
        d="M112 64c14 5 44 5 44 16 0 14-74 9-98 25-14 9-14 24 0 37h112c18-12 25-26 11-39-12-12-10-14 1-19 12-6-8-18-34-19z"
      />
      <path class="w-deep" d="M70 112c20-11 74-14 100-7 12 5 9 21-6 37H78c-16-10-20-23-8-30z" />
      {/* The eddies. */}
      {[101, 149].map((x, k) => (
        <g key={x} transform={`translate(${x} 117)`}>
          <path class="w-eddy" d="M-11 1c0-9 22-10 22 0s-17 8-17 1 11-6 11-1-6 4-6 1" />
          <path class="w-lid" d={`M-13 ${lid - 6}c6-5 20-5 26 0l-1 ${lid * 0.5}c-6-4-18-4-24 0z`} />
          <path
            class="w-stroke"
            d={
              k === 0
                ? `M-14 ${-10 - brow * 0.2}q14 ${-4 + brow * 0.2} 27 ${brow}`
                : `M14 ${-10 - brow * 0.2}q-14 ${-4 + brow * 0.2} -27 ${brow}`
            }
          />
        </g>
      ))}
      <path
        class="w-stroke mouth"
        d={`M106 ${133 - mouth * 0.5}q19 ${mouth * 1.5} 38 ${mouth > 0 ? -0.5 : 0.8}`}
      />
      <path
        class="w-fleck"
        d="M66 100q18-9 46-11M158 98q14 2 18 9M120 72q14 2 24 5M78 130q4 5 10 8M182 118q-1 8-8 14"
      />
      {/* The bank it knows best. */}
      <path class="w-near" d="M-4 96c26-6 44 2 56 14 10 12 8 22 14 32H-4z" />
      <path class="w-near" d="M226 92c-22 2-34 10-34 22 2 12-8 18-10 28h44z" />
      <path class="w-reed" d="M44 118l-3-24M50 122l1-28M57 128l5-24M37 116l-8-18" />
      <path class="w-reedhead" d="M41 94l-.6-7M51 94l.2-8M62 104l1.4-7M29 98l-2-6" />
      <path class="w-trunk" d="M204 104c-2-20-1-34 3-48" />
      <path
        class="w-willow"
        d="M207 58c-18-4-28 8-28 26 6-6 8-2 9 4 4-7 8-6 10 2 4-8 9-6 11 3 3-8 8-7 11 1 5-20 2-34-13-36z"
      />
      {m <= -2 && (
        <path class="w-foam" d="M62 108q8-6 14-2 7-6 13-1M148 100q8-5 13 0 7-4 12 2M92 140q6-5 11-1" />
      )}
      {m >= 1 && <path class="w-spark" d="M88 101h7M132 98h9M116 126h6M160 122h7M96 136h5" />}
      {m >= 2 && (
        <g class="w-bird" transform="translate(64 92)">
          <path class="w-kingfisher" d="M0 0c1-7 9-9 13-4l9-2-8 5c0 6-5 9-10 8l-7 5 2-7c-1-1-1-3 1-5z" />
          <path class="w-breast" d="M4 5c4 1 7-1 8-5-3 0-7 1-8 5z" />
        </g>
      )}
      {m === 3 && (
        <>
          <ellipse class="w-pad" cx="126" cy="106" rx="8" ry="3" />
          <path class="w-lily" d="M120 104q6-9 12 0-6 3-12 0z" />
        </>
      )}
    </>
  );
}

/** The edge of it at the path: something looks out from between the trunks. */
function Wood({ m }: { m: number }) {
  const open = m <= -2 ? 3.4 : m === -1 ? 5 : m >= 2 ? 8.4 : 6.6;
  const tilt = m < 0 ? -m * 4 : 0;
  const mouth = m * 2.2;
  return (
    <>
      <path class="w-far" d="M-4 58c30-12 60-16 98-12 44 4 86-4 130 6v40H-4z" />
      {/* The dark inside, and what shows in it. */}
      <path class="w-inside" d="M8 62h204v64H8z" />
      {[82, 138].map((x, k) => (
        <g key={x} transform={`translate(${x} 88) rotate(${k === 0 ? tilt : -tilt})`}>
          <ellipse class="w-gap" rx="13" ry={open} />
          <circle
            class="w-pupil"
            cx={m >= 2 ? 0 : k === 0 ? 1.5 : -1.5}
            cy={m <= -1 ? 1 : 0}
            r={Math.min(4.6, open)}
          />
          <circle class="w-glint" cx={m >= 2 ? 1.6 : 2.6} cy={-1.6} r="1.2" />
          <path class="w-bough" d={`M-17 ${-open - 1}q17 ${-4 - (m >= 2 ? 3 : 0)} 34 0`} />
        </g>
      ))}
      <g class="w-trunks">
        <path d="M20 58l-3 70h11l-1-70zM48 58l-2 72h13l-3-72zM186 58l3 70h-11l1-70zM160 58l1 72h13l-3-72z" />
        <path d="M104 58c1 18-1 34-3 46-1 6 18 6 18 0-3-12-5-28-4-46z" />
      </g>
      {/* The way in, between its roots. */}
      <path class="w-way" d={`M92 140c2-8 5-14 8-18q10 ${-3 - mouth * 0.7} 20 0c3 4 6 10 8 18z`} />
      <path class="w-stroke mouth" d={`M84 ${119 - mouth * 0.7}q26 ${mouth * 1.7} 52 0`} />
      <path class="w-near" d="M-4 122c30-8 64-6 92-2l-6 22H-4zM226 122c-30-8-64-6-92-2l6 22h86z" />
      {/* The crowns come down over it like hair. */}
      <path
        class="w-crown"
        d="M-6 66c-6-16 4-28 16-28-1-15 18-22 28-13 5-15 28-18 36-5 9-12 32-12 39 1 9-11 31-9 37 4 12-9 29-2 29 12 13-2 24 6 22 18 12 2 16 14 11 24-8 6-18 4-22-2-5 9-20 9-25 0-7 8-21 7-26-2-7 9-22 8-27-1-7 9-23 9-29 0-7 9-22 9-28 0-6 9-21 9-26 0-7 7-28 6-35-8z"
      />
      <path
        class="w-leafed"
        d="M14 44c5-8 16-8 20-2M52 28c6-9 18-8 22 0M92 26c7-8 19-7 23 1M134 32c6-7 17-6 20 2M172 46c6-5 15-3 17 4M30 62c5-4 12-4 15 1M74 56c5-5 14-5 17 1M118 56c5-5 14-4 17 2M158 62c5-4 12-3 14 2"
      />
      <path
        class="w-fern"
        d="M40 132q-6-12-16-13M42 132q-1-13-8-19M44 132q6-12 14-14M178 132q6-12 16-13M176 132q1-13 8-19M174 132q-6-12-14-14"
      />
      {m <= -2 && (
        <path
          class="w-thorn"
          d="M58 134q22-20 52-13t52 13M70 126l-3-6M88 120l1-7M110 120l3-7M132 121l-2-7M150 127l4-6"
        />
      )}
      {m >= 2 && (
        <path class="w-pigeons" d="M58 18q5-6 9 0 5-6 9 0M150 14q4-5 8 0 4-5 8 0M30 30q3-4 6 0 3-4 6 0" />
      )}
      {m === 3 && (
        <g class="w-foxgloves">
          <path d="M62 136v-16M156 136v-18" />
          <path class="w-bell" d="M59 122h6v4h-6zM59 128h6v4h-6zM153 120h6v4h-6zM153 126h6v4h-6z" />
        </g>
      )}
    </>
  );
}

/** Asleep on its back above the pasture, as it has been since before anybody asked. Or with its face to the wall. */
function Hill({ m }: { m: number }) {
  const away = m <= -2;
  const mouth = m;
  return (
    <>
      <path class="w-far" d="M-4 84C24 66 52 70 78 76c30-10 66-12 92-2 20-6 40-4 58 4v30H-4z" />
      {away ? (
        // The back of its head, its shoulder up.
        <path
          class="w-body"
          d="M-4 112C14 96 34 76 60 70c20-4 34 4 42 14 8-18 30-28 50-22 24 8 34 30 46 42 10 8 20 10 30 12v26H-4z"
        />
      ) : (
        <path
          class="w-body"
          d={`M-4 116C16 100 36 92 54 91c9 0 15-2 20-7 4-6 13-7 16-1 2 3 4 1 5-2l${1.4} ${-1.6 + mouth * 0.3}c1-2 3-1 4-3 3-6 5-15 11-18 5-1 6 6 8 10 3 5 8 3 13-1 11-9 30-10 42 1 13 12 22 30 52 38v36H-4z`}
        />
      )}
      {/* Its hair is pines. */}
      <path
        class="w-pines"
        d={
          away
            ? 'M124 66l7-17 7 15 6-19 8 18 7-17 7 19 6-13 7 20 5-10 8 20c-22-14-46-20-68-16z'
            : 'M150 60l6-16 7 15 6-18 8 19 7-15 6 19 7-11 6 18 6-7 8 18c-22-6-44-20-67-22z'
        }
      />
      {!away && (
        <>
          {/* A closed lid, a brow, the corner of the mouth. */}
          <path
            class="w-stroke"
            d={m >= 2 ? 'M123 71q5-5 10-1' : m <= -1 ? 'M123 69q6 2 11-2' : 'M123 70q5 3 10-1'}
          />
          <path class="w-stroke" d={m <= -1 ? 'M121 61q8-1 13 2' : 'M121 60q8-6 14-3'} />
          <path class="w-stroke mouth" d={`M95 ${80}q5 ${1 + mouth * 1.5} 10 ${2 - mouth * 1.6}`} />
          {m >= 2 && <circle class="w-blush" cx="117" cy="83" r="6.4" />}
        </>
      )}
      <path class="w-mid" d="M-4 122c34-12 70-10 110-4 42 6 84 2 120-6v30H-4z" />
      <path
        class="w-fold"
        d="M8 110c18-8 36-10 54-8M70 104c16-3 34-2 50 3M136 102c18 4 36 6 58 6M150 92c12 2 24 6 34 12"
      />
      {/* What it is used for. */}
      {m >= 1 && (
        <g class="w-sheep">
          {(
            [
              [40, 116],
              [58, 121],
              [74, 114],
              [168, 117],
              [186, 121],
            ] as const
          )
            .slice(0, m === 1 ? 3 : 5)
            .map(([x, z]) => (
              <g key={x} transform={`translate(${x} ${z})`}>
                <path class="w-wool" d="M-5 0c-2-4 2-6 4-5 2-2 6-1 6 1 3 1 2 5-1 5h-7c-1 0-2 0-2-1z" />
                <path class="w-legs" d="M-2 1v3M3 1v3" />
                <circle class="w-face" cx="6" cy="-2.4" r="1.7" />
              </g>
            ))}
        </g>
      )}
      {m === 3 && (
        <g class="w-flag">
          <path class="w-trunk" d="M203 88V66" />
          <path class="w-pennon" d="M203 66l15 4-15 5z" />
        </g>
      )}
      {m <= -1 && <path class="w-scar" d="M168 98l10-5 12 5 3 12-14 5-12-6zM176 100l5 4M184 97l-2 8" />}
      {m === -3 && (
        <path class="w-stones" d="M44 122l5-4 6 3-2 5-7 1zM86 120l4-3 5 3-3 4zM120 124l5-4 5 4-4 4z" />
      )}
    </>
  );
}
