// The sheets as moving pictures (`&clip=1` on ?scene=beasts and ?scene=motion): one cell a motion, played on one
// clock. Open in a browser it runs by itself; a script that films it steps the clock by hand and takes each frame
// from `window.__sheet.frame(t)` (a JPEG data URL), so a clip is exact however slowly the machine draws.
export const clip = {
  /** The page's clock, seconds. */
  t: 0,
  /** Stepped by a script from here on, not by the page. */
  held: false,
};

/** Hands the clock to a script: `draw` draws the page at `clip.t`. */
export function filmable(canvas: HTMLCanvasElement, draw: () => void): void {
  (window as unknown as { __sheet: { frame(t: number): string } }).__sheet = {
    frame(t) {
      clip.held = true;
      clip.t = t;
      draw();
      return canvas.toDataURL('image/jpeg', 0.92);
    },
  };
}
