// P9K: the Folk mark for the top bar, two people's heads and shoulders, painted in the goods' hand
// (goodIcons.tsx: a flat fill inside a darker outline of the same hue, one lighter touch) so the
// Folk chip sits beside the stores as one set. It reuses the goods' tone classes and stylesheet; its
// colors ride on the mark itself, since styles/goods.css is the home of the goods' colors and Folk is not
// a good. The faces are the skin accent; the coats the fill; the one behind in the pale tone.
const S = {
  fill: 'none',
  'stroke-width': 1.5,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
} as const;

/** The folk's coat blue and a warm skin, the mark's two colors. */
const COLORS = { '--good': '#7393b3', '--good-2': '#e6b48a' };

export function FolkMark({ class: cls }: { class?: string }) {
  return (
    <span class={`good-icon folk-mark glyph ${cls ?? ''}`} style={COLORS} aria-hidden="true">
      <svg viewBox="0 0 24 24" {...S}>
        <path class="gp" d="M2.2 20.5c0-4.3 2.4-6.9 6-6.9s6 2.6 6 6.9z" />
        <circle class="ga" cx="8.2" cy="8.9" r="3" />
        <path class="gf" d="M7.6 20.5c0-5 2.8-7.8 7-7.8s7 2.8 7 7.8z" />
        <path class="gh" d="M12.7 13.2h3.8l-1.9 2.9z" />
        <circle class="ga" cx="14.6" cy="7.4" r="3.6" />
      </svg>
    </span>
  );
}
