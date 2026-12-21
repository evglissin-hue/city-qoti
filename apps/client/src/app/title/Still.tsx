// The title's picture: the grown village as the game's own renderer draws it, by day or at dusk
// (`npm run shots -- stills` redraws both). It shows as soon as it decodes, before any script for
// the live valley has loaded, and stays when there is no WebGL; the live valley fades in over it.
// Bundled with the client (about 140 and 60 KB), so it needs no network beyond the page's own.
import dayUrl from './stills/day.webp';
import duskUrl from './stills/dusk.webp';
import type { TitleLight } from './shared';

export function Still({ light }: { light: TitleLight }) {
  return (
    <img
      class="title-still"
      src={light === 'dusk' ? duskUrl : dayUrl}
      alt=""
      decoding="async"
      draggable={false}
      data-light={light}
      onLoad={(e) => e.currentTarget.classList.add('is-loaded')}
    />
  );
}
