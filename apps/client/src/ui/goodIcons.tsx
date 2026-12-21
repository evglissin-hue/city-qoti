// Little painted marks for the goods, for the top bar, Balances, requests and alerts. One mark per
// good id, drawn for 20 pixels first: a flat fill in the good's own color, an outline in a darker
// ink of the same hue and at most one lighter touch. The colors live in styles/goods.css (--good and
// friends); the classes below say which tone a shape takes:
//   gf  fill and outline          gp  pale part with an outline     ga  accent part with an outline
//   gh  pale dab, no outline      gd  dark dab, no outline
//   gl  ink line                  gk  pale line
// Sitting things share a baseline at y 20.5, and every mark, outline and all, keeps inside 1.5 to
// 22.5 of the 24 box, so a 24 pixel box holds a mark of about 20. Pairs that sit together differ
// in outline, not just in color: a barrel, a bottle and a tankard; a jar with a cloth cap and a pot
// with a dipper. A mark that is not a good (family-wares, the crate that stands for the Wares) is
// one more line here.
// Unknown goods fall back to a dot.
import type { JSX } from 'preact';

const S = {
  fill: 'none',
  'stroke-width': 1.5,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
} as const;

// prettier-ignore
const GOODS: Record<string, JSX.Element[]> = {
  bread: [<g key="g" transform="translate(0 .9) rotate(-27 12 12.4)"><path class="gf" d="M2.4 12.4C2.8 8.6 7 6.9 12 6.9s9.2 1.7 9.6 5.5c-.4 3.8-4.6 5.5-9.6 5.5s-9.2-1.7-9.6-5.5z" /><path class="gk" d="M6.6 10.2c1.2 1.2 1.6 2.8 1.2 4.4M11 9.6c1.2 1.2 1.6 2.8 1.2 4.4M15.4 10.2c1.2 1.2 1.6 2.8 1.2 4.4" /></g>],
  brick: [<rect key="t" class="gf" x="7.2" y="8.1" width="9.6" height="6.2" rx=".7" />, <rect key="l" class="gf" x="2.6" y="14.3" width="9.4" height="6.2" rx=".7" />, <rect key="r" class="gf" x="12" y="14.3" width="9.4" height="6.2" rx=".7" />, <path key="h" class="gk" d="M9.3 10.3h3.2M4.7 16.5h3M14.1 16.5h3" />],
  butter: [<path key="b" class="gf" d="M5 10.4l2.8-3h11.4v7.4l-2.8 3H5z" />, <path key="t" class="gp" d="M5 10.4l2.8-3h11.4l-2.8 3z" />, <path key="e" class="gl" d="M16.4 10.4v7.4" />, <path key="d" class="gp" d="M2.6 17.8h18.8c-.4 1.7-1.7 2.8-3.4 2.8H6c-1.7 0-3-1.1-3.4-2.8z" />],
  candles: [<rect key="a" class="gf" x="5.8" y="9.6" width="5.2" height="10.9" rx=".8" />, <rect key="b" class="gf" x="13" y="13.8" width="5.2" height="6.7" rx=".8" />, <path key="w" class="gl" d="M8.4 9.6v-1M15.6 13.8v-1" />, <path key="f" class="ga" d="M8.4 8.6c-2-1-2.2-3.6 0-5.8 2.2 2.2 2 4.8 0 5.8zM15.6 12.8c-2-1-2.2-3.6 0-5.8 2.2 2.2 2 4.8 0 5.8z" />],
  cheese: [<path key="t" class="gp" d="M3 12.6 16.4 5.4c2.6 1.5 4.2 4.1 4.6 7.2z" />, <path key="f" class="gf" d="M3 12.6h18V19a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19z" />, <circle key="a" class="gd" cx="8" cy="16.6" r="1.5" />, <circle key="b" class="gd" cx="14.2" cy="15.6" r="1.1" />, <circle key="c" class="gd" cx="17.4" cy="18" r=".9" />],
  cider: [<path key="b" class="gf" d="M6.6 3.6h10.8c2.2 4.4 2.2 12.5 0 16.9H6.6c-2.2-4.4-2.2-12.5 0-16.9z" />, <path key="h" class="gl" d="M5.3 7.4h13.4M5.3 16.8h13.4" />, <path key="a" class="gh" d="M12 10.4c-1-.8-3-.5-3 1.7 0 1.8 1.2 3 2.2 3 .4 0 .5-.2.8-.2s.4.2.8.2c1 0 2.2-1.2 2.2-3 0-2.2-2-2.5-3-1.7zM12.2 10.2c.3-1 1.1-1.5 2-1.4-.2 1-1 1.5-2 1.4z" />],
  cloth: [<path key="c" class="gf" d="M5.2 4.6h13.6c-.5 4.4-.5 9 0 13.4H5.2c.5-4.4.5-9 0-13.4z" />, <path key="k" class="gk" stroke-width="1.6" d="M6.6 9.2h10.8M6.6 13.6h10.8" />, <path key="f" class="gl" d="M6.6 18v2.6M9.3 18v2.6M12 18v2.6M14.7 18v2.6M17.4 18v2.6" />, <path key="r" class="gl" stroke-width="1.9" d="M3 4.4h18" />],
  coal: [<path key="a" class="gf" d="M3.2 20.5l.8-5.6 3.6-3.4 4.2.6 1.2-4.2 4.4-.8 3.4 3.2.4 5.4-1.6 4.8z" />, <path key="b" class="gk" d="M8 13.4l2.6 1.2M15.4 9.4l-1.2 3.2M12.4 17.6l3.4-1.4" />, <path key="c" class="gh" d="M6.6 17.4h.01M17.6 15.8h.01" />],
  coats: [<path key="c" class="gf" d="M8.8 3.6 4.6 5.8 2.6 13.4l3.2 1 1.4-3.8-.8 9.9h11.2l-.8-9.9 1.4 3.8 3.2-1-2-7.6-4.2-2.2c-.6 1.5-1.7 2.4-3.2 2.4s-2.6-.9-3.2-2.4z" />, <path key="l" class="gp" d="M8.8 3.6c.6 1.5 1.7 2.4 3.2 2.4l-1.4 3.4zM15.2 3.6c-.6 1.5-1.7 2.4-3.2 2.4l1.4 3.4z" />, <path key="m" class="gl" d="M12 6.2v14.3" />, <path key="b" class="gl" stroke-width="1.8" d="M14 12.4h.01M14 16h.01" />],
  cordial: [<path key="b" class="gf" d="M10.2 5h3.6v2.6c0 1 .6 1.8 1.5 2.5 1.2 1 1.9 2.1 1.9 3.5V19a1.5 1.5 0 0 1-1.5 1.5H8.3A1.5 1.5 0 0 1 6.8 19v-5.4c0-1.4.7-2.5 1.9-3.5.9-.7 1.5-1.5 1.5-2.5z" />, <rect key="c" class="gp" x="10.3" y="2.8" width="3.4" height="2.6" rx=".6" />, <rect key="l" class="gh" x="8.8" y="13.2" width="6.4" height="4.8" rx=".8" />, <path key="d" class="gd" d="M10.9 15.3a.95.95 0 1 0 0 1.9.95.95 0 0 0 0-1.9zM13.1 15.3a.95.95 0 1 0 0 1.9.95.95 0 0 0 0-1.9zM12 13.8a.95.95 0 1 0 0 1.9.95.95 0 0 0 0-1.9z" />],
  'family-wares': [<rect key="b" class="gf" x="3.2" y="5.6" width="17.6" height="14.9" rx=".9" />, <rect key="p" class="gp" x="6.2" y="8.6" width="11.6" height="8.9" />, <path key="x" class="gl" d="M6.2 8.6l11.6 8.9M17.8 8.6 6.2 17.5" />],
  firewood: [<circle key="a" class="gf" cx="7.4" cy="16.1" r="4.4" />, <circle key="b" class="gf" cx="16.6" cy="16.1" r="4.4" />, <circle key="c" class="gf" cx="12" cy="8.3" r="4.4" />, <circle key="d" class="gh" cx="7.4" cy="16.1" r="2.3" />, <circle key="e" class="gh" cx="16.6" cy="16.1" r="2.3" />, <circle key="f" class="gh" cx="12" cy="8.3" r="2.3" />, <path key="p" class="gl" d="M12 8.3h.01M7.4 16.1h.01M16.6 16.1h.01" />],
  fish: [<path key="b" class="gf" d="M2.8 12.2C5 7.8 9 5.9 12.6 6.3c2.5.3 4.2 2 5.2 4l3.1-3.1c.5 3.2.5 6.8 0 10l-3.1-3.1c-1 2-2.7 3.7-5.2 4-3.6.4-7.6-1.5-9.8-5.9z" />, <circle key="e" class="gd" cx="7.2" cy="10.6" r="1.1" />, <path key="g" class="gl" d="M10.8 8.8c1 2.1 1 4.7 0 6.8" />],
  fruit: [<path key="a" class="gf" d="M12 8.6c-1.8-1.5-5.8-1.8-7.4 1.6-1.6 3.6.8 10.3 4.6 10.3 1.2 0 1.8-.5 2.8-.5s1.6.5 2.8.5c3.8 0 6.2-6.7 4.6-10.3-1.6-3.4-5.6-3.1-7.4-1.6z" />, <path key="s" class="gl" d="M12 8.6c0-2 .5-3.6 1.6-4.8" />, <path key="l" class="ga" d="M13.2 6.4c1-2.2 3.4-3 5.4-2.2-.8 2.2-3.2 3.2-5.4 2.2z" />, <path key="h" class="gk" d="M7 12.4c.2-1.2 1-2 2.2-2.3" />],
  furniture: [<path key="c" class="gf" d="M5.6 3.4h2.8l.6 8.6h9.4a1 1 0 0 1 1 1v1.6a1 1 0 0 1-1 1h-.6l.8 4.9h-2.8l-.8-4.9H9.4l.2 4.9H6.8z" />, <path key="h" class="gk" d="M10.4 13.8h6.6" />],
  glass: [<path key="a" class="gf" d="M4.2 3.6h15.6v16.9H4.2z" />, <path key="b" class="gl" d="M12 3.6v16.9M4.2 12h15.6" />, <path key="c" class="gk" d="M6.4 6.6l2.2-.2M14.2 6.6l2.2-.2M6.4 14.6l2.4-.2" />],
  grain: [<g key="g" transform="rotate(16 12 12) translate(0 -.7)"><path class="gl" d="M12 21.8v-3" /><path class="gf" d="M12 19.6c-3.8-.4-5.8-2.4-5.8-5.8 3.8.4 5.8 2.4 5.8 5.8zM12 19.6c3.8-.4 5.8-2.4 5.8-5.8-3.8.4-5.8 2.4-5.8 5.8zM12 14.6c-3.8-.4-5.8-2.4-5.8-5.8 3.8.4 5.8 2.4 5.8 5.8zM12 14.6c3.8-.4 5.8-2.4 5.8-5.8-3.8.4-5.8 2.4-5.8 5.8zM12 9.8c-2.3-1.6-2.3-4.6 0-7 2.3 2.4 2.3 5.4 0 7z" /></g>],
  honey: [<path key="s" class="gl" stroke-width="1.8" d="M13.4 6.2l3.8-3.6" />, <path key="b" class="gf" d="M7 9.4C4.6 11 3.4 13.4 3.6 15.8c.3 2.9 2.5 4.7 5.2 4.7h6.4c2.7 0 4.9-1.8 5.2-4.7.2-2.4-1-4.8-3.4-6.4z" />, <path key="d" class="gp" d="M9 9.6v2.6a1.3 1.3 0 0 0 2.6 0v-1a1.1 1.1 0 0 1 2.2 0v2.8a1.3 1.3 0 0 0 2.6 0V9.6z" />, <rect key="r" class="gf" x="6" y="6.2" width="12" height="3.4" rx="1.2" />],
  jam: [<rect key="j" class="gf" x="5.4" y="9.6" width="13.2" height="10.9" rx="2.4" />, <rect key="l" class="gh" x="8.6" y="13.2" width="6.8" height="4.4" rx=".8" />, <circle key="b" class="gd" cx="12" cy="15.4" r="1.1" />, <path key="c" class="gp" d="M4 10.4c.6-1 1.3-1.6 2.2-2 .2-2.6 2.6-4.6 5.8-4.6s5.6 2 5.8 4.6c.9.4 1.6 1 2.2 2-1 .9-2 .9-2.7 0-.7.9-1.9.9-2.6 0-.7.9-1.9.9-2.7 0-.8.9-2 .9-2.7 0-.7.9-1.9.9-2.6 0-.7.9-1.7.9-2.7 0z" />, <path key="t" class="gl" d="M6.4 8.4h11.2" />],
  mead: [<path key="h" class="gf" d="M15 10.6h2.4a3.2 3.2 0 0 1 3.2 3.2v1.4a3.2 3.2 0 0 1-3.2 3.2h-2.6v-2.4h2.4a1 1 0 0 0 1-1v-1a1 1 0 0 0-1-1H15z" />, <path key="m" class="gf" d="M4.8 9h10.4l-.6 10.2a1.4 1.4 0 0 1-1.4 1.3H6.8a1.4 1.4 0 0 1-1.4-1.3z" />, <path key="k" class="gk" d="M7.6 12.4v5" />, <path key="f" class="gp" d="M4.2 9.4c-1-1.8.2-3.6 2-3.4.6-1.7 2.8-2.3 4.2-1.1 1.3-1 3.4-.5 4 1.1 1.6 0 2.4 1.8 1.4 3.4z" />],
  pies: [<path key="d" class="gp" d="M4.4 16l1.6 4.5h12l1.6-4.5" />, <path key="c" class="gf" d="M3 15.2C3.3 10.8 7 8.2 12 8.2s8.7 2.6 9 7c-.9 1.6-2.1 1.6-3 0-.9 1.6-2.1 1.6-3 0-.9 1.6-2.1 1.6-3 0-.9 1.6-2.1 1.6-3 0-.9 1.6-2.1 1.6-3 0-.9 1.6-2.1 1.6-3 0z" />, <path key="v" class="gl" d="M9.2 11.2l-.8 1.5M12 10.6v1.7M14.8 11.2l.8 1.5" />],
  'smoked-fish': [<g key="g" transform="translate(12.4 11.8) rotate(-40)"><path class="gl" stroke-width="1.8" d="M-12.4 0h23.8" /><path class="gf" d="M8.5 0C6.4-3.5 3-5.3-.5-5.1c-2.1.2-3.7 1.6-4.6 3.2l-3-2.8c-.6 3-.6 6.4 0 9.4l3-2.8c.9 1.6 2.5 3 4.6 3.2 3.5.2 6.9-1.6 9-5.1z" /><path class="gk" d="M-3.2-2.4l1.4 4.8M.2-3.3l1.4 6.4" /><circle class="gd" cx="5.2" cy="-1.3" r="1.05" /></g>],
  soap: [<rect key="b" class="gf" x="3" y="11.8" width="14.6" height="8.7" rx="3" />, <rect key="s" class="gk" x="6" y="14.4" width="8.6" height="3.5" rx="1.7" />, <circle key="a" class="gp" cx="17.6" cy="7.2" r="2.7" />, <circle key="c" class="gp" stroke-width="1.3" cx="11.4" cy="6.4" r="1.8" />, <circle key="d" class="gp" stroke-width="1.3" cx="20.4" cy="12.6" r="1.3" />],
  stone: [<path key="a" class="gf" d="M3 20.5l.6-6.3 3.2-5.6 5.4-2.2 4.4 1.8 1.8 4.8-.8 7.5z" />, <path key="b" class="gp" d="M6.8 8.6l5.4-2.2 4.4 1.8-5.4 3.6z" />, <path key="c" class="gl" d="M11.2 11.8l-.4 8.7M11.2 11.8l-7.6 2.4" />, <path key="d" class="gf" d="M13.4 20.5l.8-4.2 3.4-1.9 3.2 1.7.6 4.4z" />],
  tea: [<path key="s" class="gl" d="M8.6 5.2c-1-1.2.6-2 0-3.2M12.4 5.2c-1-1.2.6-2 0-3.2" />, <path key="h" class="gf" d="M17 10.6h1.6a2.6 2.6 0 0 1 0 5.2H17" />, <path key="c" class="gf" d="M3.6 8.4h13.4v5.4a5.2 5.2 0 0 1-5.2 5.2H8.8a5.2 5.2 0 0 1-5.2-5.2z" />, <path key="t" class="gp" d="M3.6 8.4h13.4v2.6H3.6z" />, <path key="d" class="gp" d="M4.4 21h12" />],
  timber: [<path key="a" class="gf" d="M2.6 15 15 9.4l5.6 2.8V15L8.2 20.6l-5.6-2.8z" />, <path key="b" class="gp" d="M2.6 15l5.6 2.8v2.8l-5.6-2.8z" />, <path key="c" class="gf" d="M3.2 11.8 15.6 6.2l5.6 2.8v2.8L8.8 17.4l-5.6-2.8z" />, <path key="d" class="gp" d="M3.2 11.8l5.6 2.8v2.8l-5.6-2.8z" />, <path key="e" class="gl" d="M8.8 14.6 21.2 9" />],
  toys: [<g key="g" transform="translate(0 .4)"><path class="gf" d="M6.6 8.8c2-.8 4.6 0 6.4-.4.6-1.8 1.2-3.4 2.2-4.6l.7-1.2 1 1.6c1.5.8 2.7 2.2 3.5 3.6l-1.1 1.4-2.5-1c-.2 1.2-.2 2.6-.2 3.8l1.2 5.4h-2.4l-1.4-3.6H9.2l-1.6 3.6H5.2l.8-4.4c-.6-1.4-.4-3.2.6-4.2z" /><path class="gl" d="M6.2 9.6c-1.6.6-2.6 2-2.8 3.8" /><path class="gp" d="M9.4 8.5c.6 1.9 3 1.9 3.6 0z" /><circle class="gd" cx="17.3" cy="5.6" r=".7" /><path class="gf" d="M2.8 15.6c4.4 3.4 14 3.4 18.4 0l.5 1.5c-4.6 4-14.8 4-19.4 0z" /></g>],
  vegetables: [<path key="l" class="ga" d="M15.2 9c-1.8-1.8-2.2-4.6-.6-6.6 1.8 1.6 2.2 4.4.6 6.6zM15.2 9c.2-2.6 2-4.8 4.8-5.2.4 2.6-1.6 4.8-4.8 5.2zM15.2 9c1.6-1.6 4.2-2 6.2-.6-1.4 1.8-4.2 2.4-6.2.6z" />, <path key="c" class="gf" d="M3.6 20.6c.8-3.8 2.8-8 5.6-11 2-2.2 5-2.2 6.6-.6 1.7 1.7 1.5 4.6-.8 6.4-3.2 2.6-7.4 4.6-11.4 5.2z" />, <path key="r" class="gl" d="M8.4 14.2l2 1.3M11.4 11.4l1.8 1.2" />],
  wool: [<circle key="a" class="gf" cx="11.2" cy="12.3" r="8.2" />, <path key="b" class="gl" stroke-width="1.2" d="M4.1 9.8c4.4-.2 9.3 2.9 11.8 8.7M6.4 5.9c5.2.4 10.4 4.1 12.5 9.8M10.8 4.2c3.7 1 6.8 3.7 8.3 7.3" />, <path key="c" class="gl" d="M15.9 19.1c1.5 1.6 3.8 1.8 5.3.4" />],
};

/** A good's little painted mark, sized by the surrounding font. */
export function GoodIcon({ good, class: cls }: { good: string; class?: string }) {
  const parts = GOODS[good];
  return (
    <span class={`good-icon good-${good} ${cls ?? ''}`} aria-hidden="true">
      {parts ? (
        <svg viewBox="0 0 24 24" {...S}>
          {parts}
        </svg>
      ) : (
        <i class="good-dot" />
      )}
    </span>
  );
}

/** True when the good has its own drawing. */
export function hasGoodIcon(good: string): boolean {
  return good in GOODS;
}
