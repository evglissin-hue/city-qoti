// The town's own time. While the game is paused the town holds still, mid-step and mid-word, like a picture of
// itself: nobody has an errand the sim did not send them on, so nobody may be seen running one. The river, the
// trees, the smoke and the birds go on; those are the valley's, and it was never asked.
//
// The renderer steps it once a frame. A layer whose figures are the town's says so (`RenderLayer.town`) and is handed
// this time in place of the frame's; a staged scene reads `now` (render/poses.ts).

/** How long the town takes to come to rest, and to get going again (seconds). */
const EASE = 0.28;

export class TownTime {
  /** Whether a pause is one here: the title's valley and the showcases have nobody to pause them. */
  holds = false;
  /** 1 while the town is about its business, 0 while it holds still. */
  rate = 1;
  /** Seconds of the town's own time (its zero means nothing). */
  now = 0;
  /**
   * What the band keeps time by: the page's clock in seconds while the town is about, as the audio side counts the
   * beat (festivalDance.ts), and held with everybody else through a pause.
   */
  beat = 0;

  /** A frame of `dt` seconds at the game's `speed`, at `page` seconds on the page's clock. Returns the town's share. */
  step(dt: number, speed: number, page: number): number {
    const to = this.holds && speed === 0 ? 0 : 1;
    const by = dt / EASE;
    this.rate = to > this.rate ? Math.min(to, this.rate + by) : Math.max(to, this.rate - by);
    const went = dt * this.rate;
    this.now += went;
    this.beat = this.rate >= 1 ? page : this.beat + went;
    return went;
  }
}
