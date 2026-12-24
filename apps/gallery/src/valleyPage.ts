// A page of the gallery that is the game itself: its own renderer over a small made-up valley, so a piece is
// judged in the light, the pen, the haze and the level swaps it gets in play, in seconds rather than the
// minute a real valley takes to open. `debug` in the address lets the page pin the season, the day, the hour
// and the weather, as a `?debug` valley does; `x`, `z`, `yaw`, `pitch` and `distance` stand the camera, and
// `quality` picks a preset.
//
// `window.__valley` is what a script drives it with: `view({ x, z, yaw, pitch, distance })`, `look({ season,
// day, hour, weather })`, `stats()` and `places` (where things stand).
import { isQuality } from '../../client/src/render/quality';
import { Renderer } from '../../client/src/render/renderer';
import type { Mirror } from '../../client/src/state/mirror';

export interface ValleyPage {
  renderer: Renderer;
  view(v: { x: number; z: number; yaw?: number; pitch?: number; distance: number }): void;
  look(o: { season?: number; day?: number; hour?: number; weather?: string }): void;
  stats(): Renderer['stats'];
  places: unknown;
}

/** Runs the renderer over `valley` in place of the gallery's own scene, looking at `start`. */
export function valleyPage(
  q: URLSearchParams,
  valley: Mirror,
  places: unknown,
  start: { x: number; z: number; yaw?: number; pitch?: number; distance?: number },
): ValleyPage {
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'fixed', inset: '0' });
  document.body.appendChild(host);
  const style = document.createElement('style');
  style.textContent = '.game-canvas { width: 100%; height: 100%; outline: none }';
  document.head.appendChild(style);
  const quality = q.get('quality');
  const r = new Renderer(host, valley, isQuality(quality) ? quality : 'medium');
  const look = r as unknown as { lookOverride: Record<string, unknown>; hourOverride: number | null };
  const num = (k: string, d: number): number => Number(q.get(k) ?? d);
  const page: ValleyPage = {
    renderer: r,
    places,
    view: (v) => {
      r.rig.restoreView({ yaw: 0.6, pitch: 0.8, ...v });
      r.rig.snap();
      r.invalidate();
    },
    look: (o) => {
      if (o.season !== undefined) look.lookOverride.season = o.season;
      if (o.day !== undefined) look.lookOverride.day = o.day;
      if (o.weather !== undefined) look.lookOverride.weather = o.weather;
      if (o.hour !== undefined) look.hourOverride = o.hour;
      (r as unknown as { lightHour: number }).lightHour = -1;
      r.invalidateStatic();
    },
    stats: () => ({ ...r.stats }),
  };
  page.view({
    x: num('x', start.x),
    z: num('z', start.z),
    yaw: num('yaw', start.yaw ?? 0.6),
    pitch: num('pitch', start.pitch ?? 0.8),
    distance: num('distance', start.distance ?? 48),
  });
  (window as unknown as { __valley: ValleyPage }).__valley = page;
  return page;
}
