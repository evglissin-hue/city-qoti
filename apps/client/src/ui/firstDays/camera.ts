// Where the camera stands in the first days: the town beside the welcome while it is out, and wherever the card
// offers to take somebody. A view the player has moved is theirs, and is let be.
import type { Session } from '../../app/session';
import type { Chalk } from './chalk';

/**
 * On the first morning the welcome stood over the hamlet it describes. Unless the player has moved the camera, the
 * town's start area moves to the middle of the room right of the card (none on a narrow screen, where the card is most
 * of it). True when it moved.
 */
export function frameTownBeside(session: Session, card: HTMLElement): boolean {
  const renderer = session.renderer;
  if (!renderer || !renderer.atStartView()) return false;
  const width = renderer.three.domElement.clientWidth || innerWidth;
  const right = card.getBoundingClientRect().right;
  const room = width - right;
  if (room < width * 0.3) return false;
  const [x, z] = startCenter(session);
  const at = renderer.rig.offsetFocus(x, z, right + room / 2 - width / 2);
  renderer.rig.focus(at.x, at.z);
  renderer.rig.snap();
  renderer.markStartView();
  return true;
}

/** When the welcome is put away over a view the player has not moved, the town glides back to the middle. */
export function centerTown(session: Session): void {
  const renderer = session.renderer;
  if (!renderer || !renderer.atStartView()) return;
  const [x, z] = startCenter(session);
  renderer.rig.focus(x, z);
  renderer.markStartView();
}

function startCenter(session: Session): [number, number] {
  const [x0, z0, x1, z1] = session.mirror.meta.startArea;
  return [(x0 + x1 + 1) / 2, (z0 + z1 + 1) / 2];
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
