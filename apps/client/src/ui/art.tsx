// Small paintings for the season pages: a scene per season for the almanac's headers, the weather for
// the top bar and the forecast, a drawing per kind of creature for the Field Guide, a compass arrow for a
// coming raid, wax seals and stars. Plain SVG in the interface's paints and ink.
import type { RaidSide, WeatherKind } from '@qoti/sim';

const INK = 'var(--ink-line)';

/** A cottage standing on (x, y): its roof in one of the paints, or under snow. */
function Cottage({ x, y, scale = 1, roof }: { x: number; y: number; scale?: number; roof: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path class="inked of-bark" d="M7-33h6v11H7z" />
      <path class="inked of-cream" d="M-16 0v-16h32V0z" />
      <path class={`inked of-${roof}`} d="M-20-14.5-11-29h22l9 14.5z" />
      <path class="inked of-wood" d="M-3.5 0v-9.5h7V0z" />
      <path class="inked of-gold" d="M-12-11.5h5.4v5.4H-12zM6.6-11.5H12v5.4H6.6z" />
    </g>
  );
}

/** A round tree on (x, y), its crown in a paint. */
function RoundTree({ x, y, r, crown }: { x: number; y: number; r: number; crown: string }) {
  return (
    <g>
      <path class="inked of-bark" d={`M${x - 1.6} ${y}v${-r * 1.1}h3.2V${y}z`} />
      <path
        class={`inked of-${crown}`}
        d={`M${x - r} ${y - r * 1.5}a${r * 0.62} ${r * 0.62} 0 0 1 ${r * 0.5}-${r * 0.86}a${r * 0.62} ${r * 0.62} 0 0 1 ${r}-0${r > 9 ? '.4' : ''}a${r * 0.62} ${r * 0.62} 0 0 1 ${r * 0.5} ${r * 0.9}a${r * 0.6} ${r * 0.6} 0 0 1-${r * 0.5} ${r * 0.9}h-${r}a${r * 0.6} ${r * 0.6} 0 0 1-${r * 0.5}-${r * 0.94}z`}
      />
    </g>
  );
}

/** A sheaf of corn on (x, y). */
function Sheaf({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path class="inked of-gold" d="M-7 0-3.6-9-8-19q8-5 16 0L3.6-9 7 0z" />
      <path class="inked of-red" d="M-4.6-11h9.2v3.6h-9.2z" />
    </g>
  );
}

/** The season as a small painted scene, a strip of the valley: the head of its card and its fair's poster. */
export function SeasonVignette({ season, class: cls }: { season: number; class?: string }) {
  return (
    <svg
      class={`season-vignette pictogram s${season} ${cls ?? ''}`}
      viewBox="0 0 330 96"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <path class="v-sky" d="M0 0h330v96H0z" />
      {season < 3 && (
        <circle
          class={`inked ${season === 1 ? 'of-gold' : 'of-straw'}`}
          cx={season === 2 ? 60 : 268}
          cy={season === 2 ? 40 : 24}
          r={season === 1 ? 15 : 12}
        />
      )}
      <path class="v-far" d="M0 62Q46 40 96 58T190 52t86 2 54-6v48H0z" />
      <path class="v-near" d="M0 78q60-16 128-6t118-2 84-2v28H0z" />
      {season === 0 && (
        <>
          <path class="inked of-white" d="M92 26a8 8 0 0 1 1-15.8 11 11 0 0 1 20.6-2A9 9 0 0 1 116 26z" />
          <Cottage x={166} y={76} roof="red" />
          <RoundTree x={118} y={80} r={13} crown="rose" />
          <RoundTree x={214} y={77} r={15} crown="rose" />
          <RoundTree x={240} y={82} r={10} crown="leaf" />
          <RoundTree x={58} y={84} r={11} crown="rose" />
          <path class="line" d="M30 24q4-5 8 0 4-5 8 0M56 34q3-4 6 0 3-4 6 0" />
          <path class="line" d="M84 92v-7M94 93v-6M274 90v-7M284 92v-7M296 90v-6" />
          <path class="inked of-red" d="M81 85v-4l3 2 3-2v4q-3 3-6 0zM271 83v-4l3 2 3-2v4q-3 3-6 0z" />
          <path class="inked of-gold" d="M91 87v-4l3 2 3-2v4q-3 3-6 0zM293 84v-4l3 2 3-2v4q-3 3-6 0z" />
          <path class="inked of-plum" d="M281 85v-4l3 2 3-2v4q-3 3-6 0z" />
        </>
      )}
      {season === 1 && (
        <>
          <Cottage x={96} y={78} roof="river" />
          <RoundTree x={58} y={82} r={14} crown="leaf" />
          <RoundTree x={300} y={82} r={15} crown="moss" />
          <path class="inked of-wood" d="M140 84h3V44h-3zM240 84h3V44h-3z" />
          <path class="line" d="M141.5 46q50 24 100 0" />
          {[156, 174, 192, 210, 228].map((x, i) => (
            <g key={x}>
              <path class="line" d={`M${x} ${[52, 56.5, 58, 56.5, 52][i]}v4`} />
              <path
                class={`inked of-${['red', 'gold', 'sky', 'gold', 'red'][i]}`}
                d={`M${x - 4.4} ${[62, 66.5, 68, 66.5, 62][i]}a4.4 5.4 0 1 0 8.8 0 4.4 5.4 0 1 0-8.8 0z`}
              />
            </g>
          ))}
          <path class="line" d="M24 26q4-5 8 0 4-5 8 0" />
        </>
      )}
      {season === 2 && (
        <>
          <Cottage x={226} y={76} roof="wood" />
          <RoundTree x={180} y={80} r={14} crown="coral" />
          <RoundTree x={270} y={79} r={12} crown="gold" />
          <RoundTree x={296} y={83} r={9} crown="red" />
          <Sheaf x={96} y={90} />
          <Sheaf x={122} y={85} />
          <Sheaf x={146} y={91} />
          <path class="line" d="M96 18l6 4 6-4M112 24l6 4 6-4M80 24l6 4 6-4M128 31l6 4 6-4M64 31l6 4 6-4" />
          <path
            class="inked of-coral"
            d="M30 92a6 5.4 0 1 0 12 0 6 5.4 0 1 0-12 0zM44 94a4.6 4.2 0 1 0 9.2 0 4.6 4.2 0 1 0-9.2 0z"
          />
        </>
      )}
      {season === 3 && (
        <>
          <path class="inked of-moss" d="M62 82l9-30 9 30zM250 80l11-36 11 36zM280 84l8-26 8 26z" />
          <path
            class="v-snow"
            d="M67 65l4-13 4 13q-4 3-8 0zM256 60l5-16 5 16q-5 4-10 0zM284 70l4-12 4 12q-4 3-8 0z"
          />
          <Cottage x={166} y={78} scale={1.15} roof="white" />
          <path class="brush of-stone" d="M178 38q-5-6 1-11t0-11" />
          <path class="line" d="M116 82V56M116 68l-7-8M116 64l7-9M212 80V60M212 70l6-7" />
          <path
            class="inked of-white"
            d="M92 90a8 8 0 1 0 16 0 8 8 0 1 0-16 0zM95 78a5.4 5.4 0 1 0 10.8 0 5.4 5.4 0 1 0-10.8 0z"
          />
          <path class="inked of-red" d="M95 82.4h10.8v2.6H95z" />
          {[
            [24, 18],
            [46, 40],
            [92, 26],
            [134, 14],
            [206, 24],
            [236, 14],
            [300, 34],
            [318, 14],
            [18, 58],
          ].map(([x, y]) => (
            <circle key={x} class="v-flake" cx={x} cy={y} r="2.4" />
          ))}
        </>
      )}
    </svg>
  );
}

/** The weather as a small painting: a gold sun, a white cloud, sky blue rain (topbarSeason.css). */
export function WeatherGlyph({ kind, class: cls }: { kind: WeatherKind; class?: string }) {
  const cloud = (dark = false) => (
    <path
      d="M6.4 16.6a4.3 4.3 0 0 1-.3-8.6 5.6 5.6 0 0 1 10.5-1.5 4.6 4.6 0 0 1 1.2 10.1z"
      class={`w-cloud ${dark ? 'dark' : ''}`}
    />
  );
  const flake = (x: number, y: number) => <circle key={`${x},${y}`} cx={x} cy={y} r="1.5" class="w-flake" />;
  return (
    <svg class={`weather-glyph w-${kind} ${cls ?? ''}`} viewBox="0 0 24 24" aria-hidden="true">
      {kind === 'clear' && (
        <>
          <path
            d="M12 1.8v2.6M12 19.6v2.6M1.8 12h2.6M19.6 12h2.6M4.8 4.8l1.8 1.8M17.4 17.4l1.8 1.8M4.8 19.2l1.8-1.8M17.4 6.6l1.8-1.8"
            class="w-ray"
          />
          <circle cx="12" cy="12" r="5.2" class="w-sun" />
        </>
      )}
      {kind === 'cloudy' && (
        <>
          <circle cx="16.6" cy="7.6" r="4.6" class="w-sun" />
          <g transform="translate(-1.2 3)">{cloud()}</g>
        </>
      )}
      {kind === 'rain' && (
        <>
          <path d="M8 18.6l-1.3 3.2M12.6 18.6l-1.3 3.2M17.2 18.6l-1.3 3.2" class="w-drop" />
          {cloud(true)}
        </>
      )}
      {kind === 'storm' && (
        <>
          {cloud(true)}
          <path d="M13.4 12.4l-4.6 6h3l-1.4 4.4 5.2-6.4h-3l1.6-4z" class="w-bolt" />
        </>
      )}
      {kind === 'fog' && <path d="M5 6.6h12M3 11h18M6 15.4h14M4 19.8h11" class="w-mist" />}
      {kind === 'snow' && (
        <>
          {cloud()}
          {[
            [7.6, 19.6],
            [12, 21.6],
            [16.4, 19.6],
          ].map(([x, y]) => flake(x!, y!))}
        </>
      )}
      {kind === 'heat' && (
        <>
          <circle cx="12" cy="8.6" r="5.4" class="w-sun" />
          <path d="M4 17.4q2-1.8 4 0t4 0 4 0 4 0M4 21.4q2-1.8 4 0t4 0 4 0 4 0" class="w-line" />
        </>
      )}
    </svg>
  );
}

/** The paint a creature is known by, where its kind's own would be wrong (a mallard is not a robin). */
const PLUMAGE: Record<string, string> = {
  'blue-tit': 'river',
  'common-blue': 'river',
  'common-toad': 'wood',
  dragonfly: 'leaf',
  'elephant-hawk-moth': 'rose',
  'garden-snail': 'wood',
  goldfinch: 'gold',
  'great-spotted-woodpecker': 'red',
  'grey-heron': 'stone',
  kingfisher: 'river',
  ladybird: 'red',
  mallard: 'moss',
  'mute-swan': 'white',
  'peacock-butterfly': 'red',
  perch: 'leaf',
  pipistrelle: 'bark',
  robin: 'red',
  'smooth-newt': 'moss',
  'song-thrush': 'wood',
  'stag-beetle': 'bark',
  swallow: 'night',
  'tawny-owl': 'bark',
};

/** A creature for a Field Guide page, by kind (C5C's content names the species), in its own colors. */
export function CreatureArt({ kind, species, seed = 0 }: { kind: string; species?: string; seed?: number }) {
  const tilt = (seed % 7) - 3;
  const paint = PLUMAGE[species ?? ''];
  return (
    <svg
      class={`creature-art k-${kind || 'bird'}`}
      style={paint ? { '--plumage': `var(--paint-${paint})` } : undefined}
      viewBox="0 0 120 90"
      aria-hidden="true"
    >
      <g
        transform={`rotate(${tilt} 60 45)`}
        fill="none"
        stroke={INK}
        stroke-width="1.5"
        stroke-linecap="round"
      >
        {(kind === 'bird' || !kind) && (
          <>
            <path
              d="M30 52 q10 -24 36 -18 q14 3 22 -6 q-2 12 -12 16 q-4 18 -26 18 q-12 0 -20 -10z"
              class="c-fill"
            />
            <circle cx="78" cy="34" r="1.8" fill={INK} />
            <path d="M86 32 l8 2 l-8 2" />
            <path d="M40 54 q-12 6 -18 2 q8 -2 10 -8" />
            <path d="M56 68 v8 M64 68 v8 M52 76 h8 M60 76 h8" />
            <path d="M42 46 q12 -6 22 0" />
          </>
        )}
        {kind === 'insect' && (
          <>
            <ellipse cx="60" cy="48" rx="8" ry="16" class="c-fill" />
            <path d="M52 40 q-30 -20 -28 6 q2 16 28 2 M68 40 q30 -20 28 6 q-2 16 -28 2" class="c-wing" />
            <path d="M56 32 q-4 -10 -10 -12 M64 32 q4 -10 10 -12" />
            <path d="M54 50 h12 M54 56 h12" />
          </>
        )}
        {kind === 'amphibian' && (
          <>
            <path d="M34 56 q0 -20 26 -22 q26 2 26 22 q-26 10 -52 0z" class="c-fill" />
            <circle cx="50" cy="36" r="5" class="c-fill" />
            <circle cx="70" cy="36" r="5" class="c-fill" />
            <path d="M34 56 q-10 6 -12 14 M86 56 q10 6 12 14 M44 60 q2 6 6 8 M76 60 q-2 6 -6 8" />
          </>
        )}
        {kind === 'fish' && (
          <>
            <path d="M24 46 q24 -22 56 0 q-32 22 -56 0z" class="c-fill" />
            <path d="M80 46 l16 -12 v24z" />
            <circle cx="36" cy="44" r="1.8" fill={INK} />
            <path d="M48 38 q6 8 0 16" />
          </>
        )}
        {kind === 'mammal' && (
          <>
            <path d="M28 60 q0 -24 30 -24 q24 0 30 16 q8 0 10 8 q-30 10 -70 0z" class="c-fill" />
            <path d="M84 44 l4 -10 l4 10" />
            <circle cx="92" cy="50" r="1.6" fill={INK} />
            <path d="M28 58 q-14 -4 -16 -16" />
          </>
        )}
      </g>
    </svg>
  );
}

/** An arrow at the edge of the map pointing the way a raid will come. */
export function CompassArrow({ side }: { side: RaidSide }) {
  const rot = { n: 0, e: 90, s: 180, w: 270 }[side];
  return (
    <svg class="compass" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="17" fill="var(--paper-light)" stroke={INK} stroke-width="1.4" />
      <g transform={`rotate(${rot} 20 20)`}>
        <path d="M20 6 L26 22 L20 19 L14 22Z" fill="var(--ochre)" stroke={INK} stroke-width="1.2" />
        <path d="M20 34 L24 24 L20 25 L16 24Z" fill="none" stroke={INK} stroke-width="1" />
      </g>
      <text x="20" y="5.5" text-anchor="middle" font-size="5" fill={INK}>
        N
      </text>
    </svg>
  );
}

/** A wax seal: pressed on a passed trial, left blank on one still to come. */
export function Seal({ pressed, label }: { pressed: boolean; label?: string }) {
  return (
    <svg class={`seal ${pressed ? 'pressed' : 'blank'}`} viewBox="0 0 60 60" role="img" aria-label={label}>
      <path
        d="M30 4 l6 5 l8 -1 l3 7 l7 3 l-1 8 l5 6 l-5 6 l1 8 l-7 3 l-3 7 l-8 -1 l-6 5 l-6 -5 l-8 1 l-3 -7 l-7 -3 l1 -8 l-5 -6 l5 -6 l-1 -8 l7 -3 l3 -7 l8 1z"
        class="seal-wax"
        stroke={INK}
        stroke-width="1.2"
      />
      <circle cx="30" cy="30" r="14" fill="none" stroke={INK} stroke-width="1" class="seal-ring" />
      {pressed && (
        <path d="M22 30 l6 6 l11 -12" fill="none" stroke={INK} stroke-width="2.4" stroke-linecap="round" />
      )}
    </svg>
  );
}

const FLAGS = ['red', 'gold', 'leaf', 'river', 'plum', 'white'];

/** A string of bunting across the head of a card, swaying a little (styles/rankUp.css). */
export function Bunting() {
  return (
    <svg class="bunting" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 6 Q150 30 300 6" fill="none" stroke={INK} stroke-width="1.4" />
      {Array.from({ length: 11 }, (_, i) => {
        const x = 14 + i * 27;
        const y = 6 + 24 * (1 - ((x - 150) / 150) ** 2) * 0.5;
        return (
          <path
            key={i}
            class="flag"
            style={{ animationDelay: `${(i % 4) * 0.35}s` }}
            d={`M${x - 9} ${y} L${x + 9} ${y} L${x} ${y + 16} Z`}
            fill={`var(--paint-${FLAGS[i % FLAGS.length]})`}
            stroke={INK}
            stroke-width="1"
          />
        );
      })}
    </svg>
  );
}

/** Up to five stars, filled to `n`. */
export function Stars({ n, of = 5, testid }: { n: number; of?: number; testid?: string }) {
  return (
    <span class="stars" aria-label={`${n} of ${of} stars`} data-testid={testid} data-stars={n}>
      {Array.from({ length: of }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" class={i < n ? 'on' : 'off'} aria-hidden="true">
          <path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" />
        </svg>
      ))}
    </span>
  );
}
