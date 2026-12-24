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

/**
 * Coming down out of the hills straight at you, as the masks of the old rivers do on the bridges they run
 * under: a boulder in midstream for a nose, two still pools, sedge for brows, and the current parting round
 * the stone and going on down as a beard.
 */
function River({ m }: { m: number }) {
  // How far open the pools are, how the sedge leans over them, and which way the white water curls.
  const open = m === -3 ? 4.4 : m === -2 ? 5.4 : m === -1 ? 7 : m >= 2 ? 9.4 : 8.4;
  const under = m >= 2 ? 1.6 : m <= -2 ? 5 : 6;
  const lean = m < 0 ? -m * 6 : m >= 2 ? -5 : 0;
  const curl = m * 3;
  return (
    <>
      <path class="w-far" d="M-4 60C20 42 52 40 82 51c10 4 18 5 28 5s18-1 28-5c30-11 60-9 92 8v40H-4z" />
      <path class="w-mid" d="M-4 72c30-9 66-13 100-11h28c34-2 70 2 106 11v76H-4z" />
      <path
        class="w-water"
        d="M104 57c-3 7-20 9-32 17-15 10-22 23-20 37 2 13-7 23-13 35h142c-6-12-15-22-13-35 2-14-5-27-20-37-12-8-29-10-32-17z"
      />
      {/* The pools, each with a piece of sky in it. */}
      {[86, 134].map((x, k) => {
        const s = k === 0 ? 1 : -1;
        return (
          <g key={x} transform={`translate(${x} 88) scale(${s} 1)`}>
            <path
              class="w-pool"
              d={`M-17 1c5 ${-open} 27 ${-open - 2} 34 1-5 ${under} -28 ${under + 1.5}-34-1z`}
            />
            {m > -3 && (
              <>
                <circle
                  class="w-moon"
                  cx={m <= -1 ? 3 : 1}
                  cy={m >= 2 ? -2.2 : -1.2}
                  r={m <= -1 ? 1.9 : 2.7}
                />
                <path class="w-ripple" d={`M-5 ${m >= 2 ? -1.6 : -0.6}h11`} />
              </>
            )}
            <path class="w-current" d={`M-20 ${-1}c5 ${-open - 3} 31 ${-open - 5} 38 0`} />
            <path class="w-current thin" d={`M-15 ${under + 2}c8 4 20 4 27 0`} />
            <g transform={`translate(-1 -9) rotate(${lean})`}>
              <path
                class="w-tuft"
                d="M-20 4c-1-6 1-9 4-11-1 4 0 6 2 7 0-6 2-10 6-12-1 5 0 8 1 10 1-6 4-10 8-11-2 5-1 8 0 10 2-5 5-8 9-8-3 4-3 7-2 9 3-4 6-5 10-4-5 4-8 9-14 11-8 2-16 2-24-1z"
              />
            </g>
          </g>
        );
      })}
      {/* The beard: white water below the stone, and the long current out of it. */}
      <path
        class="w-beard"
        d={`M110 105c-9-3-22 ${-1 - curl * 0.2}-36 ${7 - curl}-9 10-18 24-23 42h118c-5-18-14-32-23-42-14 ${-8 + curl}-27 ${-10 + curl * 0.8}-36 ${-7 + curl}z`}
      />
      <path class="w-pool" d={`M99 ${113 - m * 0.4}q11 ${2 + m * 1.3} 22 0-11 ${m >= 1 ? 7 + m : 4}-22 0z`} />
      <path
        class="w-current down"
        d="M84 114c-6 8-12 18-14 30M94 121c-4 7-7 14-8 23M103 124c-2 7-3 13-3 20M117 124c2 7 3 13 3 20M126 121c4 7 7 14 8 23M136 114c6 8 12 18 14 30M75 118c-6 7-11 16-13 26M145 118c6 7 11 16 13 26M110 126v18"
      />
      <path
        class="w-current"
        d={`M107 103c-10-1-22 1-32 ${9 - curl}q-4 ${3 - curl * 0.4}-8 ${1 - curl * 0.7}M113 103c10-1 22 1 32 ${9 - curl}q4 ${3 - curl * 0.4} 8 ${1 - curl * 0.7}`}
      />
      <path
        class="w-current thin"
        d={`M104 107c-8 0-17 2-24 ${8 - curl * 0.8}M116 107c8 0 17 2 24 ${8 - curl * 0.8}`}
      />
      {/* The stone it parts round. */}
      <path class="w-rock" d="M106 82c0-9 1-17 5-17s5 8 5 17c1 6 5 10 5 15-1 8-20 9-22 1-1-6 6-10 7-16z" />
      <path class="w-rockshade" d="M112 68c2 4 2 10 2 15 1 6 5 9 4 14-1 4-6 6-10 6 5-9 5-24 4-35z" />
      <path class="w-foam" d="M97 101q6 5 12 2 8 4 15-2" />
      {/* Its banks, and what grows down them. */}
      <path class="w-near" d="M-4 90c22-6 40-2 48 10 7 11 2 21-3 30-4 6-7 11-8 16H-4z" />
      <path class="w-near" d="M224 90c-22-6-40-2-48 10-7 11-2 21 3 30 4 6 7 11 8 16h37z" />
      <path
        class="w-reed"
        d="M40 112l-5-30M46 116l-1-34M34 108l-9-26M50 122l4-26M180 112l5-30M174 116l1-34M186 108l9-26"
      />
      <path
        class="w-reedhead"
        d="M35 82l-1-7M45 82l0-8M25 82l-2.4-6.6M54 96l1.2-6.6M185 82l1-7M175 82l0-8M195 82l2.4-6.6"
      />
      <path class="w-trunk" d="M203 106c-3-18-3-30 1-44" />
      <path
        class="w-willow"
        d="M203 56c-17-6-29 5-31 24-1 6 0 11 0 14 3-6 6-5 7 0 3-8 7-8 9 0 3-9 7-8 9 1 3-9 7-8 9 0 3-7 7-6 8 1 2-6 5-5 6 0 3-22-2-36-17-40z"
      />
      {m <= -2 && (
        <path
          class="w-foam"
          d="M58 104q7-6 12-1 6-6 12 0M138 103q7-6 12 0 6-5 12 1M62 126q6-5 11 0M148 126q6-5 11 0"
        />
      )}
      {m === -3 && <path class="w-trunk wreck" d="M60 116l34 9M72 119l-4-8M82 122l5-9" />}
      {m >= 1 && <path class="w-spark" d="M70 100h6M144 100h6M88 132h6M126 134h6M106 138h8" />}
      {m >= 2 && (
        <g transform="translate(107 56) scale(.86)">
          <path class="w-kingfisher" d="M0 0c1-7 9-9 13-4l9-2-8 5c0 6-5 9-10 8l-7 5 2-7c-1-1-1-3 1-5z" />
          <path class="w-breast" d="M4 5c4 1 7-1 8-5-3 0-7 1-8 5z" />
        </g>
      )}
      {m === 3 &&
        [
          [68, 128],
          [152, 130],
        ].map(([x, z]) => (
          <g key={x} transform={`translate(${x} ${z})`}>
            <ellipse class="w-pad" cx="3" cy="2" rx="8" ry="2.6" />
            <path class="w-lily" d="M-3 1q6-9 12 0-6 3-12 0z" />
          </g>
        ))}
    </>
  );
}

/** The oak the rest of the wood stands behind. Four hundred winters have been at its bark, and it is not hard to see what they were after. */
function Wood({ m }: { m: number }) {
  const open = m === -3 ? 2.2 : m === -2 ? 3 : m === -1 ? 4.2 : m >= 2 ? 6 : 5.4;
  // A gladness gets into the under lids first.
  const under = m >= 2 ? -0.6 : m === 1 ? 1.8 : 3.4;
  const frown = m < 0 ? -m * 2 : 0;
  const lift = m >= 2 ? 2.4 : m === 1 ? 1 : 0;
  return (
    <>
      <path class="w-far" d="M-4 54c30-12 60-16 98-12 44 4 86-4 134 6v40H-4z" />
      <path class="w-inside" d="M-4 58h232v72H-4z" />
      <g class="w-trunks">
        <path d="M22 50l-3 82h11l-1-82zM48 54l-2 76h9l-2-76zM196 50l4 82h-12l1-82zM168 54l2 76h-9l2-76z" />
      </g>
      <path class="w-near" d="M-4 122c40-9 188-9 232 0v24H-4z" />
      {/* The way round it, which it takes kindly. */}
      <path class="w-way" d="M-4 141c30 1 52-3 64-11l8 4c-8 7-20 12-30 14H-4z" />
      <path
        class="w-oak"
        d="M80 48c3 17 0 31-4 43-3 10-3 19-11 27-5 5-14 8-23 10 10 3 21 1 28-3-1 6-4 11-8 15h25c2-5 4-8 8-11 3 4 5 7 6 11h16c1-4 3-7 6-11 4 3 6 6 8 11h25c-4-4-7-9-8-15 7 4 18 6 28 3-9-2-18-5-23-10-8-8-8-17-11-27-4-12-7-26-4-43z"
      />
      <path
        class="w-oakshade"
        d="M128 48c2 18 5 32 8 45 3 11 1 22 8 33 3 6 6 10 10 14h-17c-3-9-8-17-7-30 1-20-3-42-6-62z"
      />
      <path
        class="w-grain"
        d="M85 54c2 12 1 20-1 28M91 52c1 8 0 14-1 18M83 98c-2 9-5 17-10 23M88 102c-1 10-5 19-10 26M137 96c2 10 5 18 11 24M132 104c1 9 4 17 9 24M108 52c1 6 0 10 0 14M120 52c1 7 1 12 2 17M128 54c2 9 3 15 5 22M100 122c-1 6-3 11-6 15M122 122c1 6 3 11 6 15M111 124c0 5 0 9-1 14"
      />
      {/* What the bark has closed over, or not quite. */}
      {[96, 126].map((x, k) => {
        const s = k === 0 ? 1 : -1;
        return (
          <g key={x} transform={`translate(${x} ${82 + k}) scale(${s} 1)`}>
            <ellipse class="w-burr" cy="0.6" rx="11.4" ry="8.4" />
            <path
              class="w-hollow"
              d={`M-7.8 .8c3.4 ${-open * 1.2} 11 ${-open * 1.2} 15.4 0-3.6 ${under}-11.6 ${under}-15.4 0z`}
            />
            {m > -3 && <circle class="w-glint" cx={s * 1.2 + 0.6} cy={-open * 0.32} r="1.25" />}
            <path
              class="w-grain fold"
              d={`M-9.6 ${-0.2}c4 ${-open - 2.4} 14.6 ${-open - 3} 19 ${frown * 0.5}`}
            />
            <path class="w-grain" d={`M-7.6 ${4.6}c4 ${m >= 2 ? 2 : 3.4} 11 ${m >= 2 ? 2 : 3.4} 15 -.6`} />
            <path
              class="w-brow"
              d={`M-13 ${-7 - lift * 0.5}c6 ${-5 - lift} 18 ${-5 - lift} 25 ${frown * 1.5 - lift * 0.4}`}
            />
          </g>
        );
      })}
      <path class="w-oakshade" d="M112 78c0 8-2 14-6 20 0 4 4 6 8 5 4 0 7-2 7-5-5-5-6-12-6-20z" />
      <path class="w-grain fold" d="M110 77c0 8-2 14-6 20 0 5 5 6 9 4 4 2 8 0 8-3" />
      <path
        class="w-hollow"
        d={`M95 ${111 - m * 0.7}q16 ${m * 2 + 1.6} 33 ${0.4}-16 ${m * 2.1 + (m >= 1 ? 5.4 : 3.6)}-33 ${-0.4}z`}
      />
      <path class="w-grain fold" d={`M93 ${110.4 - m}q18 ${m * 2.4 + 8} 37 .4`} />
      {/* A bracket for an ear, and moss on the weather side. */}
      <path class="w-bracket" d="M141 90c7-3 12 0 11 4-4 2-8 2-11 1zM143 98c5-2 9 0 8 3-3 1-6 1-8 0z" />
      <path class="w-moss" d="M77 90c4 3 5 9 2 15-2 6-6 11-11 14 7-10 8-20 9-29z" />
      {/* Its boughs, and the crown down over its brow. */}
      <path
        class="w-oak"
        d="M84 60C66 60 46 52 34 38l6-5c12 12 28 17 46 16zM136 60c18 0 38-8 50-22l-6-5c-12 12-28 17-46 16z"
      />
      <path
        class="w-crown"
        d="M-6 58c-6-14 4-26 16-26-1-14 18-21 28-12 5-15 28-18 36-5 9-12 32-12 39 1 9-11 31-9 37 4 12-9 29-2 29 12 13-2 24 6 22 18 12 2 16 12 11 20-8 6-18 4-22-2-5 9-20 9-25 0-7 7-20 5-25-3-6 6-16 6-22 1-5 5-15 5-20 0-6 5-17 5-22-1-5 8-18 10-25 3-5 9-20 9-25 0-7 7-28 5-32-10z"
      />
      <path
        class="w-leafed"
        d="M14 40c5-8 16-8 20-2M52 26c6-9 18-8 22 0M92 24c7-8 19-7 23 1M134 30c6-7 17-6 20 2M172 42c6-5 15-3 17 4M30 56c5-4 12-4 15 1M74 48c5-5 14-5 17 1M118 48c5-5 14-4 17 2M160 56c5-4 12-3 14 2"
      />
      <path
        class="w-fern"
        d="M38 134q-6-12-16-13M40 134q-1-13-8-19M42 134q6-12 14-14M184 134q6-12 16-13M182 134q1-13 8-19M180 134q-6-12-14-14"
      />
      {/* What it holds against anybody: the ones that were beside it. */}
      {m <= -1 && (
        <g class="w-stump">
          {[
            [60, 128],
            [170, 126],
            [28, 122],
          ]
            .slice(0, -m)
            .map(([x, z]) => (
              <g key={x} transform={`translate(${x} ${z})`}>
                <path d="M-7 0l-1 9c4 2 12 2 16 0l-1-9z" />
                <ellipse class="w-cut" rx="7" ry="2.6" />
                <path class="w-grain" d="M-3 .2c1-1.4 5-1.4 6 0" />
              </g>
            ))}
        </g>
      )}
      {m <= -2 && (
        <path
          class="w-thorn"
          d="M66 138q22-20 46-11t48 11M80 129l-3-6M96 124l1-7M116 125l3-7M134 128l-2-7M148 133l4-6"
        />
      )}
      {m >= 1 && (
        <g transform="translate(142 84) scale(.6)">
          <path class="w-wren" d="M0 0c1-7 9-9 13-4l6-1-5 4c0 6-5 9-10 8l-3 1-3-9z" />
          <path class="w-legs" d="M6 8v5M10 7v5" />
        </g>
      )}
      {m >= 2 && <path class="w-pigeons" d="M58 10q5-6 9 0 5-6 9 0M150 8q4-5 8 0 4-5 8 0" />}
      {m === 3 && (
        <g class="w-foxgloves">
          <path d="M56 140v-18M168 140v-20" />
          <path class="w-bell" d="M53 124h6v4h-6zM53 130h6v4h-6zM165 122h6v4h-6zM165 128h6v4h-6z" />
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
          {/* It lies on its back, so a closed lid runs down from the skyline, and so does the corner of the mouth. */}
          <path
            class="w-stroke"
            d={
              m >= 2
                ? 'M124 72q6 3 4 10M129 79l4 1M127 83l3 3'
                : m <= -1
                  ? 'M125 72q-1 6 3 10M125 81l-3 2'
                  : 'M124 72q-3 6 1 10M123 80l-3 2M126 83l-2 3'
            }
          />
          <path
            class="w-stroke"
            d={m <= -1 ? 'M131 70q-3 5-1 10' : m >= 2 ? 'M136 69q4 6 1 12' : 'M134 70q1 6 0 11'}
          />
          <path
            class="w-stroke mouth"
            d={`M95 82q${1 + m * 0.5} 4 ${2.4 + m * 2} ${7 - Math.abs(m) * 0.8}`}
          />
          <path class="w-stroke" d="M151 85c7-2 10 5 6 9-2 3-6 3-6 0M153 89q3 0 2 3" />
          {m >= 2 && <circle class="w-blush" cx="116" cy="86" r="6.4" />}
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
