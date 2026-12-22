// City Qoti's name, painted: heavy sign letters that turned into the place itself. The Q is a
// round cottage with its window lit and a lane for a tail, a robin sits on the first i and a lantern
// stands on the second. The letters are outlines drawn from Sansita Black and laid out by hand, so
// the name needs no font and stays sharp at any size.
import type { JSX } from 'preact';
import { copy } from '../../ui/copy';
import './painting.css';

// prettier-ignore
const D = {
  city: 'M163 34.9Q164.4 48.4 169.5 54.9Q174.6 61.4 184.4 60.3Q189.3 59.8 192.9 57.4Q196.4 55 199.1 50.5Q201.4 52 202.9 54.3Q204.4 56.6 204.7 59.3Q205.4 65.7 201.4 70.6Q197.5 75.4 190.9 78.3Q184.3 81.2 177 82Q163.1 83.4 153 79.1Q142.8 74.8 137.2 66.1Q131.6 57.3 130.4 45.7Q128.2 24.9 138.1 13.3Q148 1.7 169 -0.5Q180.6 -1.7 189.2 0.8Q197.7 3.3 198.6 11.7Q199.4 19 194.7 23.5Q190.1 28 182.7 28.8Q180.6 29 176.6 29.2Q176.7 25.5 176.4 22.5Q175.7 15.7 174 11.9Q172.4 8.2 167.9 8.7Q163 9.2 162.4 17Q161.9 24.7 163 34.9ZM237.6 58.9Q237.9 63.1 239 66.5Q240.1 70 242.3 73.3Q240.3 74.8 236.6 75.9Q233 76.9 229.9 77.1Q220.6 77.8 215.3 73.9Q210 70 209.4 61.3L206.3 16.7L234.5 14.7ZM241.7 19.6 241.7 15.9Q247.7 13.6 255.5 9Q263.2 4.4 268 -0.1L276 -0.3L276.5 13.1L287.2 12.7L287.4 18L276.8 18.4L278.2 58.6Q278.4 62.4 279.9 64.6Q281.5 66.8 285 67.6Q282.7 71.6 278.3 73.4Q273.8 75.2 268.5 75.4Q260 75.7 255.2 71.6Q250.3 67.5 250 59.4L248.6 19.4ZM355.4 15.1 323.4 97.5 295.1 95.4 310.6 66.8 300.3 66.6 286.3 13.9 316.1 14.4 323.5 57.1 333.1 14.7Z',
  oti: 'M259.4 157.3Q259.4 173.3 252.8 185.2Q246.2 197.1 234.1 203.6Q222 210.1 206.2 210.1Q190.8 210.1 178.6 203.8Q166.4 197.4 159.6 185.9Q152.8 174.4 152.8 159.1Q152.8 134 166.8 120.7Q180.7 107.4 206.2 107.4Q231.9 107.4 245.6 119.9Q259.4 132.3 259.4 157.3ZM214.8 158.2V152.4Q214.8 136.6 213.2 127.6Q211.6 118.6 206.2 118.6Q200.8 118.6 199.2 127.2Q197.7 135.9 197.7 150.9V160.2Q197.7 177.7 199.2 188.3Q200.6 198.9 206.2 198.9Q211.8 198.9 213.3 187.8Q214.8 176.6 214.8 158.2ZM262.9 119.5 263.1 113.6Q272.8 110.4 285.2 103.5Q297.7 96.6 305.5 89.9H318.2V111.1H335.1V119.5H318.4V182.9Q318.4 188.9 320.7 192.4Q323 196 328.6 197.4Q324.7 203.6 317.6 206.2Q310.5 208.8 302.2 208.8Q288.8 208.8 281.3 202.1Q273.9 195.4 273.9 182.6V119.5ZM382.7 181.1Q382.7 187.6 384 193.2Q385.3 198.7 388.5 204.1Q385.1 206.4 379.3 207.6Q373.4 208.8 368.6 208.8Q353.9 208.8 346 202.1Q338.1 195.4 338.1 181.6V111.1H382.7Z',
  body: 'M78 78C117 78 143 103 143 143C143 184 117 210 78 210C39 210 13 184 13 145C13 104 39 78 78 78Z',
  roof: 'M0 119C26 106 54 81 78 43C102 81 130 106 156 119L145 135C119 125 97 106 78 81C59 106 37 125 11 135Z',
  tiles: 'M66 80Q72 87 78 80Q84 87 90 80M50 97Q56 104 62 97M94 97Q100 104 106 97M32 111Q38 118 44 111M112 111Q118 118 124 111',
  chimney: 'M111 80V47H129V97C122 93 116 87 111 80Z',
  cap: 'M106 41H134V50H106Z',
  smoke: 'M120 36C109 33 108 21 118 18C115 7 128 0 136 6C144 -1 157 6 154 16C162 19 161 31 152 32C146 39 135 37 131 33C128 37 124 38 120 36Z',
  window: 'M78 112C92 112 100 124 100 146C100 170 92 184 78 184C64 184 56 170 56 146C56 124 64 112 78 112Z',
  lane: 'M98 196C112 215 139 227 178 227C252 227 334 224 412 209L414 220C334 236 252 242 176 242C129 242 96 228 76 206Z',
  lampGlass: 'M344 67H370L367 94H347Z',
  lampTop: 'M339 68L349 54H365L375 68Z',
  lampFoot: 'M343 93H371V99H343Z',
  lampRing: 'M352 53A5 5 0 1 1 362 53',
  flame: 'M357 71C364 78 365 81 365 85A8 8 0 0 1 349 85C349 81 351 78 357 71Z',
  robin: 'M199 7C198 -7 208 -16 220 -16C232 -16 239 -8 239 2C239 13 230 21 218 21C208 21 200 16 199 7Z',
  robinTail: 'M203 2L184 -4L186 8L202 13Z',
  robinBreast: 'M222 -8C232 -12 239 -5 239 2C239 13 230 21 218 21C226 13 218 2 222 -8Z',
  beak: 'M236 -7L251 -1.5L237 3Z',
};

const OUTLINED = [
  D.city,
  D.oti,
  D.body,
  D.roof,
  D.chimney,
  D.cap,
  D.lane,
  D.lampGlass,
  D.lampTop,
  D.lampFoot,
  D.robin,
  D.robinTail,
  D.beak,
];

/** The name alone, as a picture. */
export function NamePainting(): JSX.Element {
  const shapes = OUTLINED.map((d, i) => <path key={i} d={d} />);
  return (
    <svg class="name-painting" viewBox="-8 -30 434 288" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="name-qoti">
          <path d={D.oti + D.body} />
        </clipPath>
        <clipPath id="name-city">
          <path d={D.city} />
        </clipPath>
      </defs>
      {/* The board's thickness, then the pen's line round everything at once. */}
      <g class="np-side" transform="translate(0 7)">
        {shapes}
      </g>
      <g class="np-side">
        {shapes}
        <path d={D.smoke} stroke-width="5" />
      </g>
      <path class="np-lane" d={D.lane} />
      <path
        class="np-pen"
        d="M114 216C132 227 154 234 182 234.5C252 235 330 231 402 217"
        stroke-width="2.2"
        stroke-dasharray="11 9"
      />
      <path class="np-gold" d={D.city} />
      <path
        class="np-gold-shade"
        clip-path="url(#name-city)"
        d="M100 64C160 44 200 64 260 46S340 40 390 38V120H100Z"
      />
      <path class="np-cream" d={D.oti + D.body} />
      <path
        class="np-cream-shade"
        clip-path="url(#name-qoti)"
        d="M0 178C40 160 90 188 150 172S250 160 300 172S380 168 420 160V240H0Z"
      />
      <path class="np-lit np-pen" d={D.window} stroke-width="5" />
      <path class="np-pen" d="M78 113V183M57 148H99" stroke-width="3.8" />
      <path class="np-stone np-pen" d={D.chimney} stroke-width="3.6" />
      <path class="np-red np-pen" d={D.roof} stroke-width="4.2" />
      <path class="np-pen" d={D.tiles} stroke-width="2.4" />
      <path class="np-red np-pen" d={D.cap} stroke-width="3.6" />
      <path class="np-white np-pen np-smoke" d={D.smoke} stroke-width="3.2" />
      <path class="np-pen" d={D.lampRing} stroke-width="4" />
      <path class="np-lit np-pen" d={D.lampGlass} stroke-width="4" />
      <path class="np-flame" d={D.flame} />
      <path class="np-green np-pen" d={D.lampTop} stroke-width="4" />
      <path class="np-green np-pen" d={D.lampFoot} stroke-width="4" />
      <g class="np-robin">
        <path class="np-bark np-pen" d={D.robinTail} stroke-width="3.4" />
        <path class="np-gold np-pen" d={D.beak} stroke-width="2.6" />
        <path class="np-bark" d={D.robin} />
        <path class="np-red" d={D.robinBreast} />
        <path class="np-pen" d={D.robin} stroke-width="3.4" />
        <path class="np-pen" d="M203 6Q210 14 217 5" stroke-width="2.8" />
        <circle class="np-eye" cx="229" cy="-5" r="2.5" />
      </g>
    </svg>
  );
}

/** The title's name, painted straight on the valley. */
export function Wordmark() {
  return (
    <div class="tf-wordmark">
      <NamePainting />
      <h1 class="tf-name">
        {copy.title.name} {copy.title.nameAccent}
      </h1>
    </div>
  );
}
