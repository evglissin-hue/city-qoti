// Where the camera stands in the first days: on the town and what the valley is known for, beside the welcome while it
// is out, and wherever the card offers to take somebody. A view the player has moved is theirs, and is let be.
import type { Session } from '../../app/session';
import type { CameraView } from '../../input/camera';
import type { Rect } from '../guide';
import type { Chalk } from './chalk';
import { sightsOf, viewOfBoth, viewOfOne, type Window } from './opening';

/** Clear of the edge of whatever it must not touch, px. */
const MARGIN = 26;
/** What the bars take, before there are any to measure, px. */
const TOPBAR = 62;
const TOOLBAR = 104;

/** What lies over the valley in its corners once the welcome is away. (The card has a size before it is there.) */
function corners(w: number, h: number): Rect[] {
  const room = { x: 0, y: h - 250, w: Math.min(w, 320), h: 250 };
  const map = document.querySelector('[data-testid="minimap"]')?.getBoundingClientRect();
  return [room, ...(map && map.width > 0 ? [{ x: map.left, y: map.top, w: map.width, h: map.height }] : [])];
}

/** The window between the bars, from `left` on. */
function between(session: Session, left: number): Window | null {
  const el = session.renderer?.three.domElement;
  const w = el?.clientWidth || innerWidth;
  const h = el?.clientHeight || innerHeight;
  const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom || TOPBAR;
  const bar = document.querySelector('.toolbar')?.getBoundingClientRect();
  const bottom = bar && bar.height > 0 ? bar.top : h - TOOLBAR;
  const clear = {
    x: left + MARGIN,
    y: top + MARGIN,
    w: w - left - 2 * MARGIN,
    h: bottom - top - 2 * MARGIN,
  };
  return clear.w > 0 && clear.h > 0 ? { w, h, clear } : null;
}

/** The view a valley opens on: the town, and what the valley is known for. `yaw` keeps the camera turned as it is. */
function openingView(session: Session, yaw?: number): CameraView | null {
  const rig = session.renderer?.rig;
  const win = between(session, 0);
  const { town, mark } = sightsOf(session.mirror);
  if (!rig || !win || !mark) return null;
  const from = rig.saveView();
  const kept = yaw === undefined ? {} : { yaw };
  return (
    viewOfBoth(from, town, mark, { ...win, over: corners(win.w, win.h) }, kept) ??
    viewOfBoth(from, town, mark, win, kept)
  );
}

/**
 * The view beside a card whose right edge is at `right`: the town in the light with the river or the lake behind it; or
 * the shrine by itself, which is a small thing in a wood, and is flown back from when the card is put away. On a narrow
 * window, where the card is most of it, the view is the one behind the card.
 */
function besideView(session: Session, right: number, from: CameraView): CameraView {
  const win = between(session, right);
  const { town, mark } = sightsOf(session.mirror);
  if (!win || win.clear.w < win.w * 0.3 || !mark) return from;
  if (mark.small) return viewOfOne(from, mark, win);
  return viewOfBoth(from, town, mark, win, { yaw: from.yaw }) ?? from;
}

/** Where the welcome's right edge will be, before it is there (ui/panels/guide.css, .guide-postcard). */
const welcomeEdge = (): number =>
  Math.min(92, Math.max(14, innerWidth * 0.05)) + Math.min(392, innerWidth - 28);

/** The first look at a new valley, before anything is laid over it. */
export function openOn(session: Session): void {
  const renderer = session.renderer;
  const wide = openingView(session);
  if (!renderer || !wide) return;
  const welcomed = session.mirror.settings.value.guide !== false;
  renderer.rig.restoreView(welcomed ? besideView(session, welcomeEdge(), wide) : wide);
  renderer.markStartView();
}

/** The welcome lies on the left, and what it is about stands in the light beside it. Not over a view the player has moved. */
export function openBeside(session: Session, card: HTMLElement): void {
  const renderer = session.renderer;
  if (!renderer?.atStartView()) return;
  const wide = openingView(session, renderer.rig.saveView().yaw);
  if (!wide) return;
  renderer.rig.restoreView(besideView(session, card.getBoundingClientRect().right, wide));
  renderer.markStartView();
}

/** When the welcome is put away over a view the player has not moved, the camera glides back to have the whole of it. */
export function openWide(session: Session): void {
  const renderer = session.renderer;
  if (!renderer?.atStartView()) return;
  const v = openingView(session, renderer.rig.saveView().yaw);
  if (!v) return;
  renderer.rig.focus(v.x, v.z, v.distance, v.pitch);
  renderer.markStartView();
}

/** How far out one has to stand to have the whole of a mark in view, or undefined for one that fits as it is. */
export function distanceFor(chalk: Chalk): number | undefined {
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const [x, z] of chalk.tiles) {
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
  }
  const span = Math.max(x1 - x0, z1 - z0);
  return span > 12 ? Math.min(64, 18 + span * 1.1) : undefined;
}

/** The middle of what one can see of the valley between the bars and whatever tray is out, in px from the top. */
function openMiddle(height: number): number {
  const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
  const bar = document.querySelector('.toolbar')?.getBoundingClientRect();
  const bottom = bar && bar.height > 0 ? bar.top : height;
  // A tray that leaves next to nothing leaves nothing to aim at.
  return bottom - top < 120 ? height / 2 : (top + bottom) / 2;
}

/** Goes and looks at what is chalked out, clear of a tray that is out for the tool it takes. */
export function lookAt(session: Session, chalk: Chalk): void {
  const rig = session.renderer?.rig;
  if (!rig) return;
  const [x, z] = chalk.look;
  const height = session.renderer!.three.domElement.clientHeight || innerHeight;
  rig.focus(x, z, distanceFor(chalk));
  const at = rig.offsetFocus(x, z, 0, height / 2 - openMiddle(height));
  rig.focus(at.x, at.z);
}
