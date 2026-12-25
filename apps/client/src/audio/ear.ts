// Where the mix listens from. The picture may go from the market to the woods in half a second; the ear comes along
// after it, so the fiddle, the crowd and the crickets come and go as they would for somebody walking over. A look at
// the far side of the valley is no walk: the ear is simply there, and the mix's own fades carry it across.

/** How far behind the camera the ear is (a time constant, seconds). */
export const EAR_LAG = 1.5;
/** Further than this (tiles, or this share of the camera's distance when it is high up) the ear does not travel. */
const LEAP = 30;
const LEAP_SHARE = 0.7;

export interface Hearing {
  x: number;
  z: number;
  yaw: number;
  distance: number;
}

export class Ear {
  private at: Hearing | null = null;
  private last = 0;

  /** The ear's place at audio time `now`, with the camera at `look`. It faces as the camera does. */
  step(look: Readonly<Hearing>, now: number): Hearing {
    const was = this.at;
    const dt = Math.max(0, now - this.last);
    this.last = now;
    const leap = Math.max(LEAP, look.distance * LEAP_SHARE);
    if (!was || Math.hypot(look.x - was.x, look.z - was.z) > leap) return (this.at = { ...look });
    const k = 1 - Math.exp(-dt / EAR_LAG);
    // Height goes by its ratio: from 5 to 10 is as far as from 50 to 100.
    const distance = was.distance * Math.pow(look.distance / Math.max(1e-3, was.distance), k);
    return (this.at = {
      x: was.x + (look.x - was.x) * k,
      z: was.z + (look.z - was.z) * k,
      yaw: look.yaw,
      distance,
    });
  }
}
