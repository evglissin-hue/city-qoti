// The small things people leave where something happened, painted for the page that tells of it (the place
// card, the question before one is lost, the map's margin). Each hangs by its top middle, since on the page
// they hang from a string; the models that stand on the place are `packages/art/src/kits/keepsakes.ts`.
// Flat paints inside an ink line, as every other picture in the interface (styles/pictograms.css).
import type { KeepsakeShape } from '@qoti/content';
import type { JSX } from 'preact';

/** Two letters cut in the wood with a heart between, or a heart alone when they do not both live here now. */
function Initials({ letters }: { letters?: string }) {
  const [a, b] = letters?.split(' ') ?? [];
  return (
    <g transform="rotate(-3 32 32)">
      <path class="fine" d="M20 15 32 3l12 12" />
      <path class="inked of-wood" d="M5 15.5c18-1.4 36-1.4 54 0l-.8 33c-17.6 1.3-35 1.3-52.4 0z" />
      <path
        class="grain"
        d="M7 23c14-1.4 30 1 50-.4M7 42.6c18 1.2 30-1 50 .4M9 32.4c4-.4 5 0 8 0M48 31c3 .3 5 0 8 .2"
      />
      <circle class="flat of-bark" cx="10.6" cy="19" r="1.3" />
      <circle class="flat of-bark" cx="53.4" cy="45" r="1.3" />
      {a && b ? (
        <>
          <text class="cut-letters" x="17.4" y="39.6">
            {a}
          </text>
          <path
            class="cut"
            d="M32 38.6c-4.4-3-7.2-5.6-6.8-8.6.4-2.6 4-3 6.8.2 2.8-3.2 6.4-2.8 6.8-.2.4 3-2.4 5.6-6.8 8.6z"
          />
          <text class="cut-letters" x="46.6" y="39.6">
            {b}
          </text>
        </>
      ) : (
        <path
          class="cut"
          d="M32 45C23.6 39.4 17.4 34 18 28c.6-5 7.8-6.2 14-.2 6.2-6 13.4-4.8 14 .2.6 6-5.6 11.4-14 17z"
        />
      )}
    </g>
  );
}

const SHAPES: Record<Exclude<KeepsakeShape, 'initials'>, JSX.Element> = {
  braid: (
    <>
      <path class="fine" d="M32 2v9" />
      <path class="rim" d="M32 11c13 0 21 8 21 18.6C53 41 44 48 32 48s-21-7-21-18.4C11 19 19 11 32 11z" />
      <path
        class="strand of-red"
        d="M32 11c13 0 21 8 21 18.6C53 41 44 48 32 48s-21-7-21-18.4C11 19 19 11 32 11z"
      />
      <path
        class="strand of-straw plait"
        d="M32 11c13 0 21 8 21 18.6C53 41 44 48 32 48s-21-7-21-18.4C11 19 19 11 32 11z"
      />
      <circle class="inked of-river" cx="32" cy="48" r="4.6" />
      <path class="inked of-red" d="M29.4 52 26 62.4l4.6-1 1.6 1.2 1.8-1.2 4.4 1L34.8 52z" />
      <path class="fine" d="M30.8 55l-1.4 6M33.4 55l1.6 6" />
    </>
  ),
  cap: (
    <>
      <path class="inked of-bark" d="M26.6 3.4h10.8v10H26.6z" />
      <circle class="inked of-wood" cx="32" cy="14" r="4.4" />
      <path class="inked of-slate" d="M9 40C7 27 17 16.4 32 16.4S57 26 56 39.4c-6 4-40 5-47 .6z" />
      <path class="fine" d="M32 17c-7 5-10 13-10.4 24.6M32 17c7.4 5 10.6 13 11 24.4" />
      <path
        class="flat of-stone"
        d="M13.4 33c1.8-7 6-11.4 11-13.6-4 5.6-5.4 11-5.8 17.6-2.4-.6-4.2-1.6-5.2-4z"
      />
      <path
        class="inked of-night"
        d="M5.4 43.4C14 37 41 35.6 57.8 39.4c3 6-1 9.4-7 9.8-18 1-34 3.6-43.4 1.4-3.2-.8-4-4.6-2-7.2z"
      />
      <path class="wash" d="M10 44c10-3.4 28-4.4 41-2.6" />
      <circle class="inked of-slate" cx="32" cy="17.4" r="2.2" />
    </>
  ),
  chalk: (
    <g transform="rotate(2 32 32)">
      <path class="fine" d="M22 13 32 3l10 10" />
      <path class="inked of-night" d="M8 13.4 55.4 12l2 38.6-23 1.6L7 50.4z" />
      <path class="chalked" d="M12.4 31.6c4.6-3 8-3 12 0s7.6 3 12 0 8-3 12 0c2 1.4 3.6 1.6 5 1.2" />
      <path class="chalked thin" d="M15 41.6v-5M19 41.4v-5M23 41.4v-5M27 41.6v-5M13.4 40.6l15.4-3" />
      <path class="chalked thin" d="M38 22.6c2-3 6-2.4 6 .4 0 2.4-4 3-6 5.4h7" />
      <path class="inked of-white" d="M40.4 46.8l12.8-5.4 2.2 4.4-12.6 5.6z" />
    </g>
  ),
  cork: (
    <>
      <path class="rim thin" d="M32 2c1.6 8-1.6 12 0 20" />
      <path class="strand thin of-cream" d="M32 2c1.6 8-1.6 12 0 20" />
      <path class="inked of-wood" d="M19 24c0-5 26-5 26 0l-2.6 31c-1 3.6-19.8 3.6-20.8 0z" />
      <path class="flat of-straw" d="M22.4 28.6c-.2-1 4-1 4.2.2l1.8 25.6c-2.4-.2-4.2-.8-4.4-1.8z" />
      <ellipse class="inked of-straw" cx="32" cy="24.2" rx="13" ry="4.2" />
      <path
        class="fine"
        d="M34 33h2.6M30.6 40h1.8M37 45.6h2.4M33.4 51h1.6M38.6 37.4h1.4M35 25.4c-1.8.6-4 .6-5.4-.2"
      />
      <path class="flat of-red wine" d="M22 51.2c6 2.4 14 2.4 20.4.2l-.4 3.6c-1 3.6-18.8 3.6-19.8 0z" />
      <circle class="flat of-bark" cx="32" cy="23.6" r="1.7" />
    </>
  ),
  feather: (
    <g transform="rotate(14 32 32)">
      <path class="fine" d="M32 2v9" />
      <path
        class="inked of-river"
        d="M31.6 8.4C41.6 17 46.6 32 41 45.4c-2 4.6-5.4 7.4-8.4 8.6-4.6-1.4-9-4.6-10.6-9.6C17.6 30.4 22 17 31.6 8.4z"
      />
      <path class="flat of-sky" d="M31.6 11.4c-7 7.4-10.6 19-7.8 31 1.2 4 4 6.8 7.4 8.4z" />
      <path class="line" d="M31.6 8.6c.6 20 .4 36 1.2 53" />
      <path
        class="fine"
        d="M32 21.6l6-2.6M32 28.6l8.2-3.2M32.2 35.6l5-1.8M32.4 42.6l6.8-2.6M31.8 25l-5.6-2.6M32 32l-6.6-2.6M32.2 39l-6-2.2"
      />
      <path class="notch" d="M43.4 35 37.4 37.4l5 1.8" />
    </g>
  ),
  flower: (
    <>
      <path class="fine" d="M24 12 32 3l8 9" />
      <path
        class="inked of-gold"
        d="M10.6 14c14-2 29-2 42.8 0 1.6 13 1.6 28 0 42-13.8 1.8-28.8 1.8-42.8 0-1.6-14-1.6-29 0-42z"
      />
      <path
        class="inked of-cream"
        d="M15.6 18.6c11-1.4 22-1.4 32.8 0 1 11 1 22 0 32.8-10.8 1.4-21.8 1.4-32.8 0-1-10.8-1-21.8 0-32.8z"
      />
      <path class="stem" d="M31.4 49c-1-7 .8-11.6 1.2-18" />
      <path
        class="inked of-leaf"
        d="M31.4 43.6c-5.6.6-8.8-1.6-10.4-5.8 5-.8 9 1 10.4 5.8zM31.8 40c4.4.4 7.6-1.4 9-5.4-4.4-.8-8 1-9 5.4z"
      />
      <g class="petals">
        <path
          class="inked of-plum"
          d="M32.6 27.6c-3-3-3.2-6.4 0-8.6 3.2 2.2 3 5.6 0 8.6zM32.6 27.6c-1.8-3.8-5-5.2-8-3 .8 3.6 3.8 5 8 3zM32.6 27.6c1.8-3.8 5-5.2 8-3-.8 3.6-3.8 5-8 3zM32.6 27.6c-4.2.6-6.2 3.4-4.8 6.8 3.6.2 5.4-2.6 4.8-6.8zM32.6 27.6c4.2.6 6.2 3.4 4.8 6.8-3.6.2-5.4-2.6-4.8-6.8z"
        />
        <circle class="inked of-gold" cx="32.6" cy="27.6" r="2.4" />
      </g>
      <path class="glint" d="M19 47.6 31 21M23.4 49.4 28 39" />
    </>
  ),
  horseshoe: (
    <>
      <path class="fine" d="M32 2 16 13M32 2l16 11" />
      <path
        class="inked of-slate"
        d="M11.4 10.6 21 8.4c-3.6 13-3.8 24 2.4 30.4 4.6 4.6 12.6 4.6 17.2 0 6.2-6.4 6-17.4 2.4-30.4l9.6 2.2c5.4 17.4 3.6 32.6-4.4 40.2-9 8.6-23.4 8.6-32.4 0C7.8 43.2 6 28 11.4 10.6z"
      />
      <path
        class="flat of-stone"
        d="M12.8 12.6c-4 15-3 28.6 4 35.6 1.6 1.6 3.2 2.8 5 3.8-6-9-8.4-22.4-5-40.2z"
      />
      <g class="flat of-ink">
        <circle cx="15.4" cy="22" r="1.7" />
        <circle cx="16" cy="32" r="1.7" />
        <circle cx="21" cy="42" r="1.7" />
        <circle cx="48.6" cy="22" r="1.7" />
        <circle cx="48" cy="32" r="1.7" />
        <circle cx="43" cy="42" r="1.7" />
      </g>
      <path class="inked of-stone" d="M29.6 47.4h4.8l-1.2 7.4h-2.4z" />
      <circle class="inked of-stone" cx="32" cy="46.6" r="3.2" />
    </>
  ),
  paper: (
    <g transform="rotate(-2 32 32)">
      <path class="inked of-cream" d="M13 12.4 50 10.6l2.4 34.6-9.8 10.4L15 57z" />
      <path class="inked of-straw" d="M52.4 45.2 42.6 55.6l-1.4-9.2z" />
      <path
        class="penned"
        d="M20 25.6c5-1 9 .8 14-.2s7-.4 9.6-.8M20.4 32.4c4-.8 10 .6 15-.4 3.6-.6 6-.2 9-.6M20.8 39.4c5-.8 8 .4 12-.2M21 46.4c3-.4 6 .2 9 0"
      />
      <path class="line nail" d="M32 17.4 34.4 8c.6-1.8 2-2.8 4.4-3.4" />
      <circle class="inked of-slate" cx="39.4" cy="4.6" r="2.4" />
      <circle class="flat of-bark" cx="32" cy="17.6" r="1.5" />
    </g>
  ),
  pebble: (
    <>
      <path class="fine" d="M32 2v12" />
      <path class="fine" d="M32 14c-9 5-13 12-14 20M32 14c9 5 13 12 14 20" />
      <path
        class="inked of-stone"
        d="M8.6 40C8 27 20 18.4 34 19s22.8 9.4 22 21.4C55.2 51.8 44 57.6 31 57S9.2 51 8.6 40z"
      />
      <path
        class="flat of-white shine"
        d="M15 34c2-7 8-11 15-11.6-6 4-9.6 8.4-10.8 14.4-2 0-3.6-.8-4.2-2.8z"
      />
      <path
        class="inked of-river"
        d="M10 44.4c7-3.4 9 1 15 0s9-4.4 15-3 9 2.6 15 .4C52 52.4 42.6 57.4 31 57 19.8 56.6 11.8 52.4 10 44.4z"
      />
      <path class="inked of-coral" d="M27 42.6V33l6.4-5.6 6.6 5.8v8.2" />
      <path class="flat of-gold" d="M31.4 36h4.2v4.6h-4.2z" />
      <path class="wash" d="M18 50.6c5-1.4 8 1.4 13 .2s8-2.4 14-1" />
    </>
  ),
  ribbon: (
    <>
      <path class="fine" d="M32 2v18" />
      <path class="inked of-red" d="M29 27.6 18.6 60l7-3.4 4 5.4 6-31z" />
      <path class="inked of-coral" d="M35 27.6 46.6 57l-7.4-1.4-3 6.6-5.4-31z" />
      <path class="inked of-red" d="M30 25.4C22 12.6 9.6 10.4 5.6 16.6 2 23 11 34.6 30 28.6z" />
      <path class="inked of-red" d="M34 25.4c8-12.8 20.4-15 24.4-8.8 3.6 6.4-5.4 18-24.4 12z" />
      <path
        class="flat of-wine"
        d="M28.6 25.6c-6-6.6-13.6-9.4-17.4-6 .6 5.4 7.4 8.8 17.4 7zM35.4 25.6c6-6.6 13.6-9.4 17.4-6-.6 5.4-7.4 8.8-17.4 7z"
      />
      <path
        class="inked of-coral"
        d="M26.6 22.4c3.4-2 7.4-2 10.8 0 1.2 3.2 1.2 6.4 0 9.4-3.4 1.8-7.4 1.8-10.8 0-1.2-3-1.2-6.2 0-9.4z"
      />
      <path class="wash" d="M29.6 24.4c.4 2 .4 3.8 0 5.6" />
    </>
  ),
  rope: (
    <>
      <path
        class="rim thick"
        d="M32 2c0 10-9 12-9 20 0 9 19 8 19 17 0 7-9 8-10 1-1-8 14-8 14-19 0-8-12-9-14-1-2 12-2 26-1 34"
      />
      <path
        class="strand thick of-straw"
        d="M32 2c0 10-9 12-9 20 0 9 19 8 19 17 0 7-9 8-10 1-1-8 14-8 14-19 0-8-12-9-14-1-2 12-2 26-1 34"
      />
      <path
        class="twist"
        d="M32 2c0 10-9 12-9 20 0 9 19 8 19 17 0 7-9 8-10 1-1-8 14-8 14-19 0-8-12-9-14-1-2 12-2 26-1 34"
      />
      <path class="fine" d="M29 54l-3 8M31 54v8.6M33 54l3 8" />
      <path class="inked of-red" d="M27.4 50.4h7.4v4.4h-7.4z" />
    </>
  ),
  spoon: (
    <g transform="rotate(7 32 32)">
      <path class="fine" d="M32 1v8" />
      <path
        class="inked of-stone"
        d="M28 9.4c1-3 7-3 8 0 .8 3-1.6 5-1.8 8L35 38h-6l.8-20.6c-.2-3-2.6-5-1.8-8z"
      />
      <circle class="flat of-ink" cx="32" cy="10.6" r="1.2" />
      <path
        class="inked of-stone"
        d="M32 36.4c7 0 10.4 6.6 10.4 13S38 61.6 32 61.6s-10.4-5.8-10.4-12.2S25 36.4 32 36.4z"
      />
      <path
        class="flat of-slate bowl"
        d="M32 40c5 0 7.2 5 7.2 9.6s-3 8.6-7.2 8.6-7.2-4-7.2-8.6S27 40 32 40z"
      />
      <path class="hi" d="M28 45.4c-1 2.6-.8 5.4.6 7.6M31.2 15v15" />
    </g>
  ),
  star: (
    <>
      <path class="fine" d="M32 2v6" />
      <path
        class="inked of-gold"
        d="M32 7.6 38.6 24 56.4 25.2 42.8 36.6 47.2 54 32 44.4 16.8 54 21.2 36.6 7.6 25.2 25.4 24z"
      />
      <path
        class="flat of-straw"
        d="M32 9.8V34L25.8 24.6zM55 25.8 32 34l10-9.2zM46.2 52.2 32 34l10 3zM17.8 52.2 32 34v9.6zM9 25.8 32 34l-10 2.4z"
      />
      <path class="fine" d="M32 10v24.2M53.6 26.2 32 34.2M45.6 51.4 32 34.2 18.4 51.4M10.4 26.2 32 34.2" />
    </>
  ),
};

export function KeepsakePicture({
  shape,
  letters,
  title,
}: {
  shape: KeepsakeShape;
  /** For the initials: the two of them, "H M". */
  letters?: string;
  title?: string;
}) {
  return (
    <svg
      class={`keepsake-art pictogram keep-${shape}`}
      viewBox="0 0 64 64"
      {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': 'true' })}
    >
      {shape === 'initials' ? <Initials letters={letters} /> : SHAPES[shape]}
    </svg>
  );
}
