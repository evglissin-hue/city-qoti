// A gallery page that is the game: its own renderer over a made-up valley, with the camera and the look
// in a script's hands. The woods' page and the crafts' page are two of them.
import { isQuality } from '../../client/src/render/quality';
import { Renderer } from '../../client/src/render/renderer';
import type { Mirror } from '../../client/src/state/mirror';

export interface ValleyView {
  x: number;
  z: number;
  yaw?: number;
  pitch?: number;
  distance: number;
}

export interface ValleyPage {
  renderer: Renderer;
  view: (v: ValleyView) => void;
  look: (o: { season?: number; day?: number; hour?: number; weather?: string }) => void;
  stats: () => Record<string, unknown>;
}

/** Opens `valley` full page, the camera at `from` unless the address says otherwise. */
export function openValley(q: URLSearchParams, valley: Mirror, from: ValleyView): ValleyPage {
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
  const view = (v: ValleyView): void => {
    r.rig.restoreView({ yaw: 0.6, pitch: 0.8, ...v });
    r.rig.snap();
    r.invalidate();
  };
  view({
    x: num('x', from.x),
    z: num('z', from.z),
    yaw: num('yaw', from.yaw ?? 0.6),
    pitch: num('pitch', from.pitch ?? 0.8),
    distance: num('distance', from.distance),
  });
  return {
    renderer: r,
    view,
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
}
