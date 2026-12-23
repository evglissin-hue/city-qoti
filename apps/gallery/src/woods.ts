// The woods (?scene=woods&debug): the game's own renderer over a small made-up valley with nothing in it
// but trees (`woodsShowcase.ts`), so a crown is judged in the light, the pen, the haze and the level swaps
// it gets in play, in seconds rather than the minute a real valley takes to open. `debug` lets the page pin
// the season, the day, the hour and the weather in the address, as a `?debug` valley does; `x`, `z`, `yaw`,
// `pitch` and `distance` stand the camera, and `quality` picks a preset.
//
// `window.__woods` is what a script drives it with: `view({ x, z, yaw, pitch, distance })`, `look({ season,
// day, hour, weather })`, `stats()` and `places` (where things stand).
import { isQuality } from '../../client/src/render/quality';
import { Renderer } from '../../client/src/render/renderer';
import { WOODS_PLACES, woodsValley } from '../../client/src/render/woodsShowcase';

/** Runs the woods page in place of the gallery's own scene. */
export function runWoods(q: URLSearchParams): void {
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'fixed', inset: '0' });
  document.body.appendChild(host);
  const style = document.createElement('style');
  style.textContent = '.game-canvas { width: 100%; height: 100%; outline: none }';
  document.head.appendChild(style);
  const quality = q.get('quality');
  const r = new Renderer(host, woodsValley(), isQuality(quality) ? quality : 'medium');
  const look = r as unknown as { lookOverride: Record<string, unknown>; hourOverride: number | null };
  const num = (k: string, d: number): number => Number(q.get(k) ?? d);
  const view = (v: { x: number; z: number; yaw?: number; pitch?: number; distance: number }): void => {
    r.rig.restoreView({ yaw: 0.6, pitch: 0.8, ...v });
    r.rig.snap();
    r.invalidate();
  };
  view({
    x: num('x', WOODS_PLACES.mixed.x),
    z: num('z', WOODS_PLACES.mixed.z),
    yaw: num('yaw', 0.6),
    pitch: num('pitch', 0.8),
    distance: num('distance', 48),
  });
  (window as unknown as { __woods: unknown }).__woods = {
    renderer: r,
    view,
    look: (o: { season?: number; day?: number; hour?: number; weather?: string }) => {
      if (o.season !== undefined) look.lookOverride.season = o.season;
      if (o.day !== undefined) look.lookOverride.day = o.day;
      if (o.weather !== undefined) look.lookOverride.weather = o.weather;
      if (o.hour !== undefined) look.hourOverride = o.hour;
      (r as unknown as { lightHour: number }).lightHour = -1;
      r.invalidateStatic();
    },
    stats: () => ({ ...r.stats }),
    places: WOODS_PLACES,
  };
}
