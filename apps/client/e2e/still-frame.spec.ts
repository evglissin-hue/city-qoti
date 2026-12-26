import { expect, test, type Page } from '@playwright/test';

// Acceptance (docs/build/cycle-v4a-rest-refinement.md): at rest the still frame develops to
// the preset's samples and settles into idle frames; moving the camera drops to the plain moving
// frame on the very next frame; lamps lighting one by one at rest fold into the developed picture
// and never take it back to the plain still frame; `?debug&refine=0` keeps today's still frame.
// The grown village on High, small so the software renderer keeps up. `?debug&refine=all`: the
// governor reads no measured times (a software renderer takes seconds a frame, and a CI runner's
// Chromium may time them, which turns refinement off as it should on a slow laptop); its rules are
// unit tested in refine.test.ts, and these tests watch the development itself.

/** The parts of the `?debug` hook these tests use. */
interface Debug {
  status(): string;
  submit(cmd: { t: 'time.setSpeed'; speed: number }): void;
  setHour(h: number): void;
  grownInfo(): { center: [number, number] };
  look(x: number, z: number, distance: number, turn: number, tilt: number): void;
  stats(): { mode: string; samples: number; sampleGoal: number; stillChange: string | null; drawn: number };
  renderer(): unknown;
  lampSequence(o: { count: number; everyMs: number }): number;
  lampSequenceLit(): number;
  lampSequenceStop(): void;
}

/** The camera parts of the renderer these tests turn. */
interface Rig {
  rig: { rotateBy(a: number, b: number): void; snap(): void };
  invalidate(): void;
}

interface Shot {
  mode: string;
  samples: number;
  goal: number;
  change: string | null;
  drawn: number;
}

async function open(page: Page, query = '&refine=all'): Promise<void> {
  await page.setViewportSize({ width: 640, height: 400 });
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(
    `/?debug&fixture=grown&clean&fixedres&quality=high&season=summer&day=3&weather=clear${query}`,
  );
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240_000 });
  await page.evaluate(() => {
    const q = window.__qoti as unknown as Debug;
    q.submit({ t: 'time.setSpeed', speed: 0 });
    q.setHour(11);
    const info = q.grownInfo();
    q.look(info.center[0], info.center[1], 70, 0, 0);
  });
}

/**
 * Waits until the valley has streamed in and gone quiet: the renderer's static revision is the same
 * over three checks of three animation frames each. A condition with a generous deadline, never a
 * fixed sleep (a slow host takes longer to stream, not a fixed time).
 */
async function quiet(page: Page): Promise<void> {
  const ok = await page.evaluate(async () => {
    const rev = () =>
      (window.__qoti as unknown as { renderer(): { staticRevision?: number } }).renderer().staticRevision ??
      0;
    const frames3 = async () => {
      for (let i = 0; i < 3; i++) await new Promise((res) => requestAnimationFrame(res));
      return rev();
    };
    const t0 = performance.now();
    const seen: number[] = [];
    while (performance.now() - t0 < 300_000) {
      seen.push(await frames3());
      if (seen.length >= 3 && seen[seen.length - 1] === seen[seen.length - 3]) return true;
    }
    return false;
  });
  expect(ok, 'the valley went quiet').toBe(true);
}

/** Starts a fresh rest (the camera nudged and put back) and waits until it has settled. */
async function settle(page: Page): Promise<Shot> {
  return page.evaluate(async () => {
    const q = window.__qoti as unknown as Debug;
    const r = q.renderer() as Rig;
    const frame = () => new Promise((res) => requestAnimationFrame(res));
    const nudge = (d: number) => {
      r.rig.rotateBy(d, 0);
      r.rig.snap();
      r.invalidate();
    };
    let drawn = q.stats().drawn;
    nudge(0.0005);
    while (q.stats().drawn === drawn) await frame();
    nudge(-0.0005);
    const t0 = performance.now();
    for (;;) {
      await frame();
      const s = q.stats();
      if (s.mode === 'idle' && s.samples >= s.sampleGoal) break;
      if (performance.now() - t0 > 180_000) break;
    }
    drawn = q.stats().drawn;
    // Two more drawn frames: settled frames stay idle.
    while (q.stats().drawn < drawn + 2 && performance.now() - t0 < 200_000) await frame();
    const s = q.stats();
    return { mode: s.mode, samples: s.samples, goal: s.sampleGoal, change: s.stillChange, drawn: s.drawn };
  });
}

test.describe('V4A: the developing picture', () => {
  test.setTimeout(900_000);

  test('develops at rest, settles, and drops to the plain moving frame the frame the camera moves', async ({
    page,
  }) => {
    await open(page);
    // Let the valley stream in before measuring a rest.
    await quiet(page);
    const settled = await settle(page);
    expect(settled.goal).toBeGreaterThanOrEqual(16);
    expect(settled.samples).toBe(settled.goal);
    expect(settled.mode).toBe('idle');

    const next = await page.evaluate(async () => {
      const q = window.__qoti as unknown as Debug;
      const r = q.renderer() as Rig;
      const drawn = q.stats().drawn;
      r.rig.rotateBy(0.05, 0);
      r.rig.snap();
      while (q.stats().drawn === drawn) await new Promise((res) => requestAnimationFrame(res));
      const s = q.stats();
      return { mode: s.mode, samples: s.samples, goal: s.sampleGoal, drawn: s.drawn - drawn };
    });
    expect(next).toEqual({ mode: 'moving', samples: 0, goal: 0, drawn: 1 });
  });

  test('folds lamps lighting at rest into the developed picture without ever restarting it', async ({
    page,
  }) => {
    await open(page);
    await page.setViewportSize({ width: 640, height: 400 });
    await page.evaluate(() => (window.__qoti as unknown as Debug).setHour(22.3));
    await quiet(page);
    const settled = await settle(page);
    expect(settled.samples).toBeGreaterThan(0);
    const seen = await page.evaluate(async (from: number) => {
      const q = window.__qoti as unknown as Debug;
      const frame = () => new Promise((res) => requestAnimationFrame(res));
      const count = q.lampSequence({ count: 4, everyMs: 300 });
      const shots: { mode: string; samples: number; goal: number; change: string | null; lit: number }[] = [];
      const t0 = performance.now();
      let drawn = q.stats().drawn;
      for (;;) {
        await frame();
        const s = q.stats();
        if (s.drawn !== drawn) {
          shots.push({
            mode: s.mode,
            samples: s.samples,
            goal: s.sampleGoal,
            change: s.stillChange,
            lit: q.lampSequenceLit(),
          });
          drawn = s.drawn;
        }
        if (q.lampSequenceLit() >= count && s.samples >= s.sampleGoal && s.mode === 'idle') break;
        if (performance.now() - t0 > 240_000) break;
      }
      q.lampSequenceStop();
      return { count, shots, from };
    }, settled.samples);
    expect(seen.count).toBe(4);
    const folds = seen.shots.filter((s) => s.mode === 'still');
    // Each lamp drew the still frame again (a fold), and none of them restarted the development.
    expect(folds.length).toBeGreaterThanOrEqual(1);
    // An idle frame draws no still frame: its `change` is the stamp of the last one drawn, which
    // before the first lamp is the settle's own nudge (a slow host draws a few idle frames in that
    // gap). Only a frame that drew the still frame says why; the samples catch a restart either way.
    for (const s of seen.shots) {
      expect(s.samples).toBeGreaterThanOrEqual(seen.from);
      if (s.mode !== 'idle') expect(['first', 'targets', 'view']).not.toContain(s.change);
    }
    const last = seen.shots[seen.shots.length - 1]!;
    expect(last.lit).toBe(4);
    expect(last.samples).toBe(last.goal);
  });

  test('a change every frame for a second leaves the picture as it was', async ({ page }) => {
    // A new street eases in over a second, and each of those frames takes the old plain picture from
    // the new one. Read through a filter, every one of them left a hair of error behind: the whole
    // lawn ended brighter, and woven like paper, until the camera moved.
    await open(page);
    await quiet(page);
    await settle(page);
    const seen = await page.evaluate(async () => {
      const q = window.__qoti as unknown as Debug;
      const r = q.renderer() as {
        three: { domElement: HTMLCanvasElement };
        statics: { note(source: string, shadowless: boolean): void };
        invalidate(): void;
      };
      const small = Object.assign(document.createElement('canvas'), { width: 320, height: 200 });
      const pen = small.getContext('2d', { willReadFrequently: true })!;
      const frame = () => new Promise((res) => requestAnimationFrame(res));
      /** Draws `n` frames, each with a change that changes nothing, and reads how bright the last is. */
      const after = async (n: number): Promise<number> => {
        for (let i = 0; i < n; i++) {
          const drawn = q.stats().drawn;
          r.statics.note('test', true);
          r.invalidate();
          while (q.stats().drawn === drawn) await frame();
        }
        // Read in the very frame it was drawn in: the canvas is empty once the page has shown it.
        pen.drawImage(r.three.domElement, 0, 0, small.width, small.height);
        const px = pen.getImageData(0, 0, small.width, small.height).data;
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) sum += px[i]! + px[i + 1]! + px[i + 2]!;
        return sum / ((px.length / 4) * 3);
      };
      const first = await after(1);
      return { first, last: await after(60) };
    });
    expect(seen.first).toBeGreaterThan(20);
    expect(Math.abs(seen.last - seen.first)).toBeLessThan(1.5);
  });

  test('?debug&refine=0 keeps the plain still frame', async ({ page }) => {
    await open(page, '&refine=0');
    await quiet(page);
    const settled = await settle(page);
    expect(settled).toMatchObject({ mode: 'idle', samples: 0, goal: 0 });
  });
});
